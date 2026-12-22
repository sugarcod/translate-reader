import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Volume2, Type, ListChecks, Eye, Shuffle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { VocabularyItem } from '../lib/types';
import { nextReview, makeCloze, pickDistractors, type ReviewRating } from '../lib/review';
import { canSpeak, speak, ttsPrefsFrom } from '../lib/speech';
import { useAuth } from '../contexts/AuthContext';
import Spinner from '../components/Spinner';

type CardType = 'classic' | 'cloze' | 'choice' | 'typing' | 'listening';

const MODES: { id: CardType | 'mixed'; label: string; icon: React.ReactNode }[] = [
  { id: 'classic', label: 'Классика', icon: <Eye className="h-4 w-4" /> },
  { id: 'cloze', label: 'Пропуск', icon: <Type className="h-4 w-4" /> },
  { id: 'choice', label: 'Выбор', icon: <ListChecks className="h-4 w-4" /> },
  { id: 'typing', label: 'Ввод', icon: <Type className="h-4 w-4" /> },
  { id: 'listening', label: 'Аудио', icon: <Volume2 className="h-4 w-4" /> },
  { id: 'mixed', label: 'Смешанный', icon: <Shuffle className="h-4 w-4" /> },
];

export default function ReviewPage() {
  const { readerSettings } = useAuth();
  const [params] = useSearchParams();
  const lang = params.get('lang');
  const [queue, setQueue] = useState<VocabularyItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [mode, setMode] = useState<CardType | 'mixed'>('mixed');
  const [typed, setTyped] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [stats, setStats] = useState({ again: 0, hard: 0, good: 0, easy: 0 });

  useEffect(() => {
    let q = supabase.from('user_vocabulary').select('*').order('next_review_at').limit(40);
    if (lang) q = q.eq('source_language', lang);
    q.then(({ data }) => {
      const list = (data ?? []) as VocabularyItem[];
      const now = new Date();
      const due = list.filter((i) => new Date(i.next_review_at) <= now);
      setQueue(due.length ? due : list.slice(0, 25));
    });
  }, [lang]);

  const item = queue?.[index];
  const currentType: CardType = useMemo(() => {
    if (!item) return 'classic';
    if (mode !== 'mixed') return mode;
    const types: CardType[] = ['classic', 'cloze', 'choice', 'typing'];
    if (canSpeak()) types.push('listening');
    return types[Math.floor(Math.random() * types.length)];
  }, [item, mode]);

  const clozeText = item?.context_sentence ? makeCloze(item.context_sentence, item.word) : null;
  const options = useMemo(() => {
    if (!item || !queue) return [];
    const correct = item.translations[0] || item.word;
    const distractors = pickDistractors(correct, queue, 3);
    const all = [correct, ...distractors].sort(() => Math.random() - 0.5);
    return all;
  }, [item, queue]);

  const answer = async (rating: ReviewRating) => {
    if (!queue || !item) return;
    const patch = nextReview(item, rating);
    setStats((s) => {
      const key = rating === 1 ? 'again' : rating === 2 ? 'hard' : rating === 3 ? 'good' : 'easy';
      return { ...s, [key]: s[key] + 1 };
    });
    if (rating === 1) setQueue((q) => (q ? [...q, { ...item, ...patch }] : q));
    setRevealed(false);
    setTyped('');
    setSelected(null);
    setIndex((i) => i + 1);
    await supabase.from('user_vocabulary').update(patch).eq('id', item.id);
  };

  const checkTyping = () => {
    if (!item) return;
    const norm = (s: string) => s.trim().toLowerCase();
    const ok = norm(typed) === norm(item.word) || (item.lemma && norm(typed) === norm(item.lemma));
    setRevealed(true);
    if (ok) void answer(3);
    else void answer(1);
  };

  if (!queue) return <Spinner full />;
  const rtl = item?.source_language === 'he';

  return (
    <div className="mx-auto max-w-xl pb-10">
      <div className="flex items-center justify-between">
        <Link to="/vocabulary" className="flex min-h-[44px] items-center gap-2 text-sm text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Словарь
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => { setMode(m.id); setIndex(0); setRevealed(false); setTyped(''); setSelected(null); }}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${mode === m.id ? 'bg-forest text-paper' : 'bg-paper-2 text-ink-soft hover:bg-paper'}`}
          >
            {m.icon} {m.label}
          </button>
        ))}
      </div>

      {!item ? (
        <div className="paper-card mt-16 p-6 text-center sm:p-10">
          <p className="text-5xl">🎉</p>
          <p className="mt-4 font-display text-3xl font-semibold">Сессия завершена!</p>
          <p className="mt-2 text-ink-soft">
            Again: {stats.again} · Hard: {stats.hard} · Good: {stats.good} · Easy: {stats.easy}
          </p>
          <Link to="/vocabulary" className="mt-6 inline-block rounded-full bg-accent px-5 py-2.5 font-semibold text-white">
            К словарю
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-6 h-1.5 rounded-full bg-paper-2">
            <div className="h-full rounded-full bg-gradient-to-r from-forest to-gold transition-all" style={{ width: `${(index / queue.length) * 100}%` }} />
          </div>
          <p className="mt-2 text-center text-xs text-ink-soft">{index + 1} из {queue.length} · {currentType}</p>

          <div className="paper-card mt-6 min-h-[320px] p-6 text-center">
            {!revealed && (
              <div>
                {currentType === 'classic' && (
                  <>
                    <span className={`break-words text-4xl font-semibold sm:text-5xl ${rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-display'}`} dir={rtl ? 'rtl' : 'ltr'}>
                      {item.word}
                    </span>
                    {item.transcription && <p className="mt-2 text-ink-soft">[{item.transcription.replace(/^\/|\/$/g, '')}]</p>}
                    {item.context_sentence && <p className="mt-5 font-serif text-sm italic text-ink-soft" dir={rtl ? 'rtl' : 'ltr'}>«{item.context_sentence}»</p>}
                    <p className="mt-8 text-sm text-ink-soft" onClick={() => setRevealed(true)}>Нажми, чтобы показать перевод</p>
                  </>
                )}
                {currentType === 'cloze' && clozeText && (
                  <p className="font-serif text-xl leading-relaxed" dir={rtl ? 'rtl' : 'ltr'}>{clozeText}</p>
                )}
                {currentType === 'choice' && (
                  <>
                    <p className={`text-3xl font-semibold ${rtl ? 'font-[family-name:var(--font-hebrew)]' : ''}`} dir={rtl ? 'rtl' : 'ltr'}>{item.word}</p>
                    <div className="mt-6 grid gap-2">
                      {options.map((opt) => (
                        <button key={opt} onClick={() => { setSelected(opt); setRevealed(true); void answer(opt === (item.translations[0] || item.word) ? 3 : 1); }} className="rounded-xl border border-line bg-white px-4 py-3 text-left hover:bg-paper-2">
                          {opt}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {currentType === 'typing' && (
                  <>
                    <p className="text-2xl font-semibold text-forest">{item.translations[0] ?? '—'}</p>
                    {item.context_sentence && <p className="mt-4 font-serif text-sm italic text-ink-soft">«{item.context_sentence}»</p>}
                    <input
                      autoFocus
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && checkTyping()}
                      placeholder="Введите слово…"
                      className="mt-6 w-full rounded-xl border border-line px-4 py-3 text-center text-xl outline-none focus:border-accent"
                      dir={rtl ? 'rtl' : 'ltr'}
                    />
                    <button onClick={checkTyping} className="mt-4 rounded-full bg-forest px-6 py-2.5 font-semibold text-paper">Проверить</button>
                  </>
                )}
                {currentType === 'listening' && (
                  <>
                    <button onClick={() => speak(item.word, item.source_language, ttsPrefsFrom(readerSettings))} className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-forest text-paper">
                      <Volume2 className="h-8 w-8" />
                    </button>
                    <p className="mt-4 text-ink-soft">Послушай и введи слово</p>
                    <input
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && checkTyping()}
                      placeholder="Что услышал?"
                      className="mt-4 w-full rounded-xl border border-line px-4 py-3 text-center text-xl outline-none focus:border-accent"
                    />
                    <button onClick={checkTyping} className="mt-4 rounded-full bg-forest px-6 py-2.5 font-semibold text-paper">Проверить</button>
                  </>
                )}
              </div>
            )}

            {revealed && (
              <div>
                <p className={`text-3xl font-semibold ${rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-display'}`} dir={rtl ? 'rtl' : 'ltr'}>{item.word}</p>
                <p className="mt-4 text-4xl font-semibold text-forest">{item.translations[0] ?? '—'}</p>
                {item.translations.length > 1 && <p className="mt-2 text-ink-soft">{item.translations.slice(1, 4).join(', ')}</p>}
                {item.context_sentence && <p className="mt-5 font-serif text-sm italic text-ink-soft" dir={rtl ? 'rtl' : 'ltr'}>«{item.context_sentence}»</p>}
              </div>
            )}
          </div>

          {(currentType === 'classic' || revealed) && currentType !== 'choice' && (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button onClick={() => void answer(1)} className="rounded-2xl border border-copper/40 bg-white px-3 py-3 text-sm font-semibold text-[#8a3a20]">Again</button>
              <button onClick={() => void answer(2)} className="rounded-2xl border border-line bg-white px-3 py-3 text-sm font-semibold">Hard</button>
              <button onClick={() => void answer(3)} className="rounded-2xl bg-forest px-3 py-3 text-sm font-semibold text-paper">Good</button>
              <button onClick={() => void answer(4)} className="rounded-2xl bg-gold px-3 py-3 text-sm font-semibold text-ink">Easy</button>
            </div>
          )}

          {canSpeak() && currentType !== 'listening' && (
            <button onClick={() => speak(item.word, item.source_language, ttsPrefsFrom(readerSettings))} className="mx-auto mt-4 flex items-center gap-2 text-sm text-ink-soft">
              <Volume2 className="h-4 w-4" /> Произнести
            </button>
          )}
        </>
      )}
    </div>
  );
}
