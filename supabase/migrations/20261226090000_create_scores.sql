-- One row per score. A missing row means the score is not out yet.
create table public.scores (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  component_id text not null check (component_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  score numeric(5, 2) not null check (score >= 0 and score <= 100),
  -- user_id comes first, so this index also serves the RLS filter and the foreign key.
  primary key (user_id, component_id)
);

alter table public.scores enable row level security;

-- The API only sees what is granted here. Signed-out visitors get nothing.
revoke all on table public.scores from public, anon, authenticated;
grant select, insert, update, delete on table public.scores to authenticated;

create policy "Owners read their scores" on public.scores
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Owners add their scores" on public.scores
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Owners change their scores" on public.scores
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Owners delete their scores" on public.scores
  for delete to authenticated
  using ((select auth.uid()) = user_id);
