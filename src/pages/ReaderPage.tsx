import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, List, Loader2, Maximize2, MessageCircle, Minimize2, Settings2, Square, Volume2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ensureTranslations, fetchDictionary, translateSentence } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { SOURCE_LANGUAGES } from '../lib/languages';
import type { Book, Chapter, DictionaryWord, ReaderSettings, Sentence } from '../lib/types';
import type { Token } from '../lib/text/tokenize';
import WordPopup, { type TooltipState } from '../components/reader/WordPopup';
import { speakText, stopSpeaking, ttsPrefsFrom, useSpeakingKey } from '../lib/speech';
import { toAnchorRect } from '../lib/popupPlacement';
import WordCard from '../components/reader/WordCard';
import ReaderSettingsForm from '../components/ReaderSettingsForm';
import Spinner from '../components/Spinner';

interface SentenceTranslation {
  open: boolean;
  loading: boolean;
  text?: string;
  error?: string;
}

interface CardState {
  token: Token;
  sentenceId: string;
  sentenceText: string;
}

const HOVER_DELAY = 300; // first popup opens after 300ms of hovering
const SWITCH_DELAY = 120; // moving between words while a popup is open
const CLOSE_GRACE = 250; // popup stays alive this long after the cursor leaves
const NARROW = 640;
const initialPointer = () => (typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches ? 'touch' : 'mouse');

