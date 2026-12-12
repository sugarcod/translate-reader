import { detectChapters } from '../text/chapters';
import type { ParsedBook } from './types';

/** Decode bytes as UTF-8 (with BOM handling), falling back to Windows-1251 when UTF-8 is invalid. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    try {
      return new TextDecoder('windows-1251').decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

export function parseTxt(bytes: Uint8Array, fallbackTitle = 'Текст'): ParsedBook {
  const text = decodeText(bytes);
  return { chapters: detectChapters(text, fallbackTitle) };
}
