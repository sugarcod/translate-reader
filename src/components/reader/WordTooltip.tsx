import type { DictionaryWord } from '../../lib/types';
import type { Token } from '../../lib/text/tokenize';

export interface TooltipState {
  token: Token;
  rect: DOMRect;
  sentenceId: string;
}

export default function WordTooltip({ state, entry, rtl, onMore, onEnter, onLeave }: { state: TooltipState; entry?: DictionaryWord; rtl: boolean; onMore: () => void; onEnter: () => void; onLeave: () => void }) {
  const { rect, token } = state;
  const width = 260;
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
  const below = rect.top < 150;
  const style: React.CSSProperties = below ? { top: rect.bottom + 8, left, width } : { top: rect.top - 8, left, width, transform: 'translateY(-100%)' };
  return (
    <div role="tooltip" style={style} onMouseEnter={onEnter} onMouseLeave={onLeave} className="fade-up fixed z-50 rounded-xl border border-black/10 bg-[#2b2118] p-3 text-[#f7f1e6] shadow-2xl">
      <div className="flex items-baseline justify-between gap-2">
        <span className={'text-lg font-semibold ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-serif')} dir={rtl ? 'rtl' : 'ltr'}>{token.t}</span>
        {entry?.transcription && <span className="truncate text-xs text-amber-200/80">[{entry.transcription.replace(/^\/|\/$/g, '')}]</span>}
      </div>
      {entry ? (
        entry.translations.length ? (
          <ol className="mt-1 space-y-0.5 text-sm">
            {entry.translations.slice(0, 3).map((t, i) => <li key={i}><span className="mr-1 text-amber-200/60">{i + 1}.</span>{t}</li>)}
          </ol>
        ) : <p className="mt-1 text-sm text-white/60">Перевод не найден</p>
      ) : (
        <p className="mt-1 text-sm text-white/60">Переводим…</p>
      )}
      <button onClick={onMore} className="mt-2 text-xs font-semibold text-amber-200 hover:underline">Подробнее →</button>
    </div>
  );
}
