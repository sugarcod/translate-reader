export type SourceLanguage = 'en' | 'de' | 'fr' | 'he';
export type TargetLanguage = 'ru' | 'en' | 'uk' | 'de' | 'fr' | 'he' | 'es';

export interface LanguageInfo {
  code: string;
  name: string;
  native: string;
  flag: string;
  rtl: boolean;
  speech: string;
}

export const SOURCE_LANGUAGES: Record<SourceLanguage, LanguageInfo> = {
  en: { code: 'en', name: 'Английский', native: 'English', flag: '🇬🇧', rtl: false, speech: 'en-US' },
  de: { code: 'de', name: 'Немецкий', native: 'Deutsch', flag: '🇩🇪', rtl: false, speech: 'de-DE' },
  fr: { code: 'fr', name: 'Французский', native: 'Français', flag: '🇫🇷', rtl: false, speech: 'fr-FR' },
  he: { code: 'he', name: 'Иврит', native: 'עברית', flag: '🇮🇱', rtl: true, speech: 'he-IL' },
};

export const TARGET_LANGUAGES: Record<TargetLanguage, LanguageInfo> = {
  ru: { code: 'ru', name: 'Русский', native: 'Русский', flag: '🇷🇺', rtl: false, speech: 'ru-RU' },
  en: { code: 'en', name: 'Английский', native: 'English', flag: '🇬🇧', rtl: false, speech: 'en-US' },
  uk: { code: 'uk', name: 'Украинский', native: 'Українська', flag: '🇺🇦', rtl: false, speech: 'uk-UA' },
  de: { code: 'de', name: 'Немецкий', native: 'Deutsch', flag: '🇩🇪', rtl: false, speech: 'de-DE' },
  fr: { code: 'fr', name: 'Французский', native: 'Français', flag: '🇫🇷', rtl: false, speech: 'fr-FR' },
  he: { code: 'he', name: 'Иврит', native: 'עברית', flag: '🇮🇱', rtl: true, speech: 'he-IL' },
  es: { code: 'es', name: 'Испанский', native: 'Español', flag: '🇪🇸', rtl: false, speech: 'es-ES' },
};

export const SOURCE_LANGUAGE_CODES = Object.keys(SOURCE_LANGUAGES) as SourceLanguage[];
export const TARGET_LANGUAGE_CODES = Object.keys(TARGET_LANGUAGES) as TargetLanguage[];
export const DEFAULT_TARGET_LANGUAGE: TargetLanguage = 'ru';

export function isSourceLanguage(v: unknown): v is SourceLanguage {
  return typeof v === 'string' && v in SOURCE_LANGUAGES;
}
export function isTargetLanguage(v: unknown): v is TargetLanguage {
  return typeof v === 'string' && v in TARGET_LANGUAGES;
}
export function isRtl(lang: string): boolean {
  return lang === 'he';
}
