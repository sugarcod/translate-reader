import { useEffect, useState } from 'react';
import { Check, Loader2, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, publicCoverUrl } from '../lib/supabase';
import { TARGET_LANGUAGE_CODES, TARGET_LANGUAGES, type TargetLanguage } from '../lib/languages';
import { DEFAULT_READER_SETTINGS, type ReaderSettings } from '../lib/types';
import ReaderSettingsForm from '../components/ReaderSettingsForm';

export default function ProfilePage() {
  const { user, profile, readerSettings, updateProfile } = useAuth();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [target, setTarget] = useState<TargetLanguage>('ru');
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.display_name ?? '');
    setAvatar(profile.avatar_url ?? '');
    setTarget(profile.target_language);
    setSettings(readerSettings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  const uploadAvatar = async (file: File | undefined) => {
    if (!file || !user) return;
    setUploading(true);
    setError(null);
    const path = user.id + '/avatar-' + Date.now() + '.' + (file.name.split('.').pop() || 'jpg');
    const { error } = await supabase.storage.from('covers').upload(path, file, { contentType: file.type, upsert: true });
    if (error) setError(error.message);
    else setAvatar(publicCoverUrl(path));
    setUploading(false);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ display_name: name || null, avatar_url: avatar || null, target_language: target, reader_settings: settings });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-sm uppercase tracking-[0.2em] text-ink-soft">Настройки</p>
      <h1 className="mt-1 font-serif text-3xl font-semibold sm:text-4xl">Профиль</h1>

      <section className="mt-8 rounded-3xl border border-line bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          {avatar ? <img src={avatar} alt="" className="h-20 w-20 rounded-full object-cover ring-4 ring-paper-2" /> : <div className="grid h-20 w-20 place-items-center rounded-full bg-accent-soft font-serif text-3xl text-accent">{(name || '?').slice(0, 1).toUpperCase()}</div>}
          <div className="flex-1 space-y-2">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-line px-4 py-2 text-sm hover:bg-paper-2">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Загрузить аватар
              <input type="file" accept="image/*" className="hidden" onChange={(e) => void uploadAvatar(e.target.files?.[0])} />
            </label>
            <input value={avatar} onChange={(e) => setAvatar(e.target.value)} placeholder="или ссылка на изображение" className="min-h-[44px] w-full rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-accent" />
          </div>
        </div>
        <label className="mt-6 block text-sm font-medium">Имя
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 min-h-[44px] w-full rounded-xl border border-line px-4 py-2.5 outline-none focus:border-accent" />
        </label>
        <p className="mt-3 text-sm text-ink-soft">Email: {user?.email}</p>
      </section>

      <section className="mt-6 rounded-3xl border border-line bg-white p-4 sm:p-6">
        <h2 className="font-serif text-xl font-semibold">Язык перевода</h2>
        <p className="mt-1 text-sm text-ink-soft">На этот язык переводятся слова и предложения в читалке.</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TARGET_LANGUAGE_CODES.map((c) => (
            <button key={c} onClick={() => setTarget(c)} className={'min-h-[44px] rounded-xl border px-3 py-2 text-sm transition ' + (target === c ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line hover:border-accent')}>
              {TARGET_LANGUAGES[c].flag} {TARGET_LANGUAGES[c].name}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-line bg-white p-4 sm:p-6">
        <h2 className="font-serif text-xl font-semibold">Читалка по умолчанию</h2>
        <div className="mt-4"><ReaderSettingsForm value={settings} onChange={setSettings} /></div>
      </section>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button onClick={() => void save()} disabled={saving} className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 sm:w-auto font-semibold text-white hover:bg-orange-900 disabled:opacity-60">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? <Check className="h-4 w-4" /> : null}
        {saved ? 'Сохранено' : 'Сохранить'}
      </button>
    </div>
  );
}
