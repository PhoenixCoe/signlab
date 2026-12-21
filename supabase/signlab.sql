-- PMC SignLab: where each person's recent signs are kept.
-- One row per person. Only that person can read or change their own row.
-- Safe to run more than once.

create table if not exists public.signlab (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) < 3000000),
  updated timestamptz not null default now()
);

alter table public.signlab enable row level security;

drop policy if exists "own signlab" on public.signlab;
create policy "own signlab" on public.signlab
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.signlab from anon;
grant select, insert, update, delete on public.signlab to authenticated;
