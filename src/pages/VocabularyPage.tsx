import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Search, Trash2, Volume2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SOURCE_LANGUAGE_CODES, SOURCE_LANGUAGES, type SourceLanguage } from '../lib/languages';
import type { VocabularyItem } from '../lib/types';
import { canSpeak, speak } from '../lib/speech';
import Spinner from '../components/Spinner';

export default function VocabularyPage() {
  const [items, setItems] = useState<VocabularyItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [lang, setLang] = useState<SourceLanguage | 'all'>('all');
  const [book, setBook] = useState<string>('all');

  useEffect(() => {
    supabase.from('user_vocabulary').select('*').order('created_at', { ascending: false }).then(({ data }) => setItems((data ?? []) as VocabularyItem[]));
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

  const remove = async (id: string) => {
    setItems((list) => list?.filter((i) => i.id !== id) ?? null);
    await supabase.from('user_vocabulary').delete().eq('id', id);
  };

  return (
    <div>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-ink-soft">Личный словарь</p>
          <h1 className="mt-1 font-serif text-4xl font-semibold">Мои слова <span className="text-2xl text-ink-soft">{items?.length ?? ''}</span></h1>
        </div>
        <Link to={'/vocabulary/review' + (lang !== 'all' ? '?lang=' + lang : '')} className={'flex items-center justify-center gap-2 rounded-full px-5 py-3 font-semibold shadow-sm ' + (items?.length ? 'bg-accent text-white hover:bg-orange-900' : 'pointer-events-none bg-paper-2 text-ink-soft')}>
          <Brain className="h-5 w-5" />Повторение{due ? ' · ' + due : ''}
        </Link>
      </div>
      <div className="mt-6 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по слову или переводу" className="w-full rounded-full border border-line bg-white py-2.5 pl-10 pr-4 outline-none focus:border-accent" />
        </div>
        <select value={lang} onChange={(e) => setLang(e.target.value as SourceLanguage | 'all')} className="rounded-full border border-line bg-white px-4 py-2.5">
          <option value="all">Все языки</option>
          {SOURCE_LANGUAGE_CODES.map((c) => <option key={c} value={c}>{SOURCE_LANGUAGES[c].flag} {SOURCE_LANGUAGES[c].name}</option>)}
        </select>
        <select value={book} onChange={(e) => setBook(e.target.value)} className="max-w-xs rounded-full border border-line bg-white px-4 py-2.5">
          <option value="all">Все книги</option>
          {books.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </div>
      {items === null ? <Spinner full /> : visible.length === 0 ? (
        <div className="mt-16 text-center">
          <p className="font-serif text-2xl">{items.length ? 'Ничего не найдено' : 'Словарь пуст'}</p>
          <p className="mt-2 text-ink-soft">Нажмите на слово в читалке и выберите «Добавить в словарь».</p>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
          {visible.map((i) => {
            const rtl = i.source_language === 'he';
            return (
              <li key={i.id} className="group flex gap-4 p-4 sm:p-5">
                <span className="mt-1 text-xl">{SOURCE_LANGUAGES[i.source_language].flag}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className={'text-xl font-semibold ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-serif')} dir={rtl ? 'rtl' : 'ltr'}>{i.word}</span>
                    {i.lemma && i.lemma !== i.word_normalized && <span className="text-sm text-ink-soft">({i.lemma})</span>}
                    {i.transcription && <span className="text-sm text-ink-soft">[{i.transcription.replace(/^\/|\/$/g, '')}]</span>}
                    {i.part_of_speech && <span className="text-xs italic text-ink-soft">{i.part_of_speech}</span>}
                  </div>
                  <p className="mt-1">{i.translations.slice(0, 4).join(', ') || '—'}</p>
                  {i.context_sentence && <p className="mt-2 line-clamp-2 font-serif text-sm italic text-ink-soft" dir={rtl ? 'rtl' : 'ltr'}>«{i.context_sentence}»</p>}
                  <p className="mt-2 text-xs text-ink-soft">{i.book_title ? '📖 ' + i.book_title : ''}{i.review_count ? ' · повторений: ' + i.review_count + ', верно: ' + i.correct_count : ''}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  {canSpeak() && <button onClick={() => speak(i.word, i.source_language)} className="rounded-full p-2 text-ink-soft hover:bg-paper-2" title="Произношение"><Volume2 className="h-4 w-4" /></button>}
                  <button onClick={() => void remove(i.id)} className="rounded-full p-2 text-ink-soft hover:bg-red-50 hover:text-red-600" title="Удалить"><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
