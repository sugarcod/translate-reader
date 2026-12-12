import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, RotateCcw, Volume2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SOURCE_LANGUAGES } from '../lib/languages';
import type { VocabularyItem } from '../lib/types';
import { nextReview } from '../lib/review';
import { canSpeak, speak, ttsPrefsFrom } from '../lib/speech';
import { useAuth } from '../contexts/AuthContext';
import Spinner from '../components/Spinner';

export default function ReviewPage() {
  const { readerSettings } = useAuth();
  const [params] = useSearchParams();
  const lang = params.get('lang');
  const [queue, setQueue] = useState<VocabularyItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showContext, setShowContext] = useState(true);
  const [stats, setStats] = useState({ ok: 0, again: 0 });

  useEffect(() => {
    let q = supabase.from('user_vocabulary').select('*').order('next_review_at').limit(30);
    if (lang) q = q.eq('source_language', lang);
    q.then(({ data }) => {
      const list = (data ?? []) as VocabularyItem[];
      const now = new Date();
      const due = list.filter((i) => new Date(i.next_review_at) <= now);
      setQueue(due.length ? due : list.slice(0, 20));
    });
  }, [lang]);

  const answer = async (remembered: boolean) => {
    if (!queue) return;
    const item = queue[index];
    const patch = nextReview(item, remembered);
    setStats((s) => (remembered ? { ...s, ok: s.ok + 1 } : { ...s, again: s.again + 1 }));
    if (!remembered) setQueue((q) => (q ? [...q, { ...item, ...patch }] : q));
    setRevealed(false);
    setIndex((i) => i + 1);
    await supabase.from('user_vocabulary').update(patch).eq('id', item.id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setRevealed(true); }
      else if (revealed && (e.key === '1' || e.key === 'ArrowLeft')) void answer(false);
      else if (revealed && (e.key === '2' || e.key === 'ArrowRight')) void answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!queue) return <Spinner full />;
  const item = queue[index];
  const rtl = item?.source_language === 'he';

  return (
    <div className="mx-auto max-w-xl pb-6">
      <div className="flex items-center justify-between">
        <Link to="/vocabulary" className="flex min-h-[44px] items-center gap-2 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="h-4 w-4" />Словарь</Link>
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink-soft"><input type="checkbox" checked={showContext} onChange={(e) => setShowContext(e.target.checked)} className="accent-[var(--color-accent)]" />Показывать контекст</label>
      </div>
      {!item ? (
        <div className="paper-card mt-16 p-6 text-center sm:p-10">
          <p className="text-5xl">🎉</p>
          <p className="mt-4 font-display text-3xl font-semibold">{queue.length ? 'Сессия завершена!' : 'Пока нечего повторять'}</p>
          {queue.length > 0 && <p className="mt-2 text-ink-soft">Помню: {stats.ok} · Повторить: {stats.again}</p>}
          <Link to="/vocabulary" className="mt-6 inline-block rounded-full bg-accent px-5 py-2.5 font-semibold text-white">К словарю</Link>
        </div>
      ) : (
        <>
          <div className="mt-6 h-1.5 rounded-full bg-paper-2"><div className="h-full rounded-full bg-gradient-to-r from-forest to-gold transition-all" style={{ width: (index / queue.length) * 100 + '%' }} /></div>
          <p className="mt-2 text-center text-xs text-ink-soft">{index + 1} из {queue.length}</p>
          <div key={index} className="flip-scene mt-6">
            <button type="button" onClick={() => setRevealed((r) => !r)} aria-label={revealed ? 'Показать слово' : 'Показать перевод'} className={'flip-inner min-h-[320px] w-full text-center sm:min-h-[340px]' + (revealed ? ' flipped' : '')}>
              <div className="flip-face index-card no-rule flex flex-col items-center justify-center p-5 sm:p-8" aria-hidden={revealed}>
                <span className="absolute left-4 top-4 text-[10px] uppercase tracking-[0.3em] text-ink-soft">№ {index + 1}</span>
                <span className="absolute right-4 top-3"><span className="stamp" title={SOURCE_LANGUAGES[item.source_language].name}>{item.source_language}</span></span>
                <span className={'break-words font-semibold text-4xl sm:text-5xl leading-tight ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-display')} dir={rtl ? 'rtl' : 'ltr'}>{item.word}</span>
                {item.transcription && <span className="mt-2 text-ink-soft">[{item.transcription.replace(/^\/|\/$/g, '')}]</span>}
                {showContext && item.context_sentence && <span className="mt-5 max-w-md font-serif text-sm italic text-ink-soft" dir={rtl ? 'rtl' : 'ltr'}>«{item.context_sentence}»</span>}
                <span className="ornament mt-8 w-40 text-xs">✦</span>
                <span className="mt-2 text-sm text-ink-soft">Нажмите или пробел — перевернуть карточку</span>
              </div>
              <div className="flip-face flip-back index-card no-rule flex flex-col items-center justify-center p-5 sm:p-8" aria-hidden={!revealed}>
                <span className="absolute right-4 top-3"><span className="stamp" title={SOURCE_LANGUAGES[item.source_language].name}>{item.source_language}</span></span>
                <span className={'break-words font-semibold text-xl text-ink-soft ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-display')} dir={rtl ? 'rtl' : 'ltr'}>{item.word}</span>
                <span className="gold-rule my-5 w-24" />
                <p className="font-display text-4xl font-semibold leading-tight text-forest sm:text-5xl">{item.translations[0] ?? '—'}</p>
                {item.translations.length > 1 && <p className="mt-3 text-ink-soft">{item.translations.slice(1, 5).join(', ')}</p>}
                {showContext && item.context_sentence && <span className="mt-5 max-w-md font-serif text-sm italic text-ink-soft" dir={rtl ? 'rtl' : 'ltr'}>«{item.context_sentence}»</span>}
              </div>
            </button>
          </div>
          <div className="mt-6 flex items-center justify-center gap-3">
            {canSpeak() && <button onClick={() => speak(item.word, item.source_language, ttsPrefsFrom(readerSettings))} className="grid min-h-[56px] min-w-[56px] place-items-center rounded-full border border-line hover:bg-white"><Volume2 className="h-5 w-5" /></button>}
            <button disabled={!revealed} onClick={() => void answer(false)} className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl border border-copper/40 bg-white px-3 py-4 font-semibold text-[#8a3a20] shadow-[var(--shadow-paper)] disabled:opacity-40"><RotateCcw className="h-5 w-5" />Повторить</button>
            <button disabled={!revealed} onClick={() => void answer(true)} className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-forest px-3 py-4 font-semibold text-paper shadow-[0_12px_24px_-12px_rgba(30,77,59,.9)] disabled:opacity-40"><Check className="h-5 w-5" />Помню</button>
          </div>
        </>
      )}
    </div>
  );
}
