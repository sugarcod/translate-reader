import { AlignJustify, BookOpen, Minus, Plus, ScrollText } from 'lucide-react';
import type { ReaderSettings, Theme } from '../lib/types';

const THEMES: { id: Theme; label: string; bg: string; fg: string }[] = [
  { id: 'light', label: 'Светлая', bg: '#fffdf8', fg: '#231a12' },
  { id: 'sepia', label: 'Сепия', bg: '#f4ecd8', fg: '#3b2f22' },
  { id: 'dark', label: 'Тёмная', bg: '#16130f', fg: '#e8dfd2' },
];

export default function ReaderSettingsForm({ value, onChange }: { value: ReaderSettings; onChange: (v: ReaderSettings) => void }) {
  const set = <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-5 text-sm">
      <div>
        <p className="mb-2 font-medium">Тема</p>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((t) => (
            <button key={t.id} type="button" onClick={() => set('theme', t.id)} className={'min-h-[48px] rounded-xl border-2 px-2 py-3 font-serif text-sm sm:px-3 sm:text-base ' + (value.theme === t.id ? 'border-accent' : 'border-transparent')} style={{ background: t.bg, color: t.fg }}>
              Аа · {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between">
        <span className="font-medium">Размер шрифта</span>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => set('fontSize', Math.max(14, value.fontSize - 1))} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-current/20"><Minus className="h-4 w-4" /></button>
          <span className="w-10 text-center tabular-nums">{value.fontSize}px</span>
          <button type="button" onClick={() => set('fontSize', Math.min(34, value.fontSize + 1))} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-current/20"><Plus className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="flex items-center gap-2 font-medium"><AlignJustify className="h-4 w-4" />Межстрочный интервал</span>
        <input type="range" min={1.2} max={2.4} step={0.1} value={value.lineHeight} onChange={(e) => set('lineHeight', Number(e.target.value))} className="w-36 accent-orange-800" />
        <span className="w-8 tabular-nums">{value.lineHeight.toFixed(1)}</span>
      </div>
      <div>
        <p className="mb-2 font-medium">Шрифт</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => set('fontFamily', 'serif')} className={'min-h-[44px] rounded-xl border px-3 py-2 font-serif ' + (value.fontFamily === 'serif' ? 'border-accent font-semibold' : 'border-current/20')}>С засечками</button>
          <button type="button" onClick={() => set('fontFamily', 'sans')} className={'min-h-[44px] rounded-xl border px-3 py-2 font-sans ' + (value.fontFamily === 'sans' ? 'border-accent font-semibold' : 'border-current/20')}>Без засечек</button>
        </div>
      </div>
      <div>
        <p className="mb-2 font-medium">Режим</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => set('viewMode', 'scroll')} className={'flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 ' + (value.viewMode === 'scroll' ? 'border-accent font-semibold' : 'border-current/20')}><ScrollText className="h-4 w-4" />Прокрутка</button>
          <button type="button" onClick={() => set('viewMode', 'paged')} className={'flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 ' + (value.viewMode === 'paged' ? 'border-accent font-semibold' : 'border-current/20')}><BookOpen className="h-4 w-4" />Страницы</button>
        </div>
      </div>
    </div>
  );
}
