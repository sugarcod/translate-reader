import type { RawChapter } from '../text/chapters';

export type BookFormat = 'txt' | 'epub' | 'fb2' | 'pdf';

export interface ParsedBook {
  title?: string;
  author?: string;
  language?: string;
  chapters: RawChapter[];
  cover?: { data: Uint8Array; mimeType: string };
}

export const SUPPORTED_FORMATS: BookFormat[] = ['txt', 'epub', 'fb2', 'pdf'];

export function detectFormat(fileName: string): BookFormat | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'fb2' || fileName.toLowerCase().endsWith('.fb2.xml')) return 'fb2';
  return (SUPPORTED_FORMATS as string[]).includes(ext) ? (ext as BookFormat) : null;
}
