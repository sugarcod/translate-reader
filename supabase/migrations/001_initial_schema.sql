-- ═══════════════════════════════════════════════════════════════════════════
-- Translate Reader — initial schema
-- Tables: profiles, books, chapters, sentences, dictionary_words,
--         sentence_translations, user_vocabulary
-- Plus: triggers, indexes, RLS policies, storage buckets (books, covers).
-- ═══════════════════════════════════════════════════════════════════════════

-- Safe to run in Supabase Dashboard → SQL Editor as-is, and safe to re-run.
create extension if not exists pgcrypto with schema extensions;

-- ── Helpers ────────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── profiles ───────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  email            text,
  display_name     text,
  avatar_url       text,
  target_language  text not null default 'ru'
                   check (target_language in ('ru', 'en', 'uk', 'de', 'fr', 'he', 'es')),
  reader_settings  jsonb not null default
                   '{"fontSize": 20, "lineHeight": 1.7, "theme": "light", "viewMode": "scroll", "fontFamily": "serif"}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile for every new auth user (email sign-up or OAuth).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name',
             new.raw_user_meta_data ->> 'full_name',
             new.raw_user_meta_data ->> 'name',
             split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── books ──────────────────────────────────────────────────────────────────
create table if not exists public.books (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title                text not null check (char_length(title) between 1 and 500),
  author               text,
  source_language      text not null check (source_language in ('en', 'de', 'fr', 'he')),
  file_path            text,
  file_format          text check (file_format in ('txt', 'epub', 'fb2', 'pdf')),
  file_size            bigint,
  cover_path           text,
  cover_url            text,
  status               text not null default 'uploaded'
                       check (status in ('uploaded', 'processing', 'ready', 'error')),
  processing_progress  smallint not null default 0 check (processing_progress between 0 and 100),
  processing_stage     text,
  error_message        text,
  chapter_count        integer not null default 0,
  sentence_count       integer not null default 0,
  word_count           integer not null default 0,
  unique_word_count    integer not null default 0,
  -- reading position
  current_chapter      integer not null default 0,
  current_sentence     integer not null default 0,
  scroll_position      real not null default 0,
  progress_percent     real not null default 0 check (progress_percent between 0 and 100),
  last_read_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists books_user_created_idx on public.books (user_id, created_at desc);
create index if not exists books_user_language_idx on public.books (user_id, source_language);

drop trigger if exists books_set_updated_at on public.books;
create trigger books_set_updated_at
  before update on public.books
  for each row execute function public.set_updated_at();

-- ── chapters ───────────────────────────────────────────────────────────────
create table if not exists public.chapters (
  id              uuid primary key default gen_random_uuid(),
  book_id         uuid not null references public.books (id) on delete cascade,
  chapter_index   integer not null,
  title           text not null,
  sentence_start  integer not null default 0,
  sentence_count  integer not null default 0,
  word_count      integer not null default 0,
  created_at      timestamptz not null default now(),
  unique (book_id, chapter_index)
);

-- ── sentences ──────────────────────────────────────────────────────────────
-- tokens: [{ "t": exact text, "k": "w"|"p"|"s", "n": normalized word, "l": lemma }]
create table if not exists public.sentences (
  id               uuid primary key default gen_random_uuid(),
  book_id          uuid not null references public.books (id) on delete cascade,
  chapter_id       uuid not null references public.chapters (id) on delete cascade,
  chapter_index    integer not null,
  sentence_index   integer not null,
  paragraph_index  integer not null default 0,
  global_index     integer not null,
  text             text not null,
  tokens           jsonb not null default '[]'::jsonb,
  unique (chapter_id, sentence_index)
);

create index if not exists sentences_book_chapter_idx on public.sentences (book_id, chapter_index, sentence_index);
create index if not exists sentences_book_global_idx on public.sentences (book_id, global_index);
create index if not exists sentences_tokens_gin_idx on public.sentences using gin (tokens jsonb_path_ops);

-- ── dictionary_words (global, shared translation cache) ────────────────────
create table if not exists public.dictionary_words (
  id               uuid primary key default gen_random_uuid(),
  source_language  text not null check (source_language in ('en', 'de', 'fr', 'he')),
  target_language  text not null check (target_language in ('ru', 'en', 'uk', 'de', 'fr', 'he', 'es')),
  word_normalized  text not null,
  word_original    text,
  lemma            text,
  word_no_niqqud   text,
  transcription    text,
  part_of_speech   text,
  translations     text[] not null default '{}',
  provider         text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint dictionary_words_unique unique (source_language, target_language, word_normalized)
);

-- (the unique constraint above already provides the main lookup index on
--  (source_language, target_language, word_normalized))
create index if not exists dictionary_words_lemma_idx
  on public.dictionary_words (source_language, target_language, lemma);
create index if not exists dictionary_words_no_niqqud_idx
  on public.dictionary_words (source_language, target_language, word_no_niqqud)
  where word_no_niqqud is not null;

drop trigger if exists dictionary_words_set_updated_at on public.dictionary_words;
create trigger dictionary_words_set_updated_at
  before update on public.dictionary_words
  for each row execute function public.set_updated_at();

-- ── sentence_translations (lazy cache) ─────────────────────────────────────
create table if not exists public.sentence_translations (
  id               uuid primary key default gen_random_uuid(),
  sentence_id      uuid not null references public.sentences (id) on delete cascade,
  target_language  text not null check (target_language in ('ru', 'en', 'uk', 'de', 'fr', 'he', 'es')),
  translation      text not null,
  provider         text,
  created_at       timestamptz not null default now(),
  unique (sentence_id, target_language)
);

-- ── user_vocabulary ────────────────────────────────────────────────────────
create table if not exists public.user_vocabulary (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dictionary_word_id  uuid references public.dictionary_words (id) on delete set null,
  word                text not null,
  word_normalized     text not null,
  lemma               text,
  word_no_niqqud      text,
  source_language     text not null check (source_language in ('en', 'de', 'fr', 'he')),
  target_language     text not null check (target_language in ('ru', 'en', 'uk', 'de', 'fr', 'he', 'es')),
  translations        text[] not null default '{}',
  transcription       text,
  part_of_speech      text,
  book_id             uuid references public.books (id) on delete set null,
  book_title          text,
  context_sentence    text,
  review_count        integer not null default 0,
  correct_count       integer not null default 0,
  streak              integer not null default 0,
  interval_days       integer not null default 0,
  last_reviewed_at    timestamptz,
  next_review_at      timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  unique (user_id, source_language, target_language, word_normalized)
);

create index if not exists user_vocabulary_user_created_idx on public.user_vocabulary (user_id, created_at desc);
create index if not exists user_vocabulary_user_review_idx on public.user_vocabulary (user_id, next_review_at);
create index if not exists user_vocabulary_book_idx on public.user_vocabulary (book_id);

-- ── Usage examples: other sentences of a book containing a word / lemma ────
create or replace function public.find_word_examples(
  p_book_id uuid,
  p_normalized text,
  p_lemma text default null,
  p_exclude_sentence uuid default null,
  p_limit integer default 6
)
returns table (id uuid, chapter_index integer, sentence_index integer, text text)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id, s.chapter_index, s.sentence_index, s.text
  from public.sentences s
  where s.book_id = p_book_id
    and (p_exclude_sentence is null or s.id <> p_exclude_sentence)
    and (
      s.tokens @> jsonb_build_array(jsonb_build_object('n', p_normalized))
      or (p_lemma is not null and s.tokens @> jsonb_build_array(jsonb_build_object('l', p_lemma)))
    )
  order by s.global_index
  limit least(greatest(p_limit, 1), 50);
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ═══════════════════════════════════════════════════════════════════════════
alter table public.profiles              enable row level security;
alter table public.books                 enable row level security;
alter table public.chapters              enable row level security;
alter table public.sentences             enable row level security;
alter table public.dictionary_words      enable row level security;
alter table public.sentence_translations enable row level security;
alter table public.user_vocabulary       enable row level security;

-- profiles: each user sees and edits only their own profile
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- books: full access to own books
drop policy if exists "books_select_own" on public.books;
create policy "books_select_own" on public.books
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "books_insert_own" on public.books;
create policy "books_insert_own" on public.books
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "books_update_own" on public.books;
create policy "books_update_own" on public.books
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "books_delete_own" on public.books;
create policy "books_delete_own" on public.books
  for delete to authenticated using (user_id = (select auth.uid()));

-- chapters / sentences: access through book ownership
drop policy if exists "chapters_all_own" on public.chapters;
create policy "chapters_all_own" on public.chapters
  for all to authenticated
  using (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  with check (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())));

