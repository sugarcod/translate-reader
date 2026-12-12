import JSZip from 'jszip';
import { chunkChapters, type RawChapter } from '../text/chapters';
import type { ParsedBook } from './types';
import { byLocalName, cleanText, parseXml } from './xml';

function resolvePath(base: string, href: string): string {
  const clean = decodeURIComponent(href.split('#')[0]);
  const parts = (base ? base.split('/').slice(0, -1) : []).concat(clean.split('/'));
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p && p !== '.') out.push(p);
  }
  return out.join('/');
}

const BLOCK_TAGS = new Set(['p', 'div', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'dd', 'dt', 'td', 'figcaption']);

function extractBlocks(doc: Document): { heading?: string; paragraphs: string[] } {
  const body = doc.body ?? byLocalName(doc, 'body')[0];
  if (!body) return { paragraphs: [] };
  const paragraphs: string[] = [];
  let heading: string | undefined;
  const visit = (el: Element) => {
    const name = el.localName.toLowerCase();
    if (name === 'script' || name === 'style' || name === 'nav') return;
    const hasBlockChild = Array.from(el.children).some((c) => BLOCK_TAGS.has(c.localName.toLowerCase()));
    if (BLOCK_TAGS.has(name) && !hasBlockChild) {
      const t = cleanText(el.textContent);
      if (!t) return;
      if (/^h[1-3]$/.test(name) && !heading && !paragraphs.length) heading = t;
      else paragraphs.push(t);
      return;
    }
    for (const c of Array.from(el.children)) visit(c);
  };
  visit(body);
  if (!paragraphs.length && !heading) {
    const t = cleanText(body.textContent);
    if (t) paragraphs.push(t);
  }
  return { heading, paragraphs };
}

export async function parseEpub(data: ArrayBuffer | Uint8Array): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(data);
  const containerXml = await zip.file('META-INF/container.xml')?.async('string');
  if (!containerXml) throw new Error('Некорректный EPUB: нет META-INF/container.xml');
  const rootfile = byLocalName(parseXml(containerXml), 'rootfile')[0]?.getAttribute('full-path');
  if (!rootfile) throw new Error('Некорректный EPUB: не найден OPF-файл');
  const opfText = await zip.file(rootfile)?.async('string');
  if (!opfText) throw new Error('Некорректный EPUB: OPF-файл не читается');
  const opf = parseXml(opfText);

  const title = cleanText(byLocalName(opf, 'title')[0]?.textContent) || undefined;
  const author = cleanText(byLocalName(opf, 'creator')[0]?.textContent) || undefined;
  const language = cleanText(byLocalName(opf, 'language')[0]?.textContent) || undefined;

  const manifest = new Map<string, { href: string; type: string; props: string }>();
  for (const item of byLocalName(opf, 'item')) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (id && href) manifest.set(id, { href: resolvePath(rootfile, href), type: item.getAttribute('media-type') ?? '', props: item.getAttribute('properties') ?? '' });
  }

  // Table of contents titles (EPUB3 nav or EPUB2 NCX) keyed by file path
  const tocTitles = new Map<string, string>();
  const navItem = [...manifest.values()].find((m) => m.props.split(' ').includes('nav'));
  const spineEl = byLocalName(opf, 'spine')[0];
  const ncxItem = manifest.get(spineEl?.getAttribute('toc') ?? '') ?? [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml');
  try {
    if (navItem) {
      const navDoc = parseXml((await zip.file(navItem.href)?.async('string')) ?? '', 'application/xhtml+xml');
      for (const a of byLocalName(navDoc, 'a')) {
        const href = a.getAttribute('href');
        const t = cleanText(a.textContent);
        if (href && t) {
          const p = resolvePath(navItem.href, href);
          if (!tocTitles.has(p)) tocTitles.set(p, t);
        }
      }
    } else if (ncxItem) {
      const ncx = parseXml((await zip.file(ncxItem.href)?.async('string')) ?? '');
      for (const np of byLocalName(ncx, 'navpoint')) {
        const t = cleanText(byLocalName(np, 'text')[0]?.textContent);
        const src = byLocalName(np, 'content')[0]?.getAttribute('src');
        if (src && t) {
          const p = resolvePath(ncxItem.href, src);
          if (!tocTitles.has(p)) tocTitles.set(p, t);
        }
      }
    }
  } catch {
    /* TOC is optional */
  }

  const chapters: RawChapter[] = [];
  const itemrefs = spineEl ? byLocalName(spineEl, 'itemref') : [];
  for (const ref of itemrefs) {
    const item = manifest.get(ref.getAttribute('idref') ?? '');
    if (!item || ref.getAttribute('linear') === 'no') continue;
    const html = await zip.file(item.href)?.async('string');
    if (!html) continue;
    const doc = parseXml(html, item.type.includes('xhtml') || html.trimStart().startsWith('<?xml') ? 'application/xhtml+xml' : 'text/html');
    const { heading, paragraphs } = extractBlocks(doc);
    if (!paragraphs.length) continue;
    const words = paragraphs.reduce((a, p) => a + p.split(/\s+/).length, 0);
    const chapterTitle = tocTitles.get(item.href) ?? heading ?? 'Глава ' + (chapters.length + 1);
    // very short spine items without a heading (e.g. copyright pages) are merged into the next chapter
    if (words < 40 && !tocTitles.has(item.href) && !heading && chapters.length) {
      chapters[chapters.length - 1].paragraphs.push(...paragraphs);
      continue;
    }
    chapters.push({ title: chapterTitle, paragraphs });
  }

  // Cover: EPUB3 properties="cover-image" or EPUB2 <meta name="cover" content="id">
  let cover: ParsedBook['cover'];
  const coverId = byLocalName(opf, 'meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content');
  const coverItem = [...manifest.values()].find((m) => m.props.split(' ').includes('cover-image')) ?? (coverId ? manifest.get(coverId) : undefined);
  if (coverItem && coverItem.type.startsWith('image/')) {
    const bytes = await zip.file(coverItem.href)?.async('uint8array');
    if (bytes) cover = { data: bytes, mimeType: coverItem.type };
  }

  return { title, author, language, chapters: chunkChapters(chapters), cover };
}
