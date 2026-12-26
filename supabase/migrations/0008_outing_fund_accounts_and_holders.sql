-- ---------------------------------------------------------------------------
-- Phase 3: per-outing fund accounts + contribution money holders
--
-- outing_fund_accounts: bank/e-wallet accounts tracked per outing, each
-- optionally linked to an outing member (holder_member_id) or a free-text
-- holder name (holder_name). contributions gain fund_account_id,
-- holder_member_id and holder_name so each pooled contribution knows who
-- received the money and where it is stored.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Table: public.outing_fund_accounts
-- ---------------------------------------------------------------------------

create table if not exists public.outing_fund_accounts (
  id uuid primary key default gen_random_uuid(),
  outing_id uuid not null references public.outings(id) on delete cascade,
  account_label text not null
    check (char_length(btrim(account_label)) between 1 and 80),
  holder_member_id uuid null,
  holder_name text null
    check (holder_name is null or char_length(btrim(holder_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (id, outing_id),
  check (not (holder_member_id is not null and holder_name is not null)),
  foreign key (holder_member_id, outing_id)
    references public.outing_members(id, outing_id) on delete restrict
);

-- Case-insensitive dedupe per outing on (label, holder_member_id, holder_name).
create unique index if not exists outing_fund_accounts_dedupe_uidx
  on public.outing_fund_accounts (
    outing_id,
    lower(btrim(account_label)),
    coalesce(holder_member_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(btrim(coalesce(holder_name, '')))
  );

create index if not exists outing_fund_accounts_outing_id_idx
  on public.outing_fund_accounts (outing_id);

create index if not exists outing_fund_accounts_holder_member_idx
  on public.outing_fund_accounts (holder_member_id)
  where holder_member_id is not null;

-- Keep outings.updated_at fresh when accounts change.
drop trigger if exists trg_outing_fund_accounts_touch on public.outing_fund_accounts;
create trigger trg_outing_fund_accounts_touch
  after insert or update or delete on public.outing_fund_accounts
  for each row execute function public.touch_outing_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: view = owner or member; write = owner only (same helpers as 0007,
-- SECURITY DEFINER so no recursion).
-- ---------------------------------------------------------------------------

alter table public.outing_fund_accounts enable row level security;
revoke all on table public.outing_fund_accounts from public, anon;
grant select, insert, update, delete on table public.outing_fund_accounts to authenticated;

drop policy if exists outing_fund_accounts_select_member_or_owner on public.outing_fund_accounts;
create policy outing_fund_accounts_select_member_or_owner on public.outing_fund_accounts
  for select to authenticated
  using (public.can_view_outing(outing_id));

drop policy if exists outing_fund_accounts_insert_owner on public.outing_fund_accounts;
create policy outing_fund_accounts_insert_owner on public.outing_fund_accounts
  for insert to authenticated
  with check (public.is_outing_owner(outing_id));

drop policy if exists outing_fund_accounts_update_owner on public.outing_fund_accounts;
create policy outing_fund_accounts_update_owner on public.outing_fund_accounts
  for update to authenticated
  using (public.is_outing_owner(outing_id))
  with check (public.is_outing_owner(outing_id));

drop policy if exists outing_fund_accounts_delete_owner on public.outing_fund_accounts;
create policy outing_fund_accounts_delete_owner on public.outing_fund_accounts
  for delete to authenticated
  using (public.is_outing_owner(outing_id));

-- ---------------------------------------------------------------------------
-- contributions: fund account + money holder links (additive, nullable)
-- ---------------------------------------------------------------------------

alter table public.contributions
  add column if not exists fund_account_id uuid null,
  add column if not exists holder_member_id uuid null,
  add column if not exists holder_name text null
    check (holder_name is null or char_length(btrim(holder_name)) between 1 and 80);

-- Composite FKs guarantee the referenced account/member belongs to the same
-- outing. Idempotent via pg_constraint lookup.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'contributions_fund_account_fkey'
      and conrelid = 'public.contributions'::regclass
  ) then
    alter table public.contributions
      add constraint contributions_fund_account_fkey
      foreign key (fund_account_id, outing_id)
      references public.outing_fund_accounts(id, outing_id)
      on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'contributions_holder_member_fkey'
      and conrelid = 'public.contributions'::regclass
  ) then
    alter table public.contributions
      add constraint contributions_holder_member_fkey
      foreign key (holder_member_id, outing_id)
      references public.outing_members(id, outing_id)
      on delete restrict;
  end if;
end $$;

-- A contribution may link a member holder OR a free-text holder name, never
-- both. App code already clears holder_name when holder_member_id is set;
-- this constraint enforces the invariant at the row level too.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'contributions_holder_exclusive_check'
      and conrelid = 'public.contributions'::regclass
  ) then
    alter table public.contributions
      add constraint contributions_holder_exclusive_check
      check (not (holder_member_id is not null and holder_name is not null));
  end if;
end $$;

create index if not exists idx_contributions_fund_account
  on public.contributions (fund_account_id)
  where fund_account_id is not null;

create index if not exists idx_contributions_holder_member
  on public.contributions (holder_member_id)
  where holder_member_id is not null;

-- ---------------------------------------------------------------------------
-- RPC: delete_outing_safe — fund accounts must go before contributions
-- (composite FK restrict) and outing_members.
-- ---------------------------------------------------------------------------

create or replace function public.delete_outing_safe(p_outing_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  delete from public.expense_splits where outing_id = p_outing_id;
  delete from public.expenses where outing_id = p_outing_id;
  delete from public.contribution_coverages where outing_id = p_outing_id;
  delete from public.contributions where outing_id = p_outing_id;
  delete from public.outing_fund_accounts where outing_id = p_outing_id;
  delete from public.outing_members where outing_id = p_outing_id;
  delete from public.outings where id = p_outing_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: public read-only snapshot by share token (SECURITY DEFINER)
-- Same shape as 0007 — still NO owner_id / settled_at / outing_members.user_id —
-- plus fund_accounts and holder/account fields on contributions.
-- ---------------------------------------------------------------------------

create or replace function public.get_public_outing_by_token(p_share_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_outing public.outings%rowtype;
begin
  if p_share_token is null or char_length(p_share_token) < 16 then
    return null;
  end if;

  select * into v_outing
  from public.outings
  where share_token = p_share_token;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'outing', jsonb_build_object(
      'id', v_outing.id,
      'title', v_outing.title,
      'description', v_outing.description,
      'currency_code', v_outing.currency_code,
      'currency_symbol', v_outing.currency_symbol,
      'share_token', v_outing.share_token,
      'is_archived', v_outing.is_archived,
      'created_at', v_outing.created_at,
      'updated_at', v_outing.updated_at
    ),
    'members', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'outing_id', m.outing_id,
          'name', m.name,
          'sort_order', m.sort_order,
          'created_at', m.created_at,
          'is_guest', (m.user_id is null)
        )
        order by m.sort_order, m.created_at, m.id
      )
      from public.outing_members m
      where m.outing_id = v_outing.id
    ), '[]'::jsonb),
    'fund_accounts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'account_label', a.account_label,
          'holder_member_id', a.holder_member_id,
          'holder_name', a.holder_name,
          'created_at', a.created_at
        )
        order by a.created_at, a.id
      )
      from public.outing_fund_accounts a
      where a.outing_id = v_outing.id
    ), '[]'::jsonb),
    'contributions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'outing_id', c.outing_id,
          'member_id', c.member_id,
          'amount_cents', c.amount_cents,
          'payment_method', c.payment_method,
          'destination', c.destination,
          'note', c.note,
          'contributed_at', c.contributed_at,
          'created_at', c.created_at,
          'fund_account_id', c.fund_account_id,
          'holder_member_id', c.holder_member_id,
          'holder_name', c.holder_name
        )
        order by c.contributed_at desc, c.created_at desc
      )
      from public.contributions c
      where c.outing_id = v_outing.id
    ), '[]'::jsonb),
    'contribution_coverages', coalesce((
      select jsonb_agg(to_jsonb(cc) order by cc.covered_at desc, cc.created_at desc)
      from public.contribution_coverages cc
      where cc.outing_id = v_outing.id
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.spent_at desc, e.created_at desc)
      from public.expenses e
      where e.outing_id = v_outing.id
    ), '[]'::jsonb),
    'expense_splits', coalesce((
      select jsonb_agg(to_jsonb(s))
      from public.expense_splits s
      where s.outing_id = v_outing.id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_public_outing_by_token(text) from public;
grant execute on function public.get_public_outing_by_token(text) to anon, authenticated;