drop policy if exists "sentences_all_own" on public.sentences;
create policy "sentences_all_own" on public.sentences
  for all to authenticated
  using (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  with check (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())));

-- dictionary_words: a global shared cache — any signed-in user can read and add/refresh entries,
-- nobody can delete through the API.
drop policy if exists "dictionary_select_authenticated" on public.dictionary_words;
create policy "dictionary_select_authenticated" on public.dictionary_words
  for select to authenticated using (true);
drop policy if exists "dictionary_insert_authenticated" on public.dictionary_words;
create policy "dictionary_insert_authenticated" on public.dictionary_words
  for insert to authenticated with check (true);
drop policy if exists "dictionary_update_authenticated" on public.dictionary_words;
create policy "dictionary_update_authenticated" on public.dictionary_words
  for update to authenticated using (true) with check (true);

-- sentence_translations: through sentence → book ownership
drop policy if exists "sentence_translations_select_own" on public.sentence_translations;
create policy "sentence_translations_select_own" on public.sentence_translations
  for select to authenticated
  using (exists (
    select 1 from public.sentences s join public.books b on b.id = s.book_id
    where s.id = sentence_id and b.user_id = (select auth.uid())));
drop policy if exists "sentence_translations_insert_own" on public.sentence_translations;
create policy "sentence_translations_insert_own" on public.sentence_translations
  for insert to authenticated
  with check (exists (
    select 1 from public.sentences s join public.books b on b.id = s.book_id
    where s.id = sentence_id and b.user_id = (select auth.uid())));
