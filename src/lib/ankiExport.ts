import { stripNiqqud, hasNiqqud } from './text/hebrew';

export interface AnkiWord {
  word: string;
  lemma?: string | null;
  word_no_niqqud?: string | null;
  source_language: string;
  translations: string[];
  transcription?: string | null;
  part_of_speech?: string | null;
  context_sentence?: string | null;
  book_title?: string | null;
}

export const ANKI_HEADERS = ['#separator:tab', '#html:true', '#tags column:3'];

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Escape text for an HTML field: HTML specials, then line breaks → <br>, tabs → spaces (a tab would split the column). */
export function fieldText(s: string): string {
  return escapeHtml(s.normalize('NFC')).replace(/\r\n|\r|\n/g, '<br>').replace(/\t/g, ' ');
}

/** Whole field safe for the tab-separated file. */
export function cleanField(html: string): string {
  return html.replace(/[\t\r\n]+/g, ' ');
}

/** Anki tags are space-separated, so a tag may not contain whitespace. */
export function sanitizeTag(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s]+/g, '_')
    .replace(/[^\p{L}\p{N}_\-]/gu, '')
    .replace(/_{2,}/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 40);
}

export function bookSlug(title: string | null | undefined): string {
  return title ? sanitizeTag(title) : '';
}

export function ankiTags(w: Pick<AnkiWord, 'source_language' | 'book_title'>): string {
  const tags = ['translate-reader', sanitizeTag(w.source_language), bookSlug(w.book_title)].filter(Boolean);
  return [...new Set(tags)].join(' ');
}

export function ankiFront(w: AnkiWord): string {
  const rtl = w.source_language === 'he';
  const parts: string[] = [];
  parts.push((rtl ? '<div dir="rtl">' : '<div>') + '<b style="font-size:1.6em">' + fieldText(w.word) + '</b></div>');
  const meta: string[] = [];
  if (w.transcription) meta.push('[' + fieldText(w.transcription.replace(/^\/|\/$/g, '')) + ']');
  if (w.part_of_speech) meta.push('<i>' + fieldText(w.part_of_speech) + '</i>');
  if (meta.length) parts.push('<div style="color:#777">' + meta.join(' · ') + '</div>');
  if (w.context_sentence) parts.push('<div style="color:#777;font-size:.85em;margin-top:.6em"' + (rtl ? ' dir="rtl"' : '') + '><i>' + fieldText(w.context_sentence) + '</i></div>');
  return parts.join('');
}

export function ankiBack(w: AnkiWord): string {
  const parts: string[] = [];
  const tr = w.translations.map((t) => t.trim()).filter(Boolean);
  parts.push('<div><b style="font-size:1.3em">' + (tr.length ? fieldText(tr[0]) : '—') + '</b></div>');
  if (tr.length > 1) parts.push('<div>' + tr.slice(1, 8).map(fieldText).join(', ') + '</div>');
  const extra: string[] = [];
  if (w.lemma && w.lemma !== w.word) extra.push('лемма: ' + fieldText(w.lemma));
  if (w.source_language === 'he') {
    const plain = w.word_no_niqqud || (hasNiqqud(w.word) ? stripNiqqud(w.word) : '');
    if (plain && plain !== w.word) extra.push('без огласовок: <span dir="rtl">' + fieldText(plain) + '</span>');
  }
  if (extra.length) parts.push('<div style="color:#777">' + extra.join(' · ') + '</div>');
  if (w.book_title) parts.push('<div style="color:#999;font-size:.8em;margin-top:.6em">📖 ' + fieldText(w.book_title) + '</div>');
  return parts.join('');
}

export function ankiLine(w: AnkiWord): string {
  return [cleanField(ankiFront(w)), cleanField(ankiBack(w)), ankiTags(w)].join('\t');
}

/** Anki-ready file content: native import headers + one note per line (Front, Back, Tags). */
export function buildAnkiExport(words: AnkiWord[]): string {
  return [...ANKI_HEADERS, ...words.map(ankiLine)].join('\n') + '\n';
}

export function ankiFileName(words: AnkiWord[], now = new Date()): string {
  const date = now.toISOString().slice(0, 10);
  const slug = words.length === 1 ? sanitizeTag(words[0].word_no_niqqud || words[0].word) || 'word' : words.length + '-words';
  return 'translate-reader-anki-' + slug + '-' + date + '.txt';
}

/** Trigger a browser download of the Anki import file. */
export function downloadAnki(words: AnkiWord[]): void {
  const blob = new Blob([buildAnkiExport(words)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ankiFileName(words);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const ANKI_HINT = 'Файл для Anki скачан — в Anki выберите Файл → Импортировать';
