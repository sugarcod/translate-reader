import { chunkChapters, type RawChapter } from '../text/chapters';
import { decodeText } from './txt';
import type { ParsedBook } from './types';
import { base64ToBytes, byLocalName, childrenByLocalName, cleanText, parseXml } from './xml';

function decodeFb2(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  const enc = /encoding=["']([\w-]+)["']/i.exec(head)?.[1]?.toLowerCase();
  if (enc && enc !== 'utf-8' && enc !== 'utf8') {
    try {
      return new TextDecoder(enc).decode(bytes);
    } catch {
      /* fall through */
    }
  }
  return decodeText(bytes);
}

function sectionParagraphs(section: Element): string[] {
  const out: string[] = [];
  for (const child of Array.from(section.children)) {
    const name = child.localName.toLowerCase();
    if (name === 'section' || name === 'title') continue;
    if (name === 'p' || name === 'subtitle' || name === 'text-author') {
      const t = cleanText(child.textContent);
      if (t) out.push(t);
    } else if (name === 'poem' || name === 'stanza' || name === 'cite' || name === 'epigraph') {
      for (const p of [...byLocalName(child, 'p'), ...byLocalName(child, 'v')]) {
        const t = cleanText(p.textContent);
        if (t) out.push(t);
      }
    }
  }
  return out;
}

function titleOf(el: Element): string {
  const t = childrenByLocalName(el, 'title')[0];
  if (!t) return '';
  const ps = byLocalName(t, 'p').map((p) => cleanText(p.textContent)).filter(Boolean);
  return ps.length ? ps.join('. ') : cleanText(t.textContent);
}

function walk(section: Element, chapters: RawChapter[], parentTitle: string) {
  const title = titleOf(section) || parentTitle;
  const paragraphs = sectionParagraphs(section);
  const subs = childrenByLocalName(section, 'section');
  if (paragraphs.length) chapters.push({ title: title || 'Глава ' + (chapters.length + 1), paragraphs });
  for (const s of subs) walk(s, chapters, '');
}

export function parseFb2(bytes: Uint8Array): ParsedBook {
  const doc = parseXml(decodeFb2(bytes));
  const titleInfo = byLocalName(doc, 'title-info')[0];
  const title = titleInfo ? cleanText(byLocalName(titleInfo, 'book-title')[0]?.textContent) : '';
  let author = '';
  const authorEl = titleInfo ? byLocalName(titleInfo, 'author')[0] : undefined;
  if (authorEl) {
    author = ['first-name', 'middle-name', 'last-name']
      .map((n) => cleanText(byLocalName(authorEl, n)[0]?.textContent))
      .filter(Boolean)
      .join(' ') || cleanText(byLocalName(authorEl, 'nickname')[0]?.textContent);
  }
  const language = titleInfo ? cleanText(byLocalName(titleInfo, 'lang')[0]?.textContent) : '';

  const bodies = byLocalName(doc, 'body').filter((b) => b.getAttribute('name') !== 'notes' && b.getAttribute('name') !== 'comments');
  const chapters: RawChapter[] = [];
  for (const body of bodies) {
    const sections = childrenByLocalName(body, 'section');
    if (!sections.length) {
      const paragraphs = sectionParagraphs(body);
      if (paragraphs.length) chapters.push({ title: titleOf(body) || title || 'Текст', paragraphs });
    }
    for (const s of sections) walk(s, chapters, '');
  }

  let cover: ParsedBook['cover'];
  const coverPage = titleInfo ? byLocalName(titleInfo, 'coverpage')[0] : undefined;
  const imageEl = coverPage ? byLocalName(coverPage, 'image')[0] : undefined;
  const href = imageEl?.getAttribute('l:href') ?? imageEl?.getAttribute('xlink:href') ?? imageEl?.getAttribute('href') ??
    (imageEl ? Array.from(imageEl.attributes).find((a) => a.localName === 'href')?.value : undefined);
  if (href) {
    const id = href.replace(/^#/, '');
    const bin = byLocalName(doc, 'binary').find((b) => b.getAttribute('id') === id);
    if (bin?.textContent) {
      try {
        cover = { data: base64ToBytes(bin.textContent), mimeType: bin.getAttribute('content-type') || 'image/jpeg' };
      } catch {
        cover = undefined;
      }
    }
  }
  return { title: title || undefined, author: author || undefined, language: language || undefined, chapters: chunkChapters(chapters), cover };
}
