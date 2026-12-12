# Translate Reader

Веб-платформа для изучения иностранных языков через чтение книг: загрузите книгу на английском 🇬🇧, немецком 🇩🇪, французском 🇫🇷 или иврите 🇮🇱 — и читайте её с переводом слов по наведению, карточками слов, ленивым переводом предложений и личным словарём с повторением.

**Стек:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router · Lucide · Netlify Functions · Supabase (Postgres, Auth, Storage).

## Возможности

- **Библиотека:** загрузка `.txt` / `.epub` / `.fb2` / `.pdf`, метаданные и обложка, статусы `Загружено → Обрабатывается → Готово` (+ «Ошибка» с повтором), поиск, фильтры, сортировка, удаление со всеми данными.
- **Обработка текста** (в браузере, в фоне): парсинг → главы → предложения (с учётом сокращений и пунктуации языка) → токены с сохранением исходных пробелов → нормализация и лемматизация (en/de/fr/he, для иврита — снятие огласовок) → дедупликация по глобальному словарю `dictionary_words` → перевод недостающих слов пачками через `/api/translate-words`.
- **Читалка:** прокрутка или постраничный режим, шрифт/интервал/тема (светлая/сепия/тёмная), RTL для иврита, сохранение позиции, оглавление, режим фокуса (Esc), tooltip через 300 мс (тап на мобильных), карточка слова с леммой, транскрипцией, озвучкой (Web Speech API), частью речи, всеми переводами и примерами из книги, кнопка 💬 для перевода предложения (кешируется в `sentence_translations`).
- **Словарь:** сохранённые слова с контекстом и книгой, поиск/фильтры, режим карточек «Помню / Повторить» с интервальным повторением.
- **Профиль:** имя, аватар (ссылка или загрузка), язык перевода (ru по умолчанию; en, uk, de, fr, he, es), настройки читалки.

## Переводчик

Netlify Functions выбирают провайдера автоматически:
1. `DEEPL_API_KEY` → DeepL (ключ `…:fx` → api-free.deepl.com);
2. иначе `GOOGLE_TRANSLATE_API_KEY` → Google Cloud Translation v2;
3. иначе бесплатно: публичный endpoint Google Translate (с альтернативами и частью речи) → MyMemory как запасной вариант; для английского — IPA и часть речи из dictionaryapi.dev. Повторы с backoff при 429/5xx.

## Запуск

```bash
npm install
cp .env.example .env   # заполните VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY
npm run dev            # фронтенд (для функций: npx netlify dev)
npm test               # vitest
npm run build          # tsc + vite build
```

### Supabase

Откройте **Dashboard → SQL Editor**, вставьте содержимое [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) и нажмите **Run**. Скрипт создаёт таблицы, индексы, триггеры, RLS-политики, RPC `find_word_examples` и бакеты Storage `books` (приватный) и `covers` (публичный); его можно запускать повторно.

В **Authentication → URL Configuration** укажите адрес сайта в *Site URL* и *Redirect URLs*. Для входа через Google включите провайдера в **Authentication → Providers → Google**.

### Netlify

`netlify.toml` уже настроен (сборка `npm run build`, публикация `dist`, функции `netlify/functions`, `/api/*` → функции, SPA-fallback). Переменные окружения: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, опционально `DEEPL_API_KEY`, `GOOGLE_TRANSLATE_API_KEY`.

## Структура

```
src/lib/text/        сегментация, токенизация, нормализация, лемматизация, иврит
src/lib/parsers/     txt / epub / fb2 / pdf
src/lib/books.ts     конвейер обработки и удаление книги
src/pages/           Библиотека, Читалка, Словарь, Повторение, Профиль, Вход
netlify/functions/   translate-words, translate-sentence
supabase/migrations/ схема БД
```
