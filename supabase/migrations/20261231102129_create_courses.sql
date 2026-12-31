-- Courses people add themselves. The built-in ones ship with the site.
create table public.courses (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^u[a-z0-9]{10}$'),
  semester smallint not null check (semester between 1 and 14),
  name text not null check (char_length(name) between 1 and 80),
  scu smallint not null check (scu between 1 and 12),
  subject text check (subject ~ '^[A-Z]{4}$'),
  -- [{ id, label, weight }], always read and written as a whole with its course.
  components jsonb not null check (
    case when jsonb_typeof(components) = 'array'
      then jsonb_array_length(components) between 1 and 12 and octet_length(components::text) <= 4000
      else false
    end
  ),
  created_at timestamptz not null default now(),
  -- user_id comes first, so this index also serves the RLS filter and the foreign key.
  primary key (user_id, id)
);

alter table public.courses enable row level security;

-- The API only sees what is granted here. Signed-out visitors get nothing.
revoke all on table public.courses from public, anon, authenticated;
grant select, insert, update, delete on table public.courses to authenticated;

create policy "Owners read their courses" on public.courses
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Owners add their courses" on public.courses
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Owners change their courses" on public.courses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Owners delete their courses" on public.courses
  for delete to authenticated
  using ((select auth.uid()) = user_id);
