import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookPlus, Loader2, Pencil, RotateCw, Search, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { deleteBook } from '../lib/books';
import { STATUS_LABELS, type Book, type BookStatus } from '../lib/types';
import { SOURCE_LANGUAGE_CODES, SOURCE_LANGUAGES, type SourceLanguage } from '../lib/languages';
import { useProcessing } from '../contexts/ProcessingContext';
import BookCover from '../components/BookCover';
import UploadBookModal from '../components/UploadBookModal';
import Spinner from '../components/Spinner';

type SortKey = 'date' | 'title' | 'progress' | 'recent';

const STATUS_STYLE: Record<BookStatus, string> = {
  uploaded: 'bg-paper-2 text-ink-soft',
  processing: 'bg-[#f3e2c4] text-[#7a4d14]',
  ready: 'bg-accent-soft text-forest',
  error: 'bg-copper/15 text-[#8a3a20]',
};

export default function LibraryPage() {
  const { jobs, start, isRunning, onFinished } = useProcessing();
  const [books, setBooks] = useState<Book[] | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [query, setQuery] = useState('');
  const [lang, setLang] = useState<SourceLanguage | 'all'>('all');
  const [status, setStatus] = useState<BookStatus | 'all'>('all');
  const [sort, setSort] = useState<SortKey>('date');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Book | null>(null);
  const [newTitle, setNewTitle] = useState('');


  const load = useCallback(async () => {
    const { data, error } = await supabase.from('books').select('*').order('created_at', { ascending: false });
    if (!error) setBooks((data ?? []) as Book[]);
  }, []);

  useEffect(() => {
    void load();
    return onFinished(() => void load());
  }, [load, onFinished]);

  // refresh while something is processing (also picks up status written by other tabs)
  useEffect(() => {
    if (!books?.some((b) => b.status === 'processing' || b.status === 'uploaded')) return;
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [books, load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (books ?? []).filter(
      (b) => (lang === 'all' || b.source_language === lang) && (status === 'all' || b.status === status) && (!q || b.title.toLowerCase().includes(q) || (b.author ?? '').toLowerCase().includes(q)),
    );
    return list.sort((a, b) =>
      sort === 'title' ? a.title.localeCompare(b.title, 'ru') : sort === 'progress' ? b.progress_percent - a.progress_percent : sort === 'recent' ? (b.last_read_at ?? '').localeCompare(a.last_read_at ?? '') : b.created_at.localeCompare(a.created_at),
    );
  }, [books, query, lang, status, sort]);

  const remove = async (book: Book) => {
    if (!confirm('Удалить «' + book.title + '» вместе с прогрессом чтения?')) return;
    setDeleting(book.id);
    try {
      await deleteBook(book);
      setBooks((bs) => bs?.filter((b) => b.id !== book.id) ?? null);
    } catch (e) {
      alert('Не удалось удалить: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setDeleting(null);
    }
  };

  const rename = async () => {
    if (!renaming || !newTitle.trim()) return;
    const title = newTitle.trim();
    const { error } = await supabase.from('books').update({ title }).eq('id', renaming.id);
    if (error) {
      alert('Не удалось переименовать: ' + error.message);
      return;
    }
    setBooks((bs) => bs?.map((b) => (b.id === renaming.id ? { ...b, title } : b)) ?? null);
    setRenaming(null);
  };


  const continueBook = (books ?? []).filter((b) => b.status === 'ready' && b.last_read_at).sort((a, b) => (b.last_read_at ?? '').localeCompare(a.last_read_at ?? ''))[0];

  return (
    <div>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Моя библиотека</p>
          <h1 className="mt-1 font-display text-4xl font-semibold sm:text-5xl">Книжная <em className="text-forest">полка</em></h1>
        </div>
        <button onClick={() => setShowUpload(true)} className="flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-forest px-6 py-3 font-semibold text-paper shadow-[0_12px_24px_-12px_rgba(30,77,59,.9)] ring-1 ring-gold/50 ring-offset-2 ring-offset-paper hover:bg-forest-deep">
          <BookPlus className="h-5 w-5" />Добавить книгу
        </button>
      </div>

      {continueBook && (
        <Link to={'/read/' + continueBook.id} className="mt-6 flex items-center gap-4 rounded-2xl border border-line bg-white p-4 transition hover:shadow-md">
          <div className="h-20 w-14 shrink-0 overflow-hidden rounded-md shadow"><BookCover book={continueBook} className="!p-1 text-[8px]" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wider text-accent">Продолжить чтение</p>
            <p className="truncate font-display text-xl font-semibold">{continueBook.title}</p>
            <div className="mt-2 h-1.5 rounded-full bg-paper-2"><div className="h-full rounded-full bg-accent" style={{ width: continueBook.progress_percent + '%' }} /></div>
          </div>
          <span className="text-sm font-semibold text-ink-soft">{Math.round(continueBook.progress_percent)}%</span>
        </Link>
      )}

      <div className="mt-6 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по названию или автору" className="min-h-[44px] w-full rounded-full border border-line bg-white py-2.5 pl-10 pr-4 outline-none focus:border-accent" />
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex md:gap-3">
        <select value={lang} onChange={(e) => setLang(e.target.value as SourceLanguage | 'all')} className="min-h-[44px] w-full min-w-0 rounded-full border border-line bg-white px-4 py-2.5">
          <option value="all">Все языки</option>
          {SOURCE_LANGUAGE_CODES.map((c) => <option key={c} value={c}>{SOURCE_LANGUAGES[c].flag} {SOURCE_LANGUAGES[c].name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as BookStatus | 'all')} className="min-h-[44px] w-full min-w-0 rounded-full border border-line bg-white px-4 py-2.5">
          <option value="all">Любой статус</option>
          {(Object.keys(STATUS_LABELS) as BookStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="col-span-2 min-h-[44px] w-full min-w-0 md:col-span-1 rounded-full border border-line bg-white px-4 py-2.5">
          <option value="date">По дате добавления</option>
          <option value="recent">Недавно читали</option>
          <option value="title">По названию</option>
          <option value="progress">По прогрессу</option>
        </select>
      </div>
      </div>

      {books === null ? (
        <Spinner full label="Загружаем библиотеку" />
      ) : visible.length === 0 ? (
        <div className="mt-16 text-center">
          <p className="font-display text-3xl italic">{books.length ? 'Ничего не найдено' : 'Здесь пока пусто'}</p>
          <p className="mt-2 text-ink-soft">{books.length ? 'Попробуйте изменить фильтры.' : 'Загрузите первую книгу на английском, немецком, французском или иврите.'}</p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5">
          {visible.map((book) => {
            const job = jobs[book.id];
            const progress = job?.progress ?? book.processing_progress;
            const stage = job?.stage ?? book.processing_stage;
            const ready = book.status === 'ready';
            const stalled = (book.status === 'processing' || book.status === 'uploaded') && !isRunning(book.id) && !job;
            const card = (
              <div className="book aspect-[2/3]">
                <div className="absolute inset-0 overflow-hidden rounded-[inherit]"><BookCover book={book} /></div>
                {ready && book.progress_percent > 0 && <span className="ribbon" title="Прочитано">{Math.round(book.progress_percent)}%</span>}
                {!ready && (
                  <div className="absolute inset-0 z-[4] flex flex-col items-center justify-center gap-2 rounded-[inherit] bg-[#14110d]/65 p-3 text-center text-paper backdrop-blur-[2px]">
                    {book.status === 'error' ? <AlertTriangle className="h-6 w-6" /> : <Loader2 className={'h-6 w-6 ' + (stalled ? '' : 'animate-spin')} />}
                    <span className="text-xs">{book.status === 'error' ? book.error_message ?? 'Ошибка обработки' : stalled ? 'Обработка прервана' : stage ?? 'Ожидание'}</span>
                    {book.status !== 'error' && !stalled && <div className="h-1 w-3/4 rounded-full bg-white/30"><div className="h-full rounded-full bg-gold transition-all" style={{ width: progress + '%' }} /></div>}
                  </div>
                )}
              </div>
            );
            return (
              <div key={book.id} className="group">
                {ready ? <Link to={'/read/' + book.id} className="block">{card}</Link> : card}
                <div className="shelf -mx-2" />
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-display text-lg font-semibold leading-tight" dir="auto">{book.title}</p>
                    <p className="truncate text-sm text-ink-soft" dir="auto">{book.author || 'Автор не указан'}</p>
                  </div>
                  <button onClick={() => { setRenaming(book); setNewTitle(book.title); }} title="Переименовать" className="grid min-h-[40px] min-w-[40px] shrink-0 place-items-center rounded-full text-ink-soft opacity-60 hover:bg-paper-2 hover:text-ink group-hover:opacity-100"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => void remove(book)} disabled={deleting === book.id} title="Удалить" className="grid min-h-[40px] min-w-[40px] shrink-0 place-items-center rounded-full text-ink-soft opacity-60 hover:bg-copper/10 hover:text-copper group-hover:opacity-100">
                    {deleting === book.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded-full bg-paper-2 px-2 py-0.5">{SOURCE_LANGUAGES[book.source_language].flag} {book.source_language.toUpperCase()}</span>
                  <span className={'rounded-full px-2 py-0.5 ' + STATUS_STYLE[book.status]}>{STATUS_LABELS[book.status]}</span>
                </div>
                {ready && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-paper-2"><div className="h-full rounded-full bg-accent" style={{ width: book.progress_percent + '%' }} /></div>
                    <span className="text-xs text-ink-soft">{Math.round(book.progress_percent)}%</span>
                  </div>
                )}
                {(book.status === 'error' || stalled) && (
                  <button onClick={() => void start(book).then(load)} className="mt-2 flex min-h-[44px] items-center gap-1 text-sm font-semibold text-accent hover:underline">
                    <RotateCw className="h-3.5 w-3.5" />Повторить обработку
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {renaming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setRenaming(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-2xl font-semibold">Переименовать книгу</h3>
            <input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void rename()}
              className="mt-4 w-full rounded-xl border border-line px-4 py-3 outline-none focus:border-accent"
              placeholder="Новое название"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button onClick={() => setRenaming(null)} className="rounded-full px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-paper-2">Отмена</button>
              <button onClick={() => void rename()} disabled={!newTitle.trim()} className="rounded-full bg-forest px-5 py-2 text-sm font-semibold text-paper disabled:opacity-40">Сохранить</button>
            </div>
          </div>
        </div>
      )}

      {showUpload && <UploadBookModal onClose={() => setShowUpload(false)} onCreated={() => void load()} />}
    </div>
  );
}
