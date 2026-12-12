import { useState, type FormEvent } from 'react';
import { FileUp, ImagePlus, Loader2, X } from 'lucide-react';
import { detectFormat } from '../lib/parsers';
import { createBook } from '../lib/books';
import { SOURCE_LANGUAGE_CODES, SOURCE_LANGUAGES, type SourceLanguage } from '../lib/languages';
import { useAuth } from '../contexts/AuthContext';
import { useProcessing } from '../contexts/ProcessingContext';

function guessFromName(name: string): { title: string; author: string } {
  const base = name.replace(/\.(fb2\.xml|fb2|epub|txt|pdf)$/i, '').replace(/[_]+/g, ' ').trim();
  const m = /^(.+?)\s+-\s+(.+)$/.exec(base);
  return m ? { author: m[1], title: m[2] } : { title: base, author: '' };
}

export default function UploadBookModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { user } = useAuth();
  const { start } = useProcessing();
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [language, setLanguage] = useState<SourceLanguage>('en');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!detectFormat(f.name)) {
      setError('Поддерживаются файлы .txt, .epub, .fb2 и .pdf');
      return;
    }
    setError(null);
    setFile(f);
    const g = guessFromName(f.name);
    if (!title) setTitle(g.title);
    if (!author && g.author) setAuthor(g.author);
    if (/[\u0590-\u05FF]/.test(f.name)) setLanguage('he');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !user) return;
    const format = detectFormat(file.name);
    if (!format) return;
    setBusy(true);
    setError(null);
    try {
      const book = await createBook(user.id, { file, format, title: title || 'Без названия', author, language, cover });
      void start(book, file);
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : (err as { message?: string })?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#14110d]/45 p-0 backdrop-blur-sm md:items-center md:p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} className="fade-up max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-paper p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:p-6 md:rounded-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-3xl font-semibold">Новая книга <span className="text-gold">✦</span></h2>
          <button type="button" onClick={onClose} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full hover:bg-paper-2"><X className="h-5 w-5" /></button>
        </div>
        <label
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
          className={'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition ' + (drag ? 'border-accent bg-accent-soft' : 'border-line bg-white hover:border-accent')}
        >
          <FileUp className="h-8 w-8 text-accent" />
          {file ? <span className="font-medium">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} МБ</span> : <span className="font-medium">Перетащите файл или нажмите, чтобы выбрать</span>}
          <span className="text-xs text-ink-soft">.txt · .epub · .fb2 · .pdf</span>
          <input type="file" accept=".txt,.epub,.fb2,.pdf,.xml" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        <div className="mt-5 space-y-3">
          <label className="block text-sm font-medium">Название
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-white min-h-[44px] px-4 py-2.5 outline-none focus:border-accent" />
          </label>
          <label className="block text-sm font-medium">Автор
            <input value={author} onChange={(e) => setAuthor(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-white min-h-[44px] px-4 py-2.5 outline-none focus:border-accent" />
          </label>
          <div>
            <span className="text-sm font-medium">Язык книги</span>
            <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SOURCE_LANGUAGE_CODES.map((code) => (
                <button type="button" key={code} onClick={() => setLanguage(code)} className={'min-h-[44px] rounded-xl border px-2 py-2 text-sm transition ' + (language === code ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-white hover:border-accent')}>
                  <span className="text-lg">{SOURCE_LANGUAGES[code].flag}</span><br />{SOURCE_LANGUAGES[code].name}
                </button>
              ))}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm hover:border-accent">
            <ImagePlus className="h-5 w-5 text-ink-soft" />
            <span className="flex-1">{cover ? cover.name : 'Обложка (необязательно)'}</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        {error && <p className="mt-4 rounded-lg bg-copper/10 p-3 text-sm text-[#8a3a20]">{error}</p>}
        <button disabled={!file || busy} className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 font-semibold text-white hover:bg-forest-deep disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}Загрузить и обработать
        </button>
      </form>
    </div>
  );
}
