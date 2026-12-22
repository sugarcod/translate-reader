import type { SourceLanguage, TargetLanguage } from './languages';
import type { Token } from './text/tokenize';

export type Theme = 'light' | 'dark' | 'sepia';
export type ViewMode = 'scroll' | 'paged';
export type BookStatus = 'uploaded' | 'processing' | 'ready' | 'error';

export type TtsEngine = 'auto' | 'browser' | 'google';

export interface ReaderSettings {
  fontSize: number;
  lineHeight: number;
  theme: Theme;
  viewMode: ViewMode;
  fontFamily: 'serif' | 'sans';
  ttsEngine: TtsEngine;
  ttsRate: number;
  ttsVoices?: Partial<Record<SourceLanguage, string>>;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = { fontSize: 20, lineHeight: 1.7, theme: 'light', viewMode: 'scroll', fontFamily: 'serif', ttsEngine: 'auto', ttsRate: 1, ttsVoices: {} };

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  target_language: TargetLanguage;
  reader_settings: Partial<ReaderSettings> | null;
}

export interface Book {
  is_public?: boolean;
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  source_language: SourceLanguage;
  file_path: string | null;
  file_format: 'txt' | 'epub' | 'fb2' | 'pdf' | null;
  file_size: number | null;
  cover_path: string | null;
  cover_url: string | null;
  status: BookStatus;
  processing_progress: number;
  processing_stage: string | null;
  error_message: string | null;
  chapter_count: number;
  sentence_count: number;
  word_count: number;
  unique_word_count: number;
  current_chapter: number;
  current_sentence: number;
  scroll_position: number;
  progress_percent: number;
  last_read_at: string | null;
  created_at: string;
  is_public?: boolean;
}

export interface Chapter {
  id: string;
  book_id: string;
  chapter_index: number;
  title: string;
  sentence_start: number;
  sentence_count: number;
  word_count: number;
}

export interface Sentence {
  id: string;
  chapter_index: number;
  sentence_index: number;
  paragraph_index: number;
  global_index: number;
  text: string;
  tokens: Token[];
}

export interface DictionaryWord {
  id: string;
  source_language: SourceLanguage;
  target_language: TargetLanguage;
  word_normalized: string;
  word_original: string | null;
  lemma: string | null;
  word_no_niqqud: string | null;
  transcription: string | null;
  part_of_speech: string | null;
  translations: string[];
}

export interface VocabularyItem {
  id: string;
  dictionary_word_id: string | null;
  word: string;
  word_normalized: string;
  lemma: string | null;
  word_no_niqqud: string | null;
  source_language: SourceLanguage;
  target_language: TargetLanguage;
  translations: string[];
  transcription: string | null;
  part_of_speech: string | null;
  book_id: string | null;
  book_title: string | null;
  context_sentence: string | null;
  review_count: number;
  correct_count: number;
  streak: number;
  interval_days: number;
  last_reviewed_at: string | null;
  next_review_at: string;
  created_at: string;
}

export const STATUS_LABELS: Record<BookStatus, string> = {
  uploaded: 'Загружено',
  processing: 'Обрабатывается',
  ready: 'Готово',
  error: 'Ошибка',
};
