import type { Book } from '../lib/types';
import { SOURCE_LANGUAGES, type SourceLanguage } from '../lib/languages';

/* Bespoke cloth-bound covers: four curated colorways and an ornamental emblem per language. */
const COLORWAYS = [
  { bg: '#5b1a22', bg2: '#3d1016', fg: '#e3c07a', name: 'burgundy-gold' },
  { bg: '#24402f', bg2: '#16291e', fg: '#d2b277', name: 'forest-brass' },
  { bg: '#1e2442', bg2: '#12162b', fg: '#d9be86', name: 'midnight-indigo' },
  { bg: '#9a4a2a', bg2: '#6e311a', fg: '#f1d9a6', name: 'terracotta-ochre' },
  { bg: '#3c3a2e', bg2: '#25241c', fg: '#d8c391', name: 'olive-bronze' },
  { bg: '#43294a', bg2: '#2b1830', fg: '#e0c48c', name: 'aubergine-gilt' },
];
const LANG_COLORWAY: Record<SourceLanguage, number> = { en: 2, de: 1, fr: 0, he: 3 };

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function LangEmblem({ lang, color }: { lang: SourceLanguage; color: string }) {
  const common = { fill: 'none', stroke: color, strokeWidth: 0.9 } as const;
  switch (lang) {
    case 'en': // Tudor rose / compass rose
      return (
        <g {...common}>
          <circle cx="0" cy="0" r="15" />
          {Array.from({ length: 8 }, (_, i) => <path key={i} d="M0 -15 L3 -4 L0 0 L-3 -4 Z" transform={'rotate(' + i * 45 + ')'} />)}
          <circle cx="0" cy="0" r="3.2" fill={color} />
        </g>
      );
    case 'de': // gothic rosette window
      return (
        <g {...common}>
          <circle cx="0" cy="0" r="15" />
          {Array.from({ length: 6 }, (_, i) => <circle key={i} cx="0" cy="-7.5" r="7.5" transform={'rotate(' + i * 60 + ')'} />)}
          <circle cx="0" cy="0" r="2.6" fill={color} />
        </g>
      );
    case 'fr': // fleur-de-lis
      return (
        <g {...common} strokeWidth={1}>
          <path d="M0 -15 C5 -9 5 -3 0 2 C-5 -3 -5 -9 0 -15 Z" />
          <path d="M-1.5 2 C-6 -6 -15 -5 -13 2 C-12 6 -6 5 -3 3" />
          <path d="M1.5 2 C6 -6 15 -5 13 2 C12 6 6 5 3 3" />
          <path d="M-7 4 H7 M0 4 V13 M-4 13 H4" />
        </g>
      );
    case 'he': // star of David inside a seal of pomegranate seeds
      return (
        <g {...common}>
          <circle cx="0" cy="0" r="15" strokeDasharray="1.2 2" />
          <path d="M0 -11 L9.5 5.5 H-9.5 Z" />
          <path d="M0 11 L9.5 -5.5 H-9.5 Z" />
          <circle cx="0" cy="0" r="2" fill={color} />
        </g>
      );
  }
}

export default function BookCover({ book, className = '' }: { book: Pick<Book, 'title' | 'author' | 'cover_url' | 'source_language'>; className?: string }) {
  if (book.cover_url) return <img src={book.cover_url} alt={book.title} loading="lazy" className={'h-full w-full object-cover ' + className} />;
  const lang = book.source_language;
  const cw = COLORWAYS[(LANG_COLORWAY[lang] + (hash(book.title) % 3) * 2) % COLORWAYS.length];
  const rtl = SOURCE_LANGUAGES[lang]?.rtl;
  return (
    <div
      className={'relative flex h-full w-full flex-col items-center justify-between overflow-hidden px-[9%] pb-[10%] pt-[11%] text-center ' + className}
      style={{ background: 'radial-gradient(120% 80% at 30% 20%, ' + cw.bg + ', ' + cw.bg2 + ')', color: cw.fg }}
      dir={rtl ? 'rtl' : 'ltr'}
    >
      {/* cloth weave */}
      <div className="pointer-events-none absolute inset-0 opacity-[.18] mix-blend-overlay" style={{ backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,.35) 0 1px, transparent 1px 3px), repeating-linear-gradient(-45deg, rgba(0,0,0,.35) 0 1px, transparent 1px 3px)' }} />
      {/* gilt double frame */}
      <div className="pointer-events-none absolute inset-[6%] rounded-[2px] border" style={{ borderColor: cw.fg, opacity: 0.55 }} />
      <div className="pointer-events-none absolute inset-[8%] rounded-[1px] border" style={{ borderColor: cw.fg, opacity: 0.3 }} />
      <span className="relative text-[clamp(7px,1.6vw,9px)] font-semibold uppercase tracking-[0.3em] opacity-80" style={{ fontFamily: 'var(--font-sans)' }}>{SOURCE_LANGUAGES[lang]?.native}</span>
      <svg viewBox="-18 -18 36 36" className="relative w-[34%] opacity-90 drop-shadow-[0_1px_0_rgba(0,0,0,.4)]" aria-hidden="true"><LangEmblem lang={lang} color={cw.fg} /></svg>
      <div className="relative w-full">
        <p
          className={'line-clamp-4 text-[clamp(13px,3.6vw,19px)] font-semibold leading-[1.08] ' + (rtl ? '' : 'italic')}
          style={{ fontFamily: rtl ? 'var(--font-hebrew)' : 'var(--font-display)', textShadow: '0 1px 0 rgba(0,0,0,.45), 0 -1px 0 rgba(255,255,255,.08)' }}
        >
          {book.title}
        </p>
        <div className="mx-auto my-[6%] h-px w-1/3" style={{ background: cw.fg, opacity: 0.6 }} />
        {book.author && <p className="line-clamp-2 text-[clamp(8px,2vw,11px)] uppercase tracking-[0.18em] opacity-85" style={{ fontFamily: 'var(--font-sans)' }}>{book.author}</p>}
      </div>
    </div>
  );
}
