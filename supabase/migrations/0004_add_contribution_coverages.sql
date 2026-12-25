-- Poolnote: contribution coverages (member covers another member's pot share)
-- Tracks member-to-member debts that are already inside the Central Pot:
-- covered amounts count toward the covered_for member's contribution credit
-- and the pot total, while repaid_at tracks whether the covered_by member
-- has been repaid. Follows 0001_initial_schema.sql conventions.

create table if not exists public.contribution_coverages (
  id uuid primary key default gen_random_uuid(),
  outing_id uuid not null references public.outings(id) on delete cascade,
  covered_by_member_id uuid not null,
  covered_for_member_id uuid not null,
  amount_cents integer not null check (amount_cents > 0),
  payment_method text not null
    check (payment_method in ('GCash','Maya','Cash','Bank Transfer','Other')),
  note text check (note is null or char_length(note) <= 200),
  covered_at date not null default current_date,
  repaid_at timestamptz,
  created_at timestamptz not null default now(),
  check (covered_by_member_id <> covered_for_member_id),
  foreign key (covered_by_member_id, outing_id)
    references public.outing_members(id, outing_id) on delete restrict,
  foreign key (covered_for_member_id, outing_id)
    references public.outing_members(id, outing_id) on delete restrict
);

create index if not exists idx_contribution_coverages_outing_id
  on public.contribution_coverages (outing_id);
create index if not exists idx_contribution_coverages_covered_by
  on public.contribution_coverages (outing_id, covered_by_member_id);
create index if not exists idx_contribution_coverages_covered_for
  on public.contribution_coverages (outing_id, covered_for_member_id);

-- ---------------------------------------------------------------------------
-- updated_at trigger (same function used by contributions in 0001)
-- ---------------------------------------------------------------------------

create or replace trigger trg_contribution_coverages_touch
  after insert or update or delete on public.contribution_coverages
  for each row execute function public.touch_outing_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security (same pattern as 0001)
-- ---------------------------------------------------------------------------

alter table public.contribution_coverages enable row level security;

revoke all on table public.contribution_coverages from anon;

grant select, insert, update, delete on table public.contribution_coverages to authenticated;

drop policy if exists contribution_coverages_owner_all on public.contribution_coverages;
create policy contribution_coverages_owner_all on public.contribution_coverages
  for all to authenticated
  using (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()))
  with check (exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid()));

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
  delete from public.contribution_coverages where outing_id = p_outing_id;
  delete from public.contributions where outing_id = p_outing_id;
  delete from public.outing_members where outing_id = p_outing_id;
  delete from public.outings where id = p_outing_id;
end;
$$;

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
