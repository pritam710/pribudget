-- PriBudget stores one private ledger document per authenticated account.
-- Run this in the Supabase SQL editor. RLS restricts every row to its owner.
create table if not exists public.ledger_documents (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint ledger_payload_is_object check (jsonb_typeof(payload) = 'object'),
  constraint ledger_payload_size_limit check (pg_column_size(payload) <= 1048576)
);

alter table public.ledger_documents enable row level security;
alter table public.ledger_documents drop constraint if exists ledger_payload_size_limit;
alter table public.ledger_documents
  add constraint ledger_payload_size_limit check (pg_column_size(payload) <= 1048576);

drop policy if exists "Owners can read their ledger" on public.ledger_documents;
create policy "Owners can read their ledger"
  on public.ledger_documents for select to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "Owners can create their ledger" on public.ledger_documents;
create policy "Owners can create their ledger"
  on public.ledger_documents for insert to authenticated
  with check ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "Owners can update their ledger" on public.ledger_documents;
create policy "Owners can update their ledger"
  on public.ledger_documents for update to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = owner_id)
  with check ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their ledger" on public.ledger_documents;
create policy "Owners can delete their ledger"
  on public.ledger_documents for delete to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

revoke all on public.ledger_documents from public, anon, authenticated;
grant select, insert, update, delete on public.ledger_documents to authenticated;
