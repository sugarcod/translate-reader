import { supabase, publicCoverUrl } from './supabase';
import { parseBookFile, type BookFormat } from './parsers';
import { processChapters } from './text/process';
import { ensureTranslations } from './api';
import type { Book } from './types';
import type { SourceLanguage, TargetLanguage } from './languages';

export type ProgressListener = (bookId: string, progress: number, stage: string) => void;

function extOf(mime: string) {
  return mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : mime.includes('gif') ? 'gif' : mime.includes('svg') ? 'svg' : 'jpg';
}

async function updateBook(id: string, patch: Partial<Book>) {
  const { error } = await supabase.from('books').update(patch).eq('id', id);
  if (error) throw error;
}

export async function uploadCover(userId: string, bookId: string, data: Blob, mime: string): Promise<{ path: string; url: string }> {
  const path = userId + '/' + bookId + '-' + Date.now() + '.' + extOf(mime);
  const { error } = await supabase.storage.from('covers').upload(path, data, { contentType: mime, upsert: true });
  if (error) throw error;
  return { path, url: publicCoverUrl(path) };
}

export interface NewBookInput {
  file: File;
  format: BookFormat;
  title: string;
  author: string;
  language: SourceLanguage;
  cover?: File | null;
}

/** Create the book row and upload the original file (status: uploaded). */
export async function createBook(userId: string, input: NewBookInput): Promise<Book> {
  const { data, error } = await supabase
    .from('books')
    .insert({ user_id: userId, title: input.title.trim(), author: input.author.trim() || null, source_language: input.language, file_format: input.format, file_size: input.file.size, status: 'uploaded', processing_stage: 'Файл загружается' })
    .select('*')
    .single();
  if (error) throw error;
  const book = data as Book;
  const path = userId + '/' + book.id + '/original.' + input.format;
  const up = await supabase.storage.from('books').upload(path, input.file, { upsert: true, contentType: input.file.type || 'application/octet-stream' });
  if (up.error) {
    await supabase.from('books').delete().eq('id', book.id);
    throw up.error;
  }
  const patch: Partial<Book> = { file_path: path, processing_stage: 'Ожидает обработки' };
  if (input.cover) {
    const c = await uploadCover(userId, book.id, input.cover, input.cover.type || 'image/jpeg').catch(() => null);
    if (c) Object.assign(patch, { cover_path: c.path, cover_url: c.url });
  }
  await updateBook(book.id, patch);
  return { ...book, ...patch };
}

/**
 * Background processing pipeline: parse → segment → tokenize → store chapters & sentences →
 * dedupe words against the global dictionary → translate missing words in batches.
 */
export async function processBook(book: Book, target: TargetLanguage, onProgress: ProgressListener, fileOverride?: Blob): Promise<void> {
  const report = async (progress: number, stage: string, persist = true) => {
    onProgress(book.id, progress, stage);
    if (persist) await supabase.from('books').update({ processing_progress: Math.round(progress), processing_stage: stage }).eq('id', book.id);
  };
  try {
    await updateBook(book.id, { status: 'processing', error_message: null, processing_progress: 0, processing_stage: 'Чтение файла' });
    let blob = fileOverride;
    if (!blob) {
      if (!book.file_path) throw new Error('Файл книги не найден в хранилище');
      const dl = await supabase.storage.from('books').download(book.file_path);
      if (dl.error) throw dl.error;
      blob = dl.data;
    }
    await report(5, 'Извлечение текста');
    const parsed = await parseBookFile(blob, book.file_format ?? 'txt', (p) => onProgress(book.id, 5 + p * 15, 'Извлечение текста из PDF'));
    if (!parsed.chapters.length) throw new Error('В файле не найден текст');

    // embedded cover (EPUB / FB2) if the user didn't provide one
    if (!book.cover_url && parsed.cover) {
      const c = await uploadCover(book.user_id, book.id, new Blob([parsed.cover.data.slice().buffer as ArrayBuffer], { type: parsed.cover.mimeType }), parsed.cover.mimeType).catch(() => null);
      if (c) await updateBook(book.id, { cover_path: c.path, cover_url: c.url });
    }

    await report(20, 'Разбивка на предложения и слова');
    const processed = processChapters(parsed.chapters, book.source_language);

    // idempotent: clear any partial results from a previous attempt
    await supabase.from('chapters').delete().eq('book_id', book.id);

    const chapterRows = processed.chapters.map((c) => ({
      book_id: book.id,
      chapter_index: c.index,
      title: c.title.slice(0, 300),
      sentence_start: c.sentenceStart,
      sentence_count: c.sentences.length,
      word_count: c.wordCount,
    }));
    const { data: insertedChapters, error: chErr } = await supabase.from('chapters').insert(chapterRows).select('id, chapter_index');
    if (chErr) throw chErr;
    const chapterIds = new Map((insertedChapters ?? []).map((c) => [c.chapter_index as number, c.id as string]));

    const allSentences = processed.chapters.flatMap((c) =>
      c.sentences.map((s) => ({
        book_id: book.id,
        chapter_id: chapterIds.get(c.index)!,
        chapter_index: c.index,
        sentence_index: s.sentenceIndex,
        paragraph_index: s.paragraphIndex,
        global_index: s.globalIndex,
        text: s.text,
        tokens: s.tokens,
      })),
    );
    const BATCH = 400;
    for (let i = 0; i < allSentences.length; i += BATCH) {
      const { error } = await supabase.from('sentences').insert(allSentences.slice(i, i + BATCH));
      if (error) throw error;
      await report(20 + (Math.min(i + BATCH, allSentences.length) / allSentences.length) * 30, 'Сохранение предложений', i % (BATCH * 5) === 0);
    }

    await updateBook(book.id, {
      chapter_count: processed.chapters.length,
      sentence_count: processed.sentenceCount,
      word_count: processed.wordCount,
      unique_word_count: processed.uniqueWords.length,
      ...(parsed.title && book.title === 'Без названия' ? { title: parsed.title } : {}),
    });

    await report(50, 'Перевод слов');
    let lastPersist = 0;
    await ensureTranslations(book.source_language, target, processed.uniqueWords, (done, total) => {
      const p = 50 + (total ? (done / total) * 50 : 50);
      const persist = Date.now() - lastPersist > 4000;
      if (persist) lastPersist = Date.now();
      void report(Math.min(p, 99), 'Перевод слов: ' + done + ' из ' + total, persist);
    });

    await updateBook(book.id, { status: 'ready', processing_progress: 100, processing_stage: null, error_message: null });
    onProgress(book.id, 100, 'Готово');
  } catch (e) {
    const message = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
    await supabase.from('books').update({ status: 'error', error_message: message.slice(0, 500), processing_stage: null }).eq('id', book.id);
    onProgress(book.id, 0, 'Ошибка');
    throw e;
  }
}

export async function deleteBook(book: Book): Promise<void> {
  const paths: string[] = [];
  if (book.file_path) paths.push(book.file_path);
  // remove everything under the book folder (original + any extras)
  const listed = await supabase.storage.from('books').list(book.user_id + '/' + book.id);
  for (const f of listed.data ?? []) paths.push(book.user_id + '/' + book.id + '/' + f.name);
  if (paths.length) await supabase.storage.from('books').remove([...new Set(paths)]);
  if (book.cover_path) await supabase.storage.from('covers').remove([book.cover_path]);
  // chapters, sentences and sentence translations cascade; vocabulary keeps the word with book_id = null
  const { error } = await supabase.from('books').delete().eq('id', book.id);
  if (error) throw error;
}
