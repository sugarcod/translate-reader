import type { SourceLanguage } from '../languages';
import type { RawChapter } from './chapters';
import { splitSentences } from './segment';
import { tokenize, wordCount, type Token } from './tokenize';
import { wordNoNiqqud } from './normalize';

export interface ProcessedSentence {
  sentenceIndex: number;
  paragraphIndex: number;
  globalIndex: number;
  text: string;
  tokens: Token[];
}
export interface ProcessedChapter {
  index: number;
  title: string;
  sentenceStart: number;
  wordCount: number;
  sentences: ProcessedSentence[];
}
export interface UniqueWord {
  normalized: string;
  lemma: string;
  original: string;
  noNiqqud: string | null;
  count: number;
}
export interface ProcessedBook {
  chapters: ProcessedChapter[];
  sentenceCount: number;
  wordCount: number;
  uniqueWords: UniqueWord[];
}

export function processChapters(raw: RawChapter[], lang: SourceLanguage): ProcessedBook {
  let global = 0;
  let totalWords = 0;
  const unique = new Map<string, UniqueWord>();
  const chapters: ProcessedChapter[] = [];
  raw.forEach((ch) => {
    const sentences: ProcessedSentence[] = [];
    let chWords = 0;
    const start = global;
    ch.paragraphs.forEach((p, pi) => {
      for (const text of splitSentences(p, lang)) {
        const tokens = tokenize(text, lang);
        chWords += wordCount(tokens);
        for (const t of tokens) {
          if (t.k !== 'w' || !t.n) continue;
          const u = unique.get(t.n);
          if (u) u.count++;
          else unique.set(t.n, { normalized: t.n, lemma: t.l ?? t.n, original: t.t, noNiqqud: wordNoNiqqud(t.t, lang), count: 1 });
        }
        sentences.push({ sentenceIndex: sentences.length, paragraphIndex: pi, globalIndex: global++, text, tokens });
      }
    });
    if (!sentences.length) return;
    totalWords += chWords;
    chapters.push({ index: chapters.length, title: ch.title.trim() || 'Глава ' + (chapters.length + 1), sentenceStart: start, wordCount: chWords, sentences });
  });
  return {
    chapters,
    sentenceCount: global,
    wordCount: totalWords,
    uniqueWords: [...unique.values()].sort((a, b) => b.count - a.count),
  };
}
