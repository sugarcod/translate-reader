import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { detectChapters } from '../text/chapters';
import type { ParsedBook } from './types';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function parsePdf(data: ArrayBuffer, onProgress?: (p: number) => void): Promise<ParsedBook> {
  const task = getDocument({ data: new Uint8Array(data) });
  const pdf = await task.promise;
  const meta = await pdf.getMetadata().catch(() => null);
  const info = (meta?.info ?? {}) as { Title?: string; Author?: string };
  const pages: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items = content.items.filter((i): i is Extract<(typeof content.items)[number], { str: string }> => 'str' in i);
    let text = '';
    let lastY: number | null = null;
    let lineGap = 0;
    for (const item of items) {
      const y = item.transform[5];
      if (lastY !== null && Math.abs(lastY - y) > 1) {
        const gap = Math.abs(lastY - y);
        // a vertical gap noticeably larger than the usual line spacing means a new paragraph
        if (lineGap && gap > lineGap * 1.6) text += '\n\n';
        else if (!text.endsWith('\n')) text += '\n';
        lineGap = lineGap ? Math.min(lineGap, gap) || gap : gap;
      }
      text += item.str;
      if (item.hasEOL) text += '\n';
      lastY = y;
    }
    // strip lone page numbers
    pages.push(text.replace(/^\s*\d{1,4}\s*$/gm, '').trim());
    page.cleanup();
    onProgress?.(p / pdf.numPages);
  }
  await task.destroy();
  const joined = pages
    .join('\n\n')
    .replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2')
    .replace(/[ \t]+\n/g, '\n');
  return { title: info.Title?.trim() || undefined, author: info.Author?.trim() || undefined, chapters: detectChapters(joined) };
}
