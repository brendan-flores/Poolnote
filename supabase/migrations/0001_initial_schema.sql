-- Poolnote v1 initial schema
-- Tables, constraints, indexes, triggers, RLS, and RPCs per spec.md §6.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.outings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text check (description is null or char_length(description) <= 300),
  currency_code text not null default 'PHP'
    check (currency_code in ('PHP','USD','EUR','JPY','SGD','KRW','AUD')),
  currency_symbol text not null default '₱',
  share_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.outing_members (
  id uuid primary key default gen_random_uuid(),
  outing_id uuid not null references public.outings(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 50),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, outing_id)
);

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  outing_id uuid not null references public.outings(id) on delete cascade,
  member_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  payment_method text not null default 'Cash'
    check (payment_method in ('GCash','Maya','Cash','Bank Transfer','Other')),
  note text check (note is null or char_length(note) <= 200),
  contributed_at date not null default current_date,
  created_at timestamptz not null default now(),
  foreign key (member_id, outing_id)
    references public.outing_members(id, outing_id) on delete restrict
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  outing_id uuid not null references public.outings(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  category text not null default 'General'
    check (category in ('Food & Drinks','Transport','Accommodation','Activities','Supplies','General','Other')),
  amount_cents bigint not null check (amount_cents > 0),
  paid_by_member_id uuid,
  split_type text not null check (split_type in ('equal','selected','custom')),
  note text check (note is null or char_length(note) <= 200),
  spent_at date not null default current_date,
  created_at timestamptz not null default now(),
  unique (id, outing_id),
  foreign key (paid_by_member_id, outing_id)
    references public.outing_members(id, outing_id) on delete restrict
);

create table if not exists public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  outing_id uuid not null references public.outings(id) on delete cascade,
  expense_id uuid not null,
  member_id uuid not null,
  share_cents bigint not null check (share_cents >= 0),
  unique (expense_id, member_id),
  foreign key (expense_id, outing_id)
    references public.expenses(id, outing_id) on delete cascade,
  foreign key (member_id, outing_id)
    references public.outing_members(id, outing_id) on delete restrict
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists idx_outings_owner on public.outings (owner_id, is_archived, updated_at desc);
create index if not exists idx_outing_members_outing on public.outing_members (outing_id, sort_order);
create index if not exists idx_contributions_outing on public.contributions (outing_id, contributed_at desc);
create index if not exists idx_contributions_member on public.contributions (member_id);
create index if not exists idx_expenses_outing on public.expenses (outing_id, spent_at desc);
create index if not exists idx_expenses_paid_by on public.expenses (paid_by_member_id);
create index if not exists idx_expense_splits_expense on public.expense_splits (expense_id);
create index if not exists idx_expense_splits_member on public.expense_splits (member_id);

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------

create or replace function public.touch_outing_updated_at()
returns trigger
language plpgsql
as $$
begin
  update public.outings set updated_at = now() where id = coalesce(new.outing_id, old.outing_id, new.id, old.id);
  return coalesce(new, old);
end;
$$;

create or replace trigger trg_outings_touch
  before update on public.outings
  for each row execute function public.touch_outing_updated_at();

create or replace trigger trg_outing_members_touch
  after insert or update or delete on public.outing_members
  for each row execute function public.touch_outing_updated_at();

create or replace trigger trg_contributions_touch
  after insert or update or delete on public.contributions
  for each row execute function public.touch_outing_updated_at();

create or replace trigger trg_expenses_touch
  after insert or update or delete on public.expenses
  for each row execute function public.touch_outing_updated_at();

create or replace trigger trg_expense_splits_touch
  after insert or update or delete on public.expense_splits
  for each row execute function public.touch_outing_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.outings enable row level security;
alter table public.outing_members enable row level security;
alter table public.contributions enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;

revoke all on table public.outings from anon;
revoke all on table public.outing_members from anon;
revoke all on table public.contributions from anon;
revoke all on table public.expenses from anon;
revoke all on table public.expense_splits from anon;

drop policy if exists outings_owner_all on public.outings;
create policy outings_owner_all on public.outings
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists outing_members_owner_all on public.outing_members;
create policy outing_members_owner_all on public.outing_members
  for all to authenticated
  using (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()))
  with check (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()));

drop policy if exists contributions_owner_all on public.contributions;
create policy contributions_owner_all on public.contributions
  for all to authenticated
  using (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()))
  with check (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()));

drop policy if exists expenses_owner_all on public.expenses;
create policy expenses_owner_all on public.expenses
  for all to authenticated
  using (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()))
  with check (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()));

