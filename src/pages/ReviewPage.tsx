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
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink-soft"><input type="checkbox" checked={showContext} onChange={(e) => setShowContext(e.target.checked)} className="accent-orange-800" />Показывать контекст</label>
      </div>
      {!item ? (
        <div className="mt-16 rounded-3xl border border-line bg-white p-6 text-center sm:p-10">
          <p className="text-5xl">🎉</p>
          <p className="mt-4 font-serif text-2xl font-semibold">{queue.length ? 'Сессия завершена!' : 'Пока нечего повторять'}</p>
          {queue.length > 0 && <p className="mt-2 text-ink-soft">Помню: {stats.ok} · Повторить: {stats.again}</p>}
          <Link to="/vocabulary" className="mt-6 inline-block rounded-full bg-accent px-5 py-2.5 font-semibold text-white">К словарю</Link>
        </div>
      ) : (
        <>
          <div className="mt-6 h-1.5 rounded-full bg-paper-2"><div className="h-full rounded-full bg-accent transition-all" style={{ width: (index / queue.length) * 100 + '%' }} /></div>
          <p className="mt-2 text-center text-xs text-ink-soft">{index + 1} из {queue.length}</p>
          <button onClick={() => setRevealed(true)} className="mt-6 flex min-h-[300px] w-full flex-col items-center justify-center rounded-3xl border border-line bg-white p-5 sm:min-h-[320px] sm:p-8 text-center shadow-sm transition hover:shadow-md">
            <span className="text-sm text-ink-soft">{SOURCE_LANGUAGES[item.source_language].flag} {SOURCE_LANGUAGES[item.source_language].name}</span>
            <span className={'mt-4 break-words text-3xl font-semibold sm:text-4xl ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-serif')} dir={rtl ? 'rtl' : 'ltr'}>{item.word}</span>
            {item.transcription && <span className="mt-2 text-ink-soft">[{item.transcription.replace(/^\/|\/$/g, '')}]</span>}
            {showContext && item.context_sentence && <span className="mt-5 font-serif text-sm italic text-ink-soft" dir={rtl ? 'rtl' : 'ltr'}>«{item.context_sentence}»</span>}
            {revealed ? (
              <div className="fade-up mt-6 border-t border-line pt-6">
                <p className="text-2xl font-semibold text-accent">{item.translations[0] ?? '—'}</p>
                {item.translations.length > 1 && <p className="mt-1 text-ink-soft">{item.translations.slice(1, 5).join(', ')}</p>}
              </div>
            ) : <span className="mt-8 text-sm text-ink-soft">Нажмите или пробел, чтобы показать перевод</span>}
          </button>
          <div className="mt-6 flex items-center justify-center gap-3">
            {canSpeak() && <button onClick={() => speak(item.word, item.source_language, ttsPrefsFrom(readerSettings))} className="grid min-h-[56px] min-w-[56px] place-items-center rounded-full border border-line hover:bg-white"><Volume2 className="h-5 w-5" /></button>}
            <button disabled={!revealed} onClick={() => void answer(false)} className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-white px-3 py-4 font-semibold disabled:opacity-40"><RotateCcw className="h-5 w-5" />Повторить</button>
            <button disabled={!revealed} onClick={() => void answer(true)} className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-3 py-4 font-semibold text-white disabled:opacity-40"><Check className="h-5 w-5" />Помню</button>
          </div>
        </>
      )}
    </div>
  );
}
