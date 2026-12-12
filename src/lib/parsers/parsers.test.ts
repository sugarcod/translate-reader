import { describe, expect, it } from 'vitest';
import { parseTxt, decodeText } from './txt';
import { parseFb2 } from './fb2';
import { detectFormat } from './types';

const enc = (s: string) => new TextEncoder().encode(s);

describe('txt parser', () => {
  it('decodes UTF-8 with BOM and splits chapters', () => {
    const book = parseTxt(enc('\uFEFFChapter 1\n\nHello there. General Kenobi.\n\nChapter 2\n\nSecond part.'));
    expect(book.chapters).toHaveLength(2);
    expect(book.chapters[0].title).toBe('Chapter 1');
    expect(book.chapters[1].paragraphs).toEqual(['Second part.']);
  });
  it('falls back to Windows-1251', () => {
    // "Привет" in cp1251
    const bytes = new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]);
    expect(decodeText(bytes)).toBe('Привет');
  });
  it('unwraps hard-wrapped lines and hyphenation', () => {
    const book = parseTxt(enc('A long para-\ngraph that is\nwrapped.\n\nNext one.'));
    expect(book.chapters[0].paragraphs).toEqual(['A long paragraph that is wrapped.', 'Next one.']);
  });
  it('chunks very long flat text', () => {
    const para = Array.from({ length: 50 }, () => 'word').join(' ') + '.';
    const book = parseTxt(enc(Array.from({ length: 300 }, () => para).join('\n\n')));
    expect(book.chapters.length).toBeGreaterThan(1);
  });
});

describe('fb2 parser', () => {
  const fb2 = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
  <description>
    <title-info>
      <author><first-name>Lewis</first-name><last-name>Carroll</last-name></author>
      <book-title>Alice in Wonderland</book-title>
      <lang>en</lang>
      <coverpage><image l:href="#cover.png"/></coverpage>
    </title-info>
  </description>
  <body>
    <title><p>Alice</p></title>
    <section>
      <title><p>Chapter I</p><p>Down the Rabbit-Hole</p></title>
      <p>Alice was beginning to get very tired.</p>
      <p>So she was considering.</p>
    </section>
    <section>
      <title><p>Chapter II</p></title>
      <epigraph><p>An epigraph.</p></epigraph>
      <p>Curiouser and curiouser!</p>
    </section>
  </body>
  <body name="notes"><section><p>Note text</p></section></body>
  <binary id="cover.png" content-type="image/png">iVBORw0KGgo=</binary>
</FictionBook>`;

  it('reads metadata, sections and cover', () => {
    const book = parseFb2(enc(fb2));
    expect(book.title).toBe('Alice in Wonderland');
    expect(book.author).toBe('Lewis Carroll');
    expect(book.language).toBe('en');
    expect(book.chapters.map((c) => c.title)).toEqual(['Chapter I. Down the Rabbit-Hole', 'Chapter II']);
    expect(book.chapters[0].paragraphs).toEqual(['Alice was beginning to get very tired.', 'So she was considering.']);
    expect(book.chapters[1].paragraphs).toEqual(['An epigraph.', 'Curiouser and curiouser!']);
    expect(book.cover?.mimeType).toBe('image/png');
    expect(book.cover?.data[1]).toBe(0x50);
  });
});

describe('detectFormat', () => {
  it('detects supported extensions', () => {
    expect(detectFormat('book.EPUB')).toBe('epub');
    expect(detectFormat('book.fb2')).toBe('fb2');
    expect(detectFormat('a.pdf')).toBe('pdf');
    expect(detectFormat('a.txt')).toBe('txt');
    expect(detectFormat('a.docx')).toBeNull();
  });
});
