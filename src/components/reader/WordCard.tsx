import { useEffect, useState } from 'react';
import { BookmarkCheck, BookmarkPlus, Download, Loader2, Volume2, X } from 'lucide-react';
import { ANKI_HINT, downloadAnki } from '../../lib/ankiExport';
import { supabase } from '../../lib/supabase';
import { canSpeak, speak, type TtsPrefs } from '../../lib/speech';
import type { Book, DictionaryWord } from '../../lib/types';
import type { Token } from '../../lib/text/tokenize';
import { stripNiqqud, hasNiqqud } from '../../lib/text/hebrew';

interface Example {
  id: string;
  chapter_index: number;
  text: string;
}

export interface WordCardProps {
  token: Token;
  sentenceId: string;
  sentenceText: string;
  entry?: DictionaryWord;
  book: Book;
  saved: boolean;
  tts?: TtsPrefs;
  onToggleSave: () => Promise<void>;
  onClose: () => void;
  onJump: (chapterIndex: number, sentenceId: string) => void;
}

function highlight(text: string, word: string) {
  const idx = text.toLowerCase().indexOf(word.toLowerCase());
  if (idx < 0 || !word) return text;
  return (<>{text.slice(0, idx)}<mark className="rounded bg-accent-soft px-0.5 text-inherit">{text.slice(idx, idx + word.length)}</mark>{text.slice(idx + word.length)}</>);
}

export default function WordCard({ token, sentenceId, sentenceText, entry, book, saved, tts, onToggleSave, onClose, onJump }: WordCardProps) {
  const [examples, setExamples] = useState<Example[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [ankiDone, setAnkiDone] = useState(false);
  const rtl = book.source_language === 'he';
  const lemma = token.l ?? token.n ?? token.t;

  useEffect(() => {
    let cancelled = false;
    setExamples(null);
    supabase
      .rpc('find_word_examples', { p_book_id: book.id, p_normalized: token.n, p_lemma: token.l ?? null, p_exclude_sentence: sentenceId, p_limit: 6 })
      .then(({ data }) => {
        if (!cancelled) setExamples((data ?? []) as Example[]);
      });
    return () => {
      cancelled = true;
    };
  }, [book.id, token.n, token.l, sentenceId]);

  const exportAnki = () => {
    downloadAnki([
      {
        word: token.t,
        lemma,
        word_no_niqqud: book.source_language === 'he' ? token.n ?? null : null,
        source_language: book.source_language,
        translations: entry?.translations ?? [],
        transcription: entry?.transcription,
        part_of_speech: entry?.part_of_speech,
        context_sentence: sentenceText,
        book_title: book.title,
      },
    ]);
    setAnkiDone(true);
    setTimeout(() => setAnkiDone(false), 5000);
  };

  const toggle = async () => {
    setBusy(true);
    try {
      await onToggleSave();
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="fade-up fixed inset-x-0 bottom-0 z-50 h-[92dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-[var(--r-line)] bg-[var(--r-bg)] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-[var(--r-fg)] shadow-2xl md:inset-x-auto md:bottom-0 md:right-0 md:top-0 md:h-auto md:max-h-none md:w-[400px] md:rounded-none md:border-l md:border-t-0 md:p-6">
      <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--r-line)] md:hidden" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0" dir={rtl ? 'rtl' : 'ltr'}>
          <h2 className={'break-words text-4xl font-semibold leading-tight ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-display')}>{token.t}</h2>
          {lemma !== (token.n ?? token.t) && <p className="mt-1 text-sm text-[var(--r-muted)]">лемма: <span className="font-medium text-[var(--r-fg)]">{lemma}</span></p>}
          {rtl && hasNiqqud(token.t) && <p className="mt-1 text-sm text-[var(--r-muted)]">без огласовок: <span className="font-medium text-[var(--r-fg)]">{stripNiqqud(token.t)}</span></p>}
        </div>
        <button onClick={onClose} className="grid min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-full hover:bg-[var(--r-hl)]"><X className="h-5 w-5" /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {entry?.transcription && <span className="rounded-full border border-[var(--color-accent)]/40 px-3 py-1 font-serif">[{entry.transcription.replace(/^\/|\/$/g, '')}]</span>}
        {entry?.part_of_speech && <span className="rounded-full border border-[var(--r-line)] px-3 py-1 italic text-[var(--r-muted)]">{entry.part_of_speech}</span>}
        {canSpeak() && (
          <button onClick={() => speak(token.t, book.source_language, tts)} className="flex min-h-[40px] items-center gap-1 rounded-full border border-[var(--r-line)] px-3 py-1 hover:bg-[var(--r-hl)]"><Volume2 className="h-4 w-4" />Произношение</button>
        )}
      </div>
      <section className="mt-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--r-muted)]">Переводы</h3>
        {entry ? (
          entry.translations.length ? (
            <ol className="mt-2 space-y-1.5">
              {entry.translations.map((t, i) => <li key={i} className={i === 0 ? 'text-lg font-semibold' : ''}><span className="mr-2 text-sm text-[var(--r-muted)]">{i + 1}.</span>{t}</li>)}
            </ol>
          ) : <p className="mt-2 text-[var(--r-muted)]">Перевод не найден</p>
        ) : <p className="mt-2 flex items-center gap-2 text-[var(--r-muted)]"><Loader2 className="h-4 w-4 animate-spin" />Загружаем перевод…</p>}
      </section>
      <button onClick={() => void toggle()} disabled={busy} className={'mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold transition ' + (saved ? 'border border-[var(--color-accent)] text-[var(--color-accent)]' : 'bg-[var(--color-accent)] text-[var(--r-bg)] hover:brightness-110')}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? <BookmarkCheck className="h-5 w-5" /> : <BookmarkPlus className="h-5 w-5" />}
        {saved ? 'В словаре' : 'Добавить в словарь'}
      </button>
      <button onClick={exportAnki} className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--r-line)] px-4 py-2 text-sm font-medium hover:bg-[var(--r-hl)]"><Download className="h-4 w-4" />В Anki</button>
      {ankiDone && <p className="mt-2 text-center text-xs text-[var(--r-muted)]">{ANKI_HINT}</p>}
      <section className="mt-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--r-muted)]">В этом предложении</h3>
        <p className="mt-2 font-serif leading-relaxed" dir={rtl ? 'rtl' : 'ltr'}>{highlight(sentenceText, token.t)}</p>
      </section>
      <section className="mt-6 pb-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--r-muted)]">Примеры из книги</h3>
        {examples === null ? <Loader2 className="mt-2 h-4 w-4 animate-spin" /> : examples.length === 0 ? <p className="mt-2 text-sm text-[var(--r-muted)]">Других примеров в книге нет.</p> : (
          <ul className="mt-2 space-y-3">
            {examples.map((ex) => (
              <li key={ex.id}>
                <button onClick={() => onJump(ex.chapter_index, ex.id)} className="w-full rounded-lg p-2 text-left font-serif text-[15px] leading-relaxed hover:bg-[var(--r-hl)]" dir={rtl ? 'rtl' : 'ltr'}>
                  {highlight(ex.text, token.t)}
                  <span className="mt-1 block font-sans text-xs text-[var(--r-muted)]">глава {ex.chapter_index + 1}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