drop policy if exists expense_splits_owner_all on public.expense_splits;
create policy expense_splits_owner_all on public.expense_splits
  for all to authenticated
  using (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()))
  with check (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- RPC: public read-only snapshot by share token (SECURITY DEFINER)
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
      select jsonb_agg(to_jsonb(m) order by m.sort_order, m.created_at, m.id)
      from public.outing_members m
      where m.outing_id = v_outing.id
    ), '[]'::jsonb),
    'contributions', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.contributed_at desc, c.created_at desc)
      from public.contributions c
      where c.outing_id = v_outing.id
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

-- ---------------------------------------------------------------------------
-- RPC: create outing with optional starting members (SECURITY INVOKER)
-- ---------------------------------------------------------------------------

create or replace function public.create_outing_with_members(
  p_title text,
  p_description text,
  p_currency_code text,
  p_currency_symbol text,
  p_member_names text[] default null
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_outing_id uuid;
  v_name text;
  v_idx integer := 0;
begin
  insert into public.outings (owner_id, title, description, currency_code, currency_symbol)
  values (auth.uid(), btrim(p_title), nullif(btrim(coalesce(p_description, '')), ''), p_currency_code, p_currency_symbol)
  returning id into v_outing_id;

  if p_member_names is not null then
    foreach v_name in array p_member_names loop
      v_name := btrim(v_name);
      if char_length(v_name) between 1 and 50 then
        insert into public.outing_members (outing_id, name, sort_order)
        values (v_outing_id, v_name, v_idx);
        v_idx := v_idx + 1;
      end if;
    end loop;
  end if;

  return v_outing_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: save expense + splits atomically (SECURITY INVOKER)
-- ---------------------------------------------------------------------------

create or replace function public.save_expense_with_splits(
  p_outing_id uuid,
  p_expense_id uuid default null,
  p_title text default null,
  p_category text default 'General',
  p_amount_cents bigint default null,
  p_paid_by_member_id uuid default null,
  p_split_type text default 'equal',
  p_note text default null,
  p_spent_at date default current_date,
  p_splits jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_expense_id uuid;
  v_split record;
  v_sum bigint := 0;
  v_count integer := 0;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Invalid expense amount';
  end if;

  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'Expense must have at least one split';
  end if;

  -- Validate uniqueness, non-negative shares, and total
  for v_split in
    select (s->>'member_id')::uuid as member_id, (s->>'share_cents')::bigint as share_cents
    from jsonb_array_elements(p_splits) as s
  loop
    if v_split.share_cents is null or v_split.share_cents < 0 then
      raise exception 'Split shares must be non-negative';
    end if;
    v_sum := v_sum + v_split.share_cents;
    v_count := v_count + 1;
  end loop;

  if v_count <> (select count(distinct (s->>'member_id')::uuid) from jsonb_array_elements(p_splits) as s) then
    raise exception 'Duplicate member in splits';
  end if;

  if v_sum <> p_amount_cents then
    raise exception 'Split total (%) does not equal expense amount (%)', v_sum, p_amount_cents;
  end if;

  if p_expense_id is null then
    insert into public.expenses (
      outing_id, title, category, amount_cents, paid_by_member_id,
      split_type, note, spent_at
    ) values (
      p_outing_id, btrim(p_title), p_category, p_amount_cents, p_paid_by_member_id,
      p_split_type, nullif(btrim(coalesce(p_note, '')), ''), p_spent_at
    )
    returning id into v_expense_id;
  else
    update public.expenses
    set title = btrim(p_title),
        category = p_category,
        amount_cents = p_amount_cents,
        paid_by_member_id = p_paid_by_member_id,
        split_type = p_split_type,
        note = nullif(btrim(coalesce(p_note, '')), ''),
        spent_at = p_spent_at
    where id = p_expense_id and outing_id = p_outing_id
    returning id into v_expense_id;

    if v_expense_id is null then
      raise exception 'Expense not found';
    end if;

    delete from public.expense_splits where expense_id = v_expense_id;
  end if;

  insert into public.expense_splits (outing_id, expense_id, member_id, share_cents)
  select p_outing_id, v_expense_id, (s->>'member_id')::uuid, (s->>'share_cents')::bigint
  from jsonb_array_elements(p_splits) as s;

  return v_expense_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: safe outing deletion in child-first order (SECURITY INVOKER)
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
  delete from public.contributions where outing_id = p_outing_id;
  delete from public.outing_members where outing_id = p_outing_id;
  delete from public.outings where id = p_outing_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: regenerate share token (SECURITY INVOKER)
-- ---------------------------------------------------------------------------

create or replace function public.regenerate_outing_share_token(p_outing_id uuid)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_token text;
begin
  update public.outings
  set share_token = encode(extensions.gen_random_bytes(16), 'hex')
  where id = p_outing_id
  returning share_token into v_token;

  if v_token is null then
    raise exception 'Outing not found';
  end if;

  return v_token;
end;
$$;
