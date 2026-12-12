import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, Volume2, X } from 'lucide-react';
import type { DictionaryWord } from '../../lib/types';
import type { Token } from '../../lib/text/tokenize';
import { computePopupPlacement, type AnchorRect, type Placement } from '../../lib/popupPlacement';
import { canSpeak } from '../../lib/speech';

export interface TooltipState {
  token: Token;
  rect: AnchorRect;
  sentenceId: string;
  sentenceText: string;
  mode: 'popover' | 'sheet';
}

interface Props {
  state: TooltipState;
  entry?: DictionaryWord;
  rtl: boolean;
  saved: boolean;
  onSave: () => Promise<void>;
  onSpeak: () => void;
  onMore: () => void;
  onClose: () => void;
  onEnter: () => void;
  onLeave: () => void;
}

function Body({ state, entry, rtl }: Pick<Props, 'state' | 'entry' | 'rtl'>) {
  const { token } = state;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className={'break-words text-xl font-semibold ' + (rtl ? 'font-[family-name:var(--font-hebrew)]' : 'font-serif')} dir={rtl ? 'rtl' : 'ltr'}>{token.t}</span>
        {entry?.transcription && <span className="truncate text-xs text-amber-200/80">[{entry.transcription.replace(/^\/|\/$/g, '')}]</span>}
      </div>
      {entry ? (
        entry.translations.length ? (
          <ol className="mt-1 space-y-0.5 text-[15px]">
            {entry.translations.slice(0, 3).map((t, i) => <li key={i}><span className="mr-1 text-amber-200/60">{i + 1}.</span>{t}</li>)}
          </ol>
        ) : <p className="mt-1 text-sm text-white/60">Перевод не найден</p>
      ) : <p className="mt-1 text-sm text-white/60">Переводим…</p>}
    </>
  );
}

function Actions({ saved, onSave, onSpeak, onMore, big }: Pick<Props, 'saved' | 'onSave' | 'onSpeak' | 'onMore'> & { big?: boolean }) {
  const [busy, setBusy] = useState(false);
  const h = big ? 'min-h-[48px] text-base' : 'min-h-[36px] text-sm';
  const save = async () => {
    setBusy(true);
    try {
      await onSave();
    } finally {
      setBusy(false);
    }
  };
  let speak: ReactNode = null;
  if (canSpeak()) {
    speak = <button type="button" onClick={onSpeak} title="Произношение" className={'grid shrink-0 place-items-center rounded-lg border border-white/20 hover:bg-white/10 ' + (big ? 'min-h-[48px] min-w-[48px]' : 'min-h-[36px] min-w-[36px]')}><Volume2 className="h-4 w-4" /></button>;
  }
  return (
    <div className="mt-3 flex items-stretch gap-2">
      <button type="button" disabled={busy} onClick={() => void save()} className={'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 font-semibold transition ' + h + ' ' + (saved ? 'border border-emerald-400/70 text-emerald-300' : 'bg-amber-200 text-[#2b2118] hover:bg-amber-100')}>
        {saved ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{saved ? 'В словаре' : 'В словарь'}
      </button>
      <button type="button" onClick={onMore} className={'flex flex-1 items-center justify-center rounded-lg border border-white/20 px-3 font-semibold hover:bg-white/10 ' + h}>Подробнее</button>
      {speak}
    </div>
  );
}

const POPOVER_WIDTH = 288;

function Popover(props: Props) {
  const { state, entry } = props;
  const ref = useRef<HTMLDivElement>(null);
  const placementRef = useRef<Placement | undefined>(undefined);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const width = Math.min(POPOVER_WIDTH, window.innerWidth - 24);

  // Measured and placed synchronously before paint; hidden until the first measurement, placement decided once.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const p = computePopupPlacement(state.rect, { width: r.width, height: r.height }, { width: window.innerWidth, height: window.innerHeight }, { preferred: placementRef.current });
    placementRef.current = p.placement;
    setPos((cur) => (cur && cur.top === p.top && cur.left === p.left ? cur : { top: p.top, left: p.left }));
  }, [state.rect, entry]);

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      onMouseEnter={props.onEnter}
      onMouseLeave={props.onLeave}
      onClick={(e) => e.stopPropagation()}
      style={{ position: 'fixed', top: pos?.top ?? 0, left: pos?.left ?? 0, width, visibility: pos ? 'visible' : 'hidden', zIndex: 60 }}
      // 8px transparent padding on both sides = hover bridge between the word and the visible card
      className="py-2"
    >
      <div className="fade-up rounded-xl border border-black/10 bg-[#2b2118] p-3 text-[#f7f1e6] shadow-2xl">
        <Body state={state} entry={entry} rtl={props.rtl} />
        <Actions saved={props.saved} onSave={props.onSave} onSpeak={props.onSpeak} onMore={props.onMore} />
      </div>
    </div>,
    document.body,
  );
}

function Sheet(props: Props) {
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/25" onClick={props.onClose}>
      <div onClick={(e) => e.stopPropagation()} className="fade-up absolute inset-x-0 bottom-0 rounded-t-3xl bg-[#2b2118] px-4 pt-2 text-[#f7f1e6] shadow-2xl">
        <button type="button" aria-label="Закрыть" onClick={props.onClose} className="mx-auto mb-1 flex h-6 w-full items-center justify-center"><span className="h-1.5 w-12 rounded-full bg-white/30" /></button>
        <button type="button" aria-label="Закрыть" onClick={props.onClose} className="absolute right-2 top-2 grid min-h-[44px] min-w-[44px] place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div className="pr-10"><Body state={props.state} entry={props.entry} rtl={props.rtl} /></div>
        <div className="pb-[env(safe-area-inset-bottom)]">
          <Actions big saved={props.saved} onSave={props.onSave} onSpeak={props.onSpeak} onMore={props.onMore} />
          <div className="h-4" />
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function WordPopup(props: Props) {
  return props.state.mode === 'sheet' ? <Sheet {...props} /> : <Popover {...props} />;
}
