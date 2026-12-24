-- PriBudget schemaVersion: 3 cloud sync schema
-- Stores one private JSONB ledger document per authenticated user.
-- Run this once in the Supabase SQL Editor. RLS strictly isolates every row
-- to auth.uid() = user_id for SELECT, INSERT, UPDATE, and DELETE.

create table if not exists public.ledger_documents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 3,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint ledger_payload_is_object check (jsonb_typeof(payload) = 'object'),
  constraint ledger_schema_version_valid check (schema_version >= 1),
  constraint ledger_payload_size_limit check (pg_column_size(payload) <= 2097152)
);

-- Idempotent migration if an older table used owner_id.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ledger_documents'
      and column_name = 'owner_id'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ledger_documents'
      and column_name = 'user_id'
  ) then
    alter table public.ledger_documents rename column owner_id to user_id;
  end if;
end $$;

alter table public.ledger_documents
  add column if not exists schema_version integer not null default 3;

alter table public.ledger_documents drop constraint if exists ledger_payload_is_object;
alter table public.ledger_documents
  add constraint ledger_payload_is_object check (jsonb_typeof(payload) = 'object');

alter table public.ledger_documents drop constraint if exists ledger_schema_version_valid;
alter table public.ledger_documents
  add constraint ledger_schema_version_valid check (schema_version >= 1);

alter table public.ledger_documents drop constraint if exists ledger_payload_size_limit;
alter table public.ledger_documents
  add constraint ledger_payload_size_limit check (pg_column_size(payload) <= 2097152);

-- Keep updated_at current automatically on server writes.
create or replace function public.set_ledger_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at is null then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ledger_documents_updated_at on public.ledger_documents;
create trigger trg_ledger_documents_updated_at
  before insert or update on public.ledger_documents
  for each row execute function public.set_ledger_updated_at();

-- Enable strict Row Level Security (RLS).
alter table public.ledger_documents enable row level security;

-- Drop legacy policies if present.
drop policy if exists "Owners can read their ledger" on public.ledger_documents;
drop policy if exists "Owners can create their ledger" on public.ledger_documents;
drop policy if exists "Owners can update their ledger" on public.ledger_documents;
drop policy if exists "Owners can delete their ledger" on public.ledger_documents;

drop policy if exists "Users can select their own ledger" on public.ledger_documents;
create policy "Users can select their own ledger"
  on public.ledger_documents for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own ledger" on public.ledger_documents;
create policy "Users can insert their own ledger"
  on public.ledger_documents for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own ledger" on public.ledger_documents;
create policy "Users can update their own ledger"
  on public.ledger_documents for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own ledger" on public.ledger_documents;
create policy "Users can delete their own ledger"
  on public.ledger_documents for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Lock down table privileges strictly to authenticated users.
revoke all on public.ledger_documents from public, anon, authenticated;
grant select, insert, update, delete on public.ledger_documents to authenticated;
