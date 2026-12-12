import { AlignJustify, BookOpen, Minus, Plus, ScrollText, Square, Volume2 } from 'lucide-react';
import type { ReaderSettings, Theme, TtsEngine } from '../lib/types';
import { SOURCE_LANGUAGE_CODES, SOURCE_LANGUAGES, type SourceLanguage } from '../lib/languages';
import { clampRate, filterVoices, speakText, stopSpeaking, TTS_RATE_MAX, TTS_RATE_MIN, ttsPrefsFrom, useSpeakingKey, useVoices } from '../lib/speech';
import { useState } from 'react';

const ENGINES: { id: TtsEngine; label: string }[] = [
  { id: 'auto', label: 'Авто (устройство + Google)' },
  { id: 'browser', label: 'Устройство / Android TTS' },
  { id: 'google', label: 'Google TTS (онлайн)' },
];

const SAMPLES: Record<SourceLanguage, string> = {
  en: 'Hello! This is a voice test.',
  de: 'Hallo! Das ist ein Stimmtest.',
  fr: 'Bonjour ! Ceci est un test de la voix.',
  he: 'שלום! זהו מבחן קול.',
};

function VoiceRow({ lang, value, onChange }: { lang: SourceLanguage; value: ReaderSettings; onChange: (v: ReaderSettings) => void }) {
  const voices = useVoices();
  const key = 'tts-test:' + lang;
  const playing = useSpeakingKey() === key;
  const [error, setError] = useState<string | null>(null);
  const list = filterVoices(voices, lang);
  const chosen = value.ttsVoices?.[lang] ?? '';
  const test = async () => {
    if (playing) return stopSpeaking();
    setError(null);
    const res = await speakText(SAMPLES[lang], lang, ttsPrefsFrom(value), { key });
    if (!res.ok) setError(res.error ?? 'Не удалось воспроизвести');
  };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{SOURCE_LANGUAGES[lang].flag} {SOURCE_LANGUAGES[lang].name}</span>
        <button type="button" onClick={() => void test()} className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-current/20 px-3 text-sm font-medium">
          {playing ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}{playing ? 'Стоп' : 'Проверить голос'}
        </button>
      </div>
      <select
        value={list.some((v) => v.voiceURI === chosen) ? chosen : ''}
        onChange={(e) => onChange({ ...value, ttsVoices: { ...(value.ttsVoices ?? {}), [lang]: e.target.value || undefined } })}
        disabled={value.ttsEngine === 'google'}
        className="min-h-[44px] w-full rounded-xl border border-current/20 bg-transparent px-3 text-sm disabled:opacity-50"
      >
        <option value="" className="text-black">По умолчанию{list.length ? '' : ' (голосов устройства нет — будет Google)'}</option>
        {list.map((v) => <option key={v.voiceURI} value={v.voiceURI} className="text-black">{v.name} · {v.lang}{v.localService ? ' · локальный' : ''}</option>)}
      </select>
      {error && <p className="mt-1 text-xs text-copper">{error}</p>}
    </div>
  );
}

const THEMES: { id: Theme; label: string; bg: string; fg: string }[] = [
  { id: 'light', label: 'Светлая', bg: '#fffdf8', fg: '#231a12' },
  { id: 'sepia', label: 'Сепия', bg: '#f4ecd8', fg: '#3b2f22' },
  { id: 'dark', label: 'Тёмная', bg: '#16130f', fg: '#e8dfd2' },
];

export default function ReaderSettingsForm({ value, onChange, ttsLang }: { value: ReaderSettings; onChange: (v: ReaderSettings) => void; ttsLang?: SourceLanguage }) {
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
        <input type="range" min={1.2} max={2.4} step={0.1} value={value.lineHeight} onChange={(e) => set('lineHeight', Number(e.target.value))} className="w-36 accent-[var(--color-accent)]" />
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
      <div className="space-y-4 border-t border-current/10 pt-5">
        <p className="flex items-center gap-2 font-medium"><Volume2 className="h-4 w-4" />Озвучка</p>
        <div>
          <label className="mb-1 block text-sm" htmlFor="tts-engine">Движок</label>
          <select id="tts-engine" value={value.ttsEngine} onChange={(e) => set('ttsEngine', e.target.value as TtsEngine)} className="min-h-[44px] w-full rounded-xl border border-current/20 bg-transparent px-3 text-sm">
            {ENGINES.map((e) => <option key={e.id} value={e.id} className="text-black">{e.label}</option>)}
          </select>
        </div>
        <div className="space-y-3">
          {(ttsLang ? [ttsLang] : SOURCE_LANGUAGE_CODES).map((l) => <VoiceRow key={l} lang={l} value={value} onChange={onChange} />)}
          <p className="text-xs opacity-70">На Android используются голоса, установленные в системном синтезе речи Android (Настройки → Язык → Синтез речи). В режиме «Авто» при отсутствии голоса для языка включается Google TTS.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="font-medium">Скорость</span>
          <input type="range" min={TTS_RATE_MIN} max={TTS_RATE_MAX} step={0.05} value={value.ttsRate} onChange={(e) => set('ttsRate', clampRate(Number(e.target.value)))} className="min-w-[8rem] flex-1 accent-[var(--color-accent)]" aria-label="Скорость речи" />
          <span className="w-14 rounded-full bg-black/10 px-2 py-0.5 text-center text-xs tabular-nums">{value.ttsRate.toFixed(2).replace(/0$/, '')}×</span>
        </div>
      </div>
    </div>
  );
}
