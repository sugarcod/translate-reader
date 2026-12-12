import { parseTxt } from './txt';
import { parseFb2 } from './fb2';
import { parseEpub } from './epub';
import { detectFormat, type BookFormat, type ParsedBook } from './types';

export { detectFormat };
export type { BookFormat, ParsedBook };

export async function parseBookFile(file: Blob, format: BookFormat, onProgress?: (p: number) => void): Promise<ParsedBook> {
  const buffer = await file.arrayBuffer();
  switch (format) {
    case 'txt':
      return parseTxt(new Uint8Array(buffer));
    case 'fb2':
      return parseFb2(new Uint8Array(buffer));
    case 'epub':
      return parseEpub(buffer);
    case 'pdf': {
      const { parsePdf } = await import('./pdf');
      return parsePdf(buffer, onProgress);
    }
  }
}
