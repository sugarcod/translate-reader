import type { Book } from '../lib/types';
import { SOURCE_LANGUAGES } from '../lib/languages';

const PALETTES = [
  ['#7c2d12', '#fed7aa'], ['#1e3a5f', '#bfdbfe'], ['#14532d', '#bbf7d0'], ['#4c1d95', '#ddd6fe'],
  ['#713f12', '#fef08a'], ['#831843', '#fbcfe8'], ['#134e4a', '#99f6e4'], ['#3f3f46', '#e4e4e7'],
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export default function BookCover({ book, className = '' }: { book: Pick<Book, 'title' | 'author' | 'cover_url' | 'source_language'>; className?: string }) {
  if (book.cover_url) return <img src={book.cover_url} alt={book.title} loading="lazy" className={'h-full w-full object-cover ' + className} />;
  const [bg, fg] = PALETTES[hash(book.title) % PALETTES.length];
  const rtl = SOURCE_LANGUAGES[book.source_language]?.rtl;
  return (
    <div className={'relative flex h-full w-full flex-col justify-between overflow-hidden p-4 ' + className} style={{ background: bg, color: fg }} dir={rtl ? 'rtl' : 'ltr'}>
      <div className="absolute inset-y-0 left-2 w-px opacity-30" style={{ background: fg }} />
      <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-10" style={{ background: fg }} />
      <span className="text-[10px] uppercase tracking-[0.2em] opacity-70">{SOURCE_LANGUAGES[book.source_language]?.native}</span>
      <div>
        <p className="line-clamp-4 font-serif text-lg font-semibold leading-snug">{book.title}</p>
        {book.author && <p className="mt-2 line-clamp-2 text-xs opacity-80">{book.author}</p>}
      </div>
    </div>
  );
}
