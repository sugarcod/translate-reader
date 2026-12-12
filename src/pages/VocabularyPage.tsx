import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Check, Download, Search, Trash2, Volume2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SOURCE_LANGUAGE_CODES, SOURCE_LANGUAGES, type SourceLanguage } from '../lib/languages';
import type { VocabularyItem } from '../lib/types';
import { canSpeak, speak, ttsPrefsFrom } from '../lib/speech';
import { useAuth } from '../contexts/AuthContext';
import { ANKI_HINT, downloadAnki } from '../lib/ankiExport';
import Spinner from '../components/Spinner';

export default function VocabularyPage() {
  const { readerSettings } = useAuth();
  const [items, setItems] = useState<VocabularyItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [lang, setLang] = useState<SourceLanguage | 'all'>('all');
  const [book, setBook] = useState<string>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    supabase.from('user_vocabulary').select('*').order('created_at', { ascending: false }).then(({ data }) => setItems((data ?? []) as VocabularyItem[]));
    return () => window.clearTimeout(toastTimer.current);
  }, []);

  const books = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of items ?? []) if (i.book_title) m.set(i.book_id ?? i.book_title, i.book_title);
    return [...m.entries()];
  }, [items]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter(
      (i) => (lang === 'all' || i.source_language === lang) && (book === 'all' || (i.book_id ?? i.book_title) === book) && (!q || i.word.toLowerCase().includes(q) || i.word_normalized.includes(q) || i.translations.some((t) => t.toLowerCase().includes(q))),
    );
  }, [items, query, lang, book]);

  const due = (items ?? []).filter((i) => new Date(i.next_review_at) <= new Date()).length;
  const selectedVisible = visible.filter((i) => selected.has(i.id));
  const allVisibleSelected = visible.length > 0 && selectedVisible.length === visible.length;
  // hand-picked words win; otherwise everything that matches the current filters
  const toExport = selected.size > 0 ? (items ?? []).filter((i) => selected.has(i.id)) : visible;

  const toggleOne = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((s) => {
      const next = new Set(s);
      if (allVisibleSelected) visible.forEach((i) => next.delete(i.id));
      else visible.forEach((i) => next.add(i.id));
      return next;
    });

  const exportAnki = () => {
    if (!toExport.length) return;
    downloadAnki(toExport);
    setToast(ANKI_HINT);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 7000);
  };

  const remove = async (id: string) => {
    setItems((list) => list?.filter((i) => i.id !== id) ?? null);
    setSelected((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    await supabase.from('user_vocabulary').delete().eq('id', id);
  };

  const hasItems = !!items?.length;

  return (
    <div>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Личный словарь</p>
          <h1 className="mt-1 font-display text-4xl font-semibold sm:text-5xl">Картотека <em className="text-forest">слов</em> <span className="text-2xl text-ink-soft">{items?.length ?? ''}</span></h1>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:gap-3">
          <button onClick={exportAnki} disabled={!toExport.length} className="flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#cf9a4e] to-[#a3722f] px-5 py-3 font-semibold text-[#1d1915] shadow-[0_10px_22px_-12px_rgba(120,80,30,.9)] ring-1 ring-[#7d5420]/30 hover:brightness-105 disabled:pointer-events-none disabled:opacity-40">
            <Download className="h-5 w-5" />Экспорт в Anki{toExport.length ? ' · ' + toExport.length : ''}
          </button>
          <Link to={'/vocabulary/review' + (lang !== 'all' ? '?lang=' + lang : '')} className={'flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-3 font-semibold shadow-sm ' + (hasItems ? 'bg-accent text-white hover:bg-forest-deep' : 'pointer-events-none bg-paper-2 text-ink-soft')}>
            <Brain className="h-5 w-5" />Повторение{due ? ' · ' + due : ''}
          </Link>
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по слову или переводу" className="min-h-[44px] w-full rounded-full border border-line bg-white py-2.5 pl-10 pr-4 outline-none focus:border-accent" />
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex md:gap-3">
          <select value={lang} onChange={(e) => setLang(e.target.value as SourceLanguage | 'all')} className="min-h-[44px] w-full min-w-0 rounded-full border border-line bg-white px-4 py-2.5">
            <option value="all">Все языки</option>
            {SOURCE_LANGUAGE_CODES.map((c) => <option key={c} value={c}>{SOURCE_LANGUAGES[c].flag} {SOURCE_LANGUAGES[c].name}</option>)}
          </select>
          <select value={book} onChange={(e) => setBook(e.target.value)} className="min-h-[44px] w-full min-w-0 rounded-full border border-line bg-white px-4 py-2.5 md:max-w-xs">
            <option value="all">Все книги</option>
            {books.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </div>
      </div>

      {hasItems && visible.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-medium">
            <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} className="h-5 w-5 accent-[var(--color-accent)]" />Выбрать все{visible.length !== items?.length ? ' (' + visible.length + ')' : ''}
          </label>
          <span className="text-ink-soft">{selected.size > 0 ? 'Выбрано: ' + selected.size + ' — в Anki уйдут только они' : 'Ничего не выбрано — в Anki уйдёт всё, что показано'}</span>
          {selected.size > 0 && <button onClick={() => setSelected(new Set())} className="flex min-h-[44px] items-center gap-1 font-semibold text-accent hover:underline"><X className="h-4 w-4" />Сбросить</button>}
        </div>
      )}

      {items === null ? <Spinner full /> : visible.length === 0 ? (
        <div className="mt-16 text-center">
          <p className="font-display text-3xl italic">{items.length ? 'Ничего не найдено' : 'Словарь пуст'}</p>
          <p className="mt-2 text-ink-soft">Нажмите на слово в читалке и выберите «+ В словарь».</p>
        </div>
      ) : (
        <ul className="mt-3 grid gap-4 md:grid-cols-2">
          {visible.map((i) => {
            const rtl = i.source_language === 'he';
            const on = selected.has(i.id);
            return (
              <li key={i.id} className={'catalog-card group flex gap-2 p-3 pb-10 sm:gap-3 sm:p-4 sm:pb-10 ' + (on ? 'ring-2 ring-gold/60' : '')}>
                <label className="grid min-h-[44px] min-w-[36px] shrink-0 cursor-pointer place-items-start pt-1 sm:min-w-[28px]" title="Выбрать">
                  <input type="checkbox" checked={on} onChange={() => toggleOne(i.id)} className="h-5 w-5 accent-[var(--color-accent)]" />
                </label>
                <span className="stamp absolute bottom-3 right-4" title={SOURCE_LANGUAGES[i.source_language].name}>{i.source_language}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className={'break-words text-2xl font-semibold leading-none ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-display')} dir={rtl ? 'rtl' : 'ltr'}>{i.word}</span>
                    {i.lemma && i.lemma !== i.word_normalized && <span className="text-sm text-ink-soft">({i.lemma})</span>}
                    {i.transcription && <span className="text-sm text-ink-soft">[{i.transcription.replace(/^\/|\/$/g, '')}]</span>}
                    {i.part_of_speech && <span className="text-xs italic text-ink-soft">{i.part_of_speech}</span>}
                  </div>
                  <p className="mt-1 break-words">{i.translations.slice(0, 4).join(', ') || '—'}</p>
                  {i.context_sentence && <p className="mt-2 line-clamp-2 font-serif text-sm italic text-ink-soft" dir={rtl ? 'rtl' : 'ltr'}>«{i.context_sentence}»</p>}
                  <p className="mt-2 text-xs text-ink-soft">{i.book_title ? '📖 ' + i.book_title : ''}{i.review_count ? ' · повторений: ' + i.review_count + ', верно: ' + i.correct_count : ''}</p>
                </div>
                <div className="flex shrink-0 flex-col">
                  {canSpeak() && <button onClick={() => speak(i.word, i.source_language, ttsPrefsFrom(readerSettings))} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-ink-soft hover:bg-paper-2" title="Произношение"><Volume2 className="h-4 w-4" /></button>}
                  <button onClick={() => void remove(i.id)} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-ink-soft hover:bg-copper/10 hover:text-copper" title="Удалить"><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {toast && (
        <div role="status" className="fade-up fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-paper shadow-2xl md:bottom-6">
          <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#e7c27f]" />
          <span className="flex-1">{toast}</span>
          <button onClick={() => setToast(null)} className="shrink-0 text-paper/70 hover:text-paper" aria-label="Закрыть"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