async function loadSentences(bookId: string, chapterIndex: number): Promise<Sentence[]> {
  const out: Sentence[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('sentences')
      .select('id, chapter_index, sentence_index, paragraph_index, global_index, text, tokens')
      .eq('book_id', bookId)
      .eq('chapter_index', chapterIndex)
      .order('sentence_index')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Sentence[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export default function ReaderPage() {
  const { bookId } = useParams();
  const { user, targetLanguage, readerSettings, updateProfile } = useAuth();
  const [book, setBook] = useState<Book | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [chapterIndex, setChapterIndex] = useState<number | null>(null);
  const [sentences, setSentences] = useState<Sentence[] | null>(null);
  const [dict, setDict] = useState<Map<string, DictionaryWord>>(new Map());
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<ReaderSettings>(readerSettings);
  const [panel, setPanel] = useState<'chapters' | 'settings' | null>(null);
  const [card, setCard] = useState<CardState | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [translations, setTranslations] = useState<Record<string, SentenceTranslation>>({});
  const [focus, setFocus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  const [progress, setProgress] = useState(0);
  const [phrase, setPhrase] = useState<{ text: string; sentenceId: string; sentenceText: string; translation?: string; loading?: boolean } | null>(null);
  const selectionRef = useRef<{ sentenceId: string; start: number; end: number; tokens: Token[] } | null>(null);

  const openTimerRef = useRef<number | undefined>(undefined);
  const closeTimerRef = useRef<number | undefined>(undefined);
  const pointerTypeRef = useRef<string>(initialPointer());
  const pagedRef = useRef<HTMLDivElement>(null);
  const restoreTarget = useRef<{ sentence?: number; sentenceId?: string; toEnd?: boolean; scroll?: number } | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const settingsLoaded = useRef(false);
  const speakingKey = useSpeakingKey();
  const [ttsError, setTtsError] = useState<string | null>(null);
  const ttsErrorTimer = useRef<number | undefined>(undefined);

  // stop reading aloud when the chapter changes or the reader is left
  useEffect(() => {
    stopSpeaking();
  }, [chapterIndex]);
  useEffect(
    () => () => {
      stopSpeaking();
      window.clearTimeout(ttsErrorTimer.current);
    },
    [],
  );

  const rtl = book ? SOURCE_LANGUAGES[book.source_language].rtl : false;
  const paged = settings.viewMode === 'paged';

  // ── load book + chapters + saved words
  useEffect(() => {
    if (!bookId) return;
    (async () => {
      const { data: b, error: be } = await supabase.from('books').select('*').eq('id', bookId).maybeSingle();
      if (be || !b) {
        setError('Книга не найдена');
        return;
      }
      const bk = b as Book;
      setBook(bk);
      const { data: ch } = await supabase.from('chapters').select('*').eq('book_id', bookId).order('chapter_index');
      setChapters((ch ?? []) as Chapter[]);
      restoreTarget.current = { sentence: bk.current_sentence, scroll: bk.scroll_position };
      setChapterIndex(Math.min(bk.current_chapter, Math.max(0, (ch?.length ?? 1) - 1)));
      const { data: vocab } = await supabase.from('user_vocabulary').select('word_normalized').eq('source_language', bk.source_language).eq('target_language', targetLanguage);
      setSaved(new Set((vocab ?? []).map((v) => v.word_normalized as string)));
    })();
  }, [bookId, targetLanguage]);

  useEffect(() => {
    if (!settingsLoaded.current && readerSettings) {
      setSettings(readerSettings);
      settingsLoaded.current = true;
    }
  }, [readerSettings]);

  // ── persist reader settings to profile (debounced)
  const changeSettings = (s: ReaderSettings) => {
    setSettings(s);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void updateProfile({ reader_settings: s }).catch(() => undefined), 800);
  };

  // ── load chapter sentences + dictionary
  useEffect(() => {
    if (!book || chapterIndex === null) return;
    let cancelled = false;
    setSentences(null);
    setTooltip(null);
    (async () => {
      try {
        const list = await loadSentences(book.id, chapterIndex);
        if (cancelled) return;
        setSentences(list);
        const unique = new Map<string, { normalized: string; lemma: string; original: string; noNiqqud: string | null }>();
        for (const s of list) for (const t of s.tokens) if (t.k === 'w' && t.n && !unique.has(t.n)) unique.set(t.n, { normalized: t.n, lemma: t.l ?? t.n, original: t.t, noNiqqud: book.source_language === 'he' ? t.n : null });
        const words = [...unique.keys()];
        const rows = await fetchDictionary(book.source_language, targetLanguage, words);
        if (cancelled) return;
        const map = new Map(rows.map((r) => [r.word_normalized, r]));
        setDict((d) => new Map([...d, ...map]));
        const missing = [...unique.values()].filter((w) => !map.get(w.normalized)?.translations?.length);
        if (missing.length) {
          const filled = await ensureTranslations(book.source_language, targetLanguage, missing);
          if (!cancelled) setDict((d) => new Map([...d, ...filled]));
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [book, chapterIndex, targetLanguage]);

  const chapter = chapterIndex !== null ? chapters[chapterIndex] : undefined;

  const paragraphs = useMemo(() => {
    const groups: Sentence[][] = [];
    let last = -1;
    for (const s of sentences ?? []) {
      if (s.paragraph_index !== last) {
        groups.push([]);
        last = s.paragraph_index;
      }
      groups[groups.length - 1].push(s);
    }
    return groups;
  }, [sentences]);

  // ── reading position
  const currentSentenceIndex = useCallback((): number => {
    const els = document.querySelectorAll<HTMLElement>('[data-sentence-index]');
    const container = pagedRef.current;
    if (paged && container) {
      const cRect = container.getBoundingClientRect();
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.right > cRect.left + 4 && r.left < cRect.right - 4 && r.bottom > cRect.top) return Number(el.dataset.sentenceIndex);
      }
      return 0;
    }
    for (const el of els) if (el.getBoundingClientRect().bottom > 80) return Number(el.dataset.sentenceIndex);
    return 0;
  }, [paged]);

  const savePosition = useCallback(() => {
    if (!book || chapterIndex === null || !chapter) return;
    const si = currentSentenceIndex();
    const total = Math.max(1, book.sentence_count);
    const pct = Math.min(100, ((chapter.sentence_start + si + 1) / total) * 100);
    setProgress(pct);
    const scroll = paged ? page : window.scrollY;
    void supabase.from('books').update({ current_chapter: chapterIndex, current_sentence: si, scroll_position: scroll, progress_percent: pct, last_read_at: new Date().toISOString() }).eq('id', book.id);
  }, [book, chapterIndex, chapter, currentSentenceIndex, paged, page]);

  const posTimer = useRef<number | undefined>(undefined);
  const schedulePositionSave = useCallback(() => {
    window.clearTimeout(posTimer.current);
    posTimer.current = window.setTimeout(savePosition, 1200);
  }, [savePosition]);

  
  // Save position when the user leaves the page or switches tabs
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') savePosition(); };
    window.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', savePosition);
    return () => {
      window.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', savePosition);
      savePosition(); // final save on unmount
    };
  }, [savePosition]);

  useEffect(() => {
    if (paged) return;
    const onScroll = () => {
      setTooltip((t) => (t?.mode === 'popover' ? null : t));
      schedulePositionSave();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [paged, schedulePositionSave]);

  useEffect(() => {
    if (paged) schedulePositionSave();
  }, [page, paged, schedulePositionSave]);

  useEffect(() => () => window.clearTimeout(posTimer.current), []);

  // ── paged layout measurement
  const measure = useCallback(() => {
    const el = pagedRef.current;
    if (!el) return;
    const w = el.clientWidth;
    const count = Math.max(1, Math.round(el.scrollWidth / w));
    setPageCount(count);
    return { w, count };
  }, []);

  const goToPage = useCallback((p: number) => {
    const el = pagedRef.current;
    if (!el) return;
    const m = measure();
    if (!m) return;
    const target = Math.max(0, Math.min(p, m.count - 1));
    el.scrollLeft = target * m.w;
    setPage(target);
  }, [measure]);

  // ── restore position after a chapter renders
  useLayoutEffect(() => {
    if (!sentences) return;
    const target = restoreTarget.current;
    restoreTarget.current = null;
    requestAnimationFrame(() => {
      let el: HTMLElement | null = null;
      if (target?.sentenceId) el = document.querySelector('[data-sentence-id="' + target.sentenceId + '"]');
      else if (typeof target?.sentence === 'number') el = document.querySelector('[data-sentence-index="' + target.sentence + '"]');
      if (paged) {
        const m = measure();
        const c = pagedRef.current;
        if (!m || !c) return;
        if (target?.toEnd) return goToPage(m.count - 1);
        if (el) {
          const offset = el.getBoundingClientRect().left - c.getBoundingClientRect().left + c.scrollLeft;
          goToPage(Math.floor(offset / m.w));
        } else goToPage(0);
      } else if (el) {
        el.scrollIntoView({ block: target?.sentenceId ? 'center' : 'start' });
        window.scrollBy(0, target?.sentenceId ? 0 : -90);
        // extra fallback: if we have a saved scroll and the element is near the top, prefer the saved scroll
        if (typeof target?.scroll === 'number' && target.scroll > 100) {
          if (typeof target.scroll === "number") requestAnimationFrame(() => { if (typeof target.scroll === "number") window.scrollTo(0, target.scroll); });
        }
        if (target?.sentenceId) {
          el.classList.add('bg-[var(--r-hl)]');
          setTimeout(() => el?.classList.remove('bg-[var(--r-hl)]'), 1800);
        }
      } else window.scrollTo(0, 0);
      // Do not save immediately — wait until the user actually moves
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentences, paged]);

  useEffect(() => {
    if (!paged) return;
    const onResize = () => goToPage(page);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [paged, page, goToPage]);

  useEffect(() => {
    if (paged) requestAnimationFrame(() => goToPage(page));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.fontSize, settings.lineHeight, settings.fontFamily, translations]);

  const openChapter = (i: number, opts?: { sentenceId?: string; toEnd?: boolean }) => {
    if (i < 0 || i >= chapters.length) return;
    setPanel(null);
    if (i === chapterIndex) {
      if (opts?.sentenceId) {
        restoreTarget.current = { sentenceId: opts.sentenceId };
        setSentences((s) => (s ? [...s] : s));
      }
      return;
    }
    restoreTarget.current = opts ?? {};
    setPage(0);
    setChapterIndex(i);
  };

  const nextPage = () => (page < pageCount - 1 ? goToPage(page + 1) : chapterIndex !== null && openChapter(chapterIndex + 1));
  const prevPage = () => (page > 0 ? goToPage(page - 1) : chapterIndex !== null && openChapter(chapterIndex - 1, { toEnd: true }));

  // ── keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'Escape') {
        if (card) setCard(null);
        else if (panel) setPanel(null);
        else if (focus) setFocus(false);
        setTooltip(null);
      } else if (paged && (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ')) {
        e.preventDefault();
        if (rtl && e.key === 'ArrowRight') prevPage();
        else nextPage();
      } else if (paged && (e.key === 'ArrowLeft' || e.key === 'PageUp')) {
        e.preventDefault();
        if (rtl && e.key === 'ArrowLeft') nextPage();
        else prevPage();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ── multi-word selection (works with drag on touch and mouse)
  const startSelection = (_token: Token, s: Sentence, idx: number, e: React.PointerEvent) => {
    selectionRef.current = { sentenceId: s.id, start: idx, end: idx, tokens: s.tokens };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const sel = selectionRef.current;
    if (!sel) return;
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const wordEl = el?.closest?.('[data-word-idx]') as HTMLElement | null;
    if (!wordEl) return;
    const sentenceEl = wordEl.closest('[data-sentence-id]') as HTMLElement | null;
    if (!sentenceEl || sentenceEl.dataset.sentenceId !== sel.sentenceId) return;
    const idx = Number(wordEl.dataset.wordIdx);
    if (!Number.isNaN(idx)) sel.end = idx;
  };
  const finishSelection = async () => {
    const sel = selectionRef.current;
    selectionRef.current = null;
    if (!sel || !book) return;
    const from = Math.min(sel.start, sel.end);
    const to = Math.max(sel.start, sel.end);
    const words = sel.tokens.slice(from, to + 1).filter((t) => t.k === "w");
    if (words.length < 2) return;
    const text = sel.tokens.slice(from, to + 1).map((t) => t.t).join("");
    setPhrase({ text, sentenceId: sel.sentenceId, sentenceText: "", loading: true });
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sessionData.session?.access_token) headers.Authorization = "Bearer " + sessionData.session.access_token;
      const res = await fetch("/api/translate-phrase", {
        method: "POST",
        headers,
        body: JSON.stringify({ text, source: book.source_language, target: targetLanguage }),
      });
      const data = await res.json();
      setPhrase((p) => p ? { ...p, translation: data.translation, loading: false } : null);
    } catch {
      setPhrase((p) => p ? { ...p, translation: "Ошибка перевода", loading: false } : null);
    }
  };

  // ── word interactions
  const sheetMode = () => pointerTypeRef.current === 'touch' || window.innerWidth < NARROW;
  const cancelClose = () => window.clearTimeout(closeTimerRef.current);
  const cancelOpen = () => window.clearTimeout(openTimerRef.current);
  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => setTooltip((t) => (t?.mode === 'popover' ? null : t)), CLOSE_GRACE);
  };
  const openPopup = (token: Token, s: Sentence, el: HTMLElement, mode: 'popover' | 'sheet') => {
    cancelClose();
    setTooltip({ token, sentenceId: s.id, sentenceText: s.text, rect: toAnchorRect(el.getBoundingClientRect()), mode });
  };
  const onWordPointerDown = (e: React.PointerEvent) => {
    pointerTypeRef.current = e.pointerType || 'mouse';
  };
  const onWordEnter = (token: Token, s: Sentence, e: React.MouseEvent<HTMLElement>) => {
    if (sheetMode()) return;
    const el = e.currentTarget;
    cancelClose();
    cancelOpen();
    if (tooltip?.mode === 'popover' && tooltip.token === token) return; // same word: just keep it
    openTimerRef.current = window.setTimeout(() => openPopup(token, s, el, 'popover'), tooltip ? SWITCH_DELAY : HOVER_DELAY);
  };
  const onWordLeave = () => {
    cancelOpen();
    if (tooltip?.mode === 'popover') scheduleClose();
  };
  const onWordClick = (token: Token, s: Sentence, e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    cancelOpen();
    cancelClose();
    if (sheetMode()) {
      openPopup(token, s, e.currentTarget, 'sheet'); // touch / narrow screen: bottom sheet immediately
      return;
    }
    setTooltip(null);
    setCard({ token, sentenceId: s.id, sentenceText: s.text });
  };
  useEffect(() => () => {
    window.clearTimeout(openTimerRef.current);
    window.clearTimeout(closeTimerRef.current);
  }, []);

  const toggleSave = async (target: { token: Token; sentenceText: string }) => {
    if (!book || !user || !target.token.n) return;
    const n = target.token.n;
    if (saved.has(n)) {
      await supabase.from('user_vocabulary').delete().eq('word_normalized', n).eq('source_language', book.source_language).eq('target_language', targetLanguage);
      setSaved((s) => {
        const next = new Set(s);
        next.delete(n);
        return next;
      });
      return;
    }
    const entry = dict.get(n);
    const { error } = await supabase.from('user_vocabulary').upsert(
      {
        user_id: user.id,
        dictionary_word_id: entry?.id ?? null,
        word: target.token.t,
        word_normalized: n,
        lemma: target.token.l ?? n,
        word_no_niqqud: book.source_language === 'he' ? n : null,
        source_language: book.source_language,
        target_language: targetLanguage,
        translations: entry?.translations ?? [],
        transcription: entry?.transcription ?? null,
        part_of_speech: entry?.part_of_speech ?? null,
        book_id: book.id,
        book_title: book.title,
        context_sentence: target.sentenceText,
      },
      { onConflict: 'user_id,source_language,target_language,word_normalized' },
    );
    if (error) {
      alert('Не удалось сохранить слово: ' + error.message);
      return;
    }
    setSaved((s) => new Set(s).add(n));
  };

  // ── text-to-speech
  const reportTtsError = (msg: string) => {
    setTtsError(msg);
    window.clearTimeout(ttsErrorTimer.current);
    ttsErrorTimer.current = window.setTimeout(() => setTtsError(null), 5000);
  };
  const toggleSpeak = (s: Sentence) => {
    if (!book) return;
    if (speakingKey === s.id) {
      stopSpeaking();
      return;
    }
    setTtsError(null);
    void speakText(s.text, book.source_language, ttsPrefsFrom(settings), { key: s.id }).then((r) => {
      if (!r.ok) reportTtsError(r.error ?? 'Не удалось воспроизвести');
    });
  };

  // ── sentence translation (lazy, cached in DB)
  const toggleTranslation = async (s: Sentence) => {
    const cur = translations[s.id];
    if (cur?.text || cur?.loading) {
      setTranslations((t) => ({ ...t, [s.id]: { ...cur, open: !cur.open } }));
      return;
    }
    setTranslations((t) => ({ ...t, [s.id]: { open: true, loading: true } }));
    try {
      const { data } = await supabase.from('sentence_translations').select('translation').eq('sentence_id', s.id).eq('target_language', targetLanguage).maybeSingle();
      const text = data?.translation ?? (await translateSentence(s.id, targetLanguage));
      setTranslations((t) => ({ ...t, [s.id]: { open: true, loading: false, text } }));
    } catch (e) {
      setTranslations((t) => ({ ...t, [s.id]: { open: true, loading: false, error: e instanceof Error ? e.message : 'Ошибка перевода' } }));
    }
  };

  if (error) return <div className="p-10 text-center"><p className="font-serif text-2xl">{error}</p><Link to="/" className="mt-4 inline-block text-accent underline">В библиотеку</Link></div>;
  if (!book) return <Spinner full label="Открываем книгу" />;
  if (book.status !== 'ready') return <div className="p-10 text-center"><p className="font-serif text-2xl">Книга ещё обрабатывается</p><Link to="/" className="mt-4 inline-block text-accent underline">В библиотеку</Link></div>;

  const fontFamily = rtl ? 'var(--font-hebrew)' : settings.fontFamily === 'serif' ? 'var(--font-serif)' : 'var(--font-sans)';
  const textStyle: React.CSSProperties = { fontSize: 'min(' + settings.fontSize + 'px, 7.5vw)', lineHeight: settings.lineHeight, fontFamily };

  const renderSentence = (s: Sentence) => {
    const tr = translations[s.id];
    return (
      <Fragment key={s.id}>
        <span className={'sentence rounded transition-colors' + (speakingKey === s.id ? ' speaking' : '')} data-sentence-index={s.sentence_index} data-sentence-id={s.id}>
          {s.tokens.map((t, i) =>
            t.k === 'w' ? (
              <span key={i} data-word-idx={i} className={'word' + (t.n && saved.has(t.n) ? ' saved' : '') + (card?.token === t ? ' active' : '')} onPointerDown={(e) => { onWordPointerDown(e); startSelection(t, s, i, e); }} onPointerMove={onPointerMove} onPointerUp={finishSelection} onPointerCancel={finishSelection} onMouseEnter={(e) => onWordEnter(t, s, e)} onMouseLeave={onWordLeave} onClick={(e) => onWordClick(t, s, e)}>
                {t.t}
              </span>
            ) : (
              <Fragment key={i}>{t.t}</Fragment>
            ),
          )}
          <button onClick={() => toggleSpeak(s)} title={speakingKey === s.id ? 'Остановить' : 'Озвучить предложение'} aria-label={speakingKey === s.id ? 'Остановить озвучку' : 'Озвучить предложение'} className={'sentence-btn mx-0.5 -my-1.5 inline-flex min-h-[36px] min-w-[36px] items-center justify-center align-middle text-[var(--r-muted)] hover:text-accent' + (speakingKey === s.id ? ' open text-accent' : '')} style={{ fontSize: '0.7em' }}>
            {speakingKey === s.id ? <Square className="h-[1em] w-[1em] animate-pulse fill-current" /> : <Volume2 className="h-[1.1em] w-[1.1em]" />}
          </button>
          <button onClick={() => void toggleTranslation(s)} title="Перевести предложение" className={'sentence-btn mx-0.5 -my-1.5 inline-flex min-h-[36px] min-w-[36px] items-center justify-center align-middle text-[var(--r-muted)] hover:text-accent' + (tr?.open ? ' open text-accent' : '')} style={{ fontSize: '0.7em' }}>
            <MessageCircle className="h-[1.1em] w-[1.1em]" />
          </button>
        </span>
        {tr?.open && (
          <span className="fade-up my-1 block rounded-lg border-s-2 border-accent bg-[var(--r-hl)]/60 px-3 py-1.5 font-sans text-[0.8em] leading-snug text-[var(--r-muted)]" dir="auto">
            {tr.loading ? <span className="inline-flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" />Переводим…</span> : tr.error ? <span className="text-copper">{tr.error}</span> : tr.text}
          </span>
        )}{' '}
      </Fragment>
    );
  };

  const content = sentences === null ? <Spinner label="Загружаем главу" /> : (
    <>
      <header className="mb-10 text-center" style={{ breakAfter: 'avoid' }}>
        <p className="font-sans text-[0.55em] font-semibold uppercase tracking-[0.35em] text-[var(--r-muted)]">Глава {(chapterIndex ?? 0) + 1}</p>
        <div className="ornament my-3 text-[0.8em]" aria-hidden="true">✦</div>
        <h2 dir="auto" className="chapter-title text-[1.75em]" style={rtl ? { fontFamily: 'var(--font-hebrew)' } : undefined}>{chapter?.title}</h2>
      </header>
      {paragraphs.map((p, i) => <p key={i} dir={rtl ? 'rtl' : 'ltr'} className="mb-[0.9em] indent-[1.5em]">{p.map(renderSentence)}</p>)}
      {!paged && chapterIndex !== null && (
        <div className="mt-12 flex items-center justify-between gap-3 border-t border-[var(--r-line)] pt-6 font-sans text-sm">
          <button disabled={chapterIndex === 0} onClick={() => openChapter(chapterIndex - 1)} className="flex min-h-[44px] items-center gap-1 rounded-full px-4 py-2 hover:bg-[var(--r-hl)] disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Предыдущая</button>
          <span className="text-[var(--r-muted)]">{chapterIndex + 1} / {chapters.length}</span>
          <button disabled={chapterIndex >= chapters.length - 1} onClick={() => openChapter(chapterIndex + 1)} className="flex min-h-[44px] items-center gap-1 rounded-full px-4 py-2 hover:bg-[var(--r-hl)] disabled:opacity-30">Следующая<ChevronRight className="h-4 w-4" /></button>
        </div>
      )}
    </>
  );

  return (
    <div className="reader-surface min-h-screen" data-theme={settings.theme} onClick={() => setTooltip(null)}>
      {!focus && (
        <header className="frosted sticky top-0 z-30 border-b border-[var(--r-line)]">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-0.5 px-1 sm:gap-2 sm:px-3">
            <Link to="/" className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full hover:bg-[var(--r-hl)]" title="В библиотеку"><ArrowLeft className="h-5 w-5" /></Link>
            <button onClick={() => setPanel(panel === 'chapters' ? null : 'chapters')} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full hover:bg-[var(--r-hl)]" title="Оглавление"><List className="h-5 w-5" /></button>
            <div className="min-w-0 flex-1 text-center">
              <p className="truncate font-display text-[1.05rem] font-semibold italic leading-tight" dir="auto">{book.title}</p>
              <p className="truncate text-xs text-[var(--r-muted)]" dir="auto">{chapter?.title}</p>
            </div>
            <button onClick={() => setPanel(panel === 'settings' ? null : 'settings')} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full hover:bg-[var(--r-hl)]" title="Настройки"><Settings2 className="h-5 w-5" /></button>
            <button onClick={() => { setFocus(true); setPanel(null); }} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full hover:bg-[var(--r-hl)]" title="Режим фокуса"><Maximize2 className="h-5 w-5" /></button>
          </div>
          <div className="h-0.5 bg-[var(--r-line)]"><div className="h-full bg-accent transition-all" style={{ width: progress + '%' }} /></div>
        </header>
      )}
      {focus && (
        <button onClick={() => setFocus(false)} title="Выйти из режима фокуса (Esc)" className="fixed right-3 top-3 z-30 grid min-h-[44px] min-w-[44px] place-items-center rounded-full bg-[var(--r-hl)]/80 opacity-50 transition hover:opacity-100"><Minimize2 className="h-4 w-4" /></button>
      )}

      {paged ? (
        <div className="relative mx-auto max-w-3xl px-4 sm:px-12">
          <div
            ref={pagedRef}
            className="paged-container overflow-hidden"
            dir="ltr"
            style={{ height: focus ? 'calc(100dvh - 4rem)' : 'calc(100dvh - 8.5rem)', marginTop: '1.5rem' }}
          >
            <div dir="ltr" lang={book.source_language} style={{ ...textStyle, height: '100%', columnCount: 1, columnGap: 0, columnFill: 'auto' }}>
              {content}
            </div>
          </div>
          <button onClick={rtl ? nextPage : prevPage} className="absolute left-0 top-1/2 hidden -translate-y-1/2 rounded-full p-2 text-[var(--r-muted)] hover:bg-[var(--r-hl)] sm:block" title="Назад"><ChevronLeft className="h-6 w-6" /></button>
          <button onClick={rtl ? prevPage : nextPage} className="absolute right-0 top-1/2 hidden -translate-y-1/2 rounded-full p-2 text-[var(--r-muted)] hover:bg-[var(--r-hl)] sm:block" title="Вперёд"><ChevronRight className="h-6 w-6" /></button>
          <div className="flex items-center justify-between py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] font-sans text-xs text-[var(--r-muted)]">
            <button onClick={prevPage} className="min-h-[44px] min-w-[56px] rounded-full px-3 text-2xl hover:bg-[var(--r-hl)] sm:hidden">‹</button>
            <span className="mx-auto">стр. {page + 1} из {pageCount} · глава {(chapterIndex ?? 0) + 1}/{chapters.length}</span>
            <button onClick={nextPage} className="min-h-[44px] min-w-[56px] rounded-full px-3 text-2xl hover:bg-[var(--r-hl)] sm:hidden">›</button>
          </div>
        </div>
      ) : (
        <article dir={rtl ? 'rtl' : 'ltr'} lang={book.source_language} style={textStyle} className="mx-auto max-w-2xl px-4 pb-32 pt-8 sm:px-8 sm:pt-10">
          {content}
        </article>
      )}

      {tooltip && (
        <WordPopup
          key={tooltip.sentenceId + ':' + tooltip.rect.left + ':' + tooltip.rect.top + ':' + tooltip.mode}
          state={tooltip}
          entry={tooltip.token.n ? dict.get(tooltip.token.n) : undefined}
          rtl={rtl}
          saved={!!tooltip.token.n && saved.has(tooltip.token.n)}
          onSave={() => toggleSave({ token: tooltip.token, sentenceText: tooltip.sentenceText })}
          onSpeak={() => void speakText(tooltip.token.t, book.source_language, ttsPrefsFrom(settings), { key: 'word' })}
          onEnter={cancelClose}
          onLeave={scheduleClose}
          onClose={() => setTooltip(null)}
          onMore={() => {
            setCard({ token: tooltip.token, sentenceId: tooltip.sentenceId, sentenceText: tooltip.sentenceText });
            cancelClose();
            setTooltip(null);
          }}
        />
      )}

      {card && (
        <WordCard
          token={card.token}
          sentenceId={card.sentenceId}
          sentenceText={card.sentenceText}
          entry={card.token.n ? dict.get(card.token.n) : undefined}
          book={book}
          tts={ttsPrefsFrom(settings)}
          saved={!!card.token.n && saved.has(card.token.n)}
          onToggleSave={() => toggleSave({ token: card.token, sentenceText: card.sentenceText })}
          onClose={() => setCard(null)}
          onJump={(ci, sid) => {
            setCard(null);
            openChapter(ci, { sentenceId: sid });
          }}
        />
      )}

      {phrase && (
        <div className="fixed inset-0 z-[65] bg-black/20" onClick={() => setPhrase(null)}>
          <div onClick={(e) => e.stopPropagation()} className="fade-up index-card no-rule absolute inset-x-4 bottom-6 max-w-md mx-auto p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="font-display text-2xl font-semibold leading-tight" dir={rtl ? "rtl" : "ltr"}>{phrase.text}</p>
              <button onClick={() => setPhrase(null)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-paper-2"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 text-lg text-forest">
              {phrase.loading ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Переводим фразу…</span> : phrase.translation}
            </div>
          </div>
        </div>
      )}

      {ttsError && (
        <div role="alert" className="fade-up fixed inset-x-4 bottom-20 z-[70] mx-auto max-w-md rounded-2xl bg-[#7a2e1a] px-4 py-3 text-sm text-white shadow-2xl">{ttsError}</div>
      )}

      {panel && (
        <div className="fixed inset-0 z-40 bg-black/30" onClick={() => setPanel(null)}>
          <aside onClick={(e) => e.stopPropagation()} className={'reader-surface fade-up absolute bottom-0 top-0 w-[86%] max-w-sm overflow-y-auto border-[var(--r-line)] p-5 shadow-2xl ' + (panel === 'chapters' ? 'left-0 border-r' : 'right-0 border-l')} data-theme={settings.theme}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">{panel === 'chapters' ? 'Оглавление' : 'Настройки чтения'}</h3>
              <button onClick={() => setPanel(null)} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full hover:bg-[var(--r-hl)]"><X className="h-5 w-5" /></button>
            </div>
            {panel === 'chapters' ? (
              <ol className="space-y-1">
                {chapters.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => openChapter(c.chapter_index)} className={'flex min-h-[44px] w-full items-baseline gap-3 rounded-lg px-3 py-3 text-left text-sm hover:bg-[var(--r-hl)] ' + (c.chapter_index === chapterIndex ? 'bg-[var(--r-hl)] font-semibold' : '')}>
                      <span className="w-6 shrink-0 text-xs text-[var(--r-muted)]">{c.chapter_index + 1}</span>
                      <span className="flex-1" dir="auto">{c.title}</span>
                      <span className="text-xs text-[var(--r-muted)]">{c.word_count}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <ReaderSettingsForm value={settings} onChange={changeSettings} ttsLang={book.source_language} />
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