drop policy if exists "sentence_translations_update_own" on public.sentence_translations;
create policy "sentence_translations_update_own" on public.sentence_translations
  for update to authenticated
  using (exists (
    select 1 from public.sentences s join public.books b on b.id = s.book_id
    where s.id = sentence_id and b.user_id = (select auth.uid())));

-- user_vocabulary: own rows only
drop policy if exists "vocabulary_select_own" on public.user_vocabulary;
create policy "vocabulary_select_own" on public.user_vocabulary
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "vocabulary_insert_own" on public.user_vocabulary;
create policy "vocabulary_insert_own" on public.user_vocabulary
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "vocabulary_update_own" on public.user_vocabulary;
create policy "vocabulary_update_own" on public.user_vocabulary
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "vocabulary_delete_own" on public.user_vocabulary;
create policy "vocabulary_delete_own" on public.user_vocabulary
  for delete to authenticated using (user_id = (select auth.uid()));

grant execute on function public.find_word_examples(uuid, text, text, uuid, integer) to authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- Storage: buckets "books" (private originals) and "covers" (public images,
-- also used for avatars under <uid>/avatar-*). Object paths start with <uid>/.
-- ═══════════════════════════════════════════════════════════════════════════
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('books', 'books', false, 104857600, null),
  ('covers', 'covers', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "books_bucket_select_own" on storage.objects;
create policy "books_bucket_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "books_bucket_insert_own" on storage.objects;
create policy "books_bucket_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "books_bucket_update_own" on storage.objects;
create policy "books_bucket_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "books_bucket_delete_own" on storage.objects;
create policy "books_bucket_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "covers_bucket_public_read" on storage.objects;
create policy "covers_bucket_public_read" on storage.objects
  for select to public
  using (bucket_id = 'covers');
drop policy if exists "covers_bucket_insert_own" on storage.objects;
create policy "covers_bucket_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "covers_bucket_update_own" on storage.objects;
create policy "covers_bucket_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "covers_bucket_delete_own" on storage.objects;
create policy "covers_bucket_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Table privileges for authenticated role ─────────────────────────────────
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.books,
  public.chapters,
  public.sentences,
  public.dictionary_words,
  public.sentence_translations,
  public.user_vocabulary
to authenticated;
