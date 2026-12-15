-- Tachlit: one synced document per user (local-first; the device is the source of truth,
-- the cloud keeps the latest copy so other devices can pick it up).
-- Private person notes are stripped on the device before upload and never reach this table.

create table if not exists public.user_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  app        jsonb not null default '{}'::jsonb,
  money      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_state enable row level security;

create policy "own row: read"   on public.user_state for select using ((select auth.uid()) = user_id);
create policy "own row: insert" on public.user_state for insert with check ((select auth.uid()) = user_id);
create policy "own row: update" on public.user_state for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own row: delete" on public.user_state for delete using ((select auth.uid()) = user_id);
