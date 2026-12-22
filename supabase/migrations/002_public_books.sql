-- Public books: any authenticated user can read books marked is_public = true
-- (and their chapters / sentences). Writing remains owner-only.

alter table public.books
  add column if not exists is_public boolean not null default false;

create index if not exists books_public_idx on public.books (is_public) where is_public = true;

-- Allow everyone to read public books
drop policy if exists "books_select_public" on public.books;
create policy "books_select_public" on public.books
  for select to authenticated using (is_public = true);

-- Chapters and sentences of public books
drop policy if exists "chapters_select_public" on public.chapters;
create policy "chapters_select_public" on public.chapters
  for select to authenticated
  using (exists (select 1 from public.books b where b.id = book_id and b.is_public = true));

drop policy if exists "sentences_select_public" on public.sentences;
create policy "sentences_select_public" on public.sentences
  for select to authenticated
  using (exists (select 1 from public.books b where b.id = book_id and b.is_public = true));

-- Optional: sentence translations of public books can also be read
drop policy if exists "sentence_translations_select_public" on public.sentence_translations;
create policy "sentence_translations_select_public" on public.sentence_translations
  for select to authenticated
  using (exists (
    select 1 from public.sentences s
    join public.books b on b.id = s.book_id
    where s.id = sentence_id and b.is_public = true
  ));
