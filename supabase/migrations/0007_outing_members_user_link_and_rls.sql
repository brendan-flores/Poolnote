-- Poolnote: registered members on outings + member/owner RLS
-- Links outing_members to public.profiles (Phase 1), splits owner-only RLS
-- into owner-write / member-read policies via SECURITY DEFINER helpers
-- (avoids infinite RLS recursion), adds create_outing_with_member_entries,
-- and extends get_public_outing_by_token with is_guest (still no user_id,
-- owner_id, or settled_at exposure).

-- ---------------------------------------------------------------------------
-- outing_members.user_id -> profiles
-- ---------------------------------------------------------------------------

alter table public.outing_members
  add column if not exists user_id uuid null references public.profiles(id) on delete set null;

create unique index if not exists outing_members_outing_user_uidx
  on public.outing_members (outing_id, user_id)
  where user_id is not null;

create index if not exists outing_members_user_id_idx
  on public.outing_members (user_id)
  where user_id is not null;

-- ---------------------------------------------------------------------------
-- RLS helper functions (SECURITY DEFINER => bypass RLS on outings/
-- outing_members, so policies can call them without infinite recursion)
-- ---------------------------------------------------------------------------

create or replace function public.is_outing_owner(p_outing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.outings o
    where o.id = p_outing_id and o.owner_id = auth.uid()
  );
$$;

create or replace function public.is_outing_member(p_outing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.outing_members m
    where m.outing_id = p_outing_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.can_view_outing(p_outing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_outing_owner(p_outing_id) or public.is_outing_member(p_outing_id);
$$;

revoke all on function public.is_outing_owner(uuid) from public, anon;
revoke all on function public.is_outing_member(uuid) from public, anon;
revoke all on function public.can_view_outing(uuid) from public, anon;
grant execute on function public.is_outing_owner(uuid) to authenticated;
grant execute on function public.is_outing_member(uuid) to authenticated;
grant execute on function public.can_view_outing(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Split owner-only policies into SELECT (owner or member) vs write (owner)
-- ---------------------------------------------------------------------------

-- outings --------------------------------------------------------------------

drop policy if exists outings_owner_all on public.outings;
drop policy if exists outings_select_member_or_owner on public.outings;
drop policy if exists outings_insert_owner on public.outings;
drop policy if exists outings_update_owner on public.outings;
drop policy if exists outings_delete_owner on public.outings;

create policy outings_select_member_or_owner on public.outings
  for select to authenticated
  using (auth.uid() = owner_id or public.is_outing_member(id));

create policy outings_insert_owner on public.outings
  for insert to authenticated
  with check (auth.uid() = owner_id);

create policy outings_update_owner on public.outings
  for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy outings_delete_owner on public.outings
  for delete to authenticated
  using (auth.uid() = owner_id);

-- child tables ---------------------------------------------------------------
-- outing_members, contributions, contribution_coverages, expenses,
-- expense_splits all share the same policy shape.

do $$
declare
  t text;
begin
  foreach t in array array[
    'outing_members',
    'contributions',
    'contribution_coverages',
    'expenses',
    'expense_splits'
  ] loop
    execute format('drop policy if exists %I_owner_all on public.%I', t, t);
    execute format('drop policy if exists %I_select_viewer on public.%I', t, t);
    execute format('drop policy if exists %I_insert_owner on public.%I', t, t);
    execute format('drop policy if exists %I_update_owner on public.%I', t, t);
    execute format('drop policy if exists %I_delete_owner on public.%I', t, t);

    execute format(
      'create policy %I on public.%I for select to authenticated using (public.can_view_outing(outing_id))',
      t || '_select_viewer', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.is_outing_owner(outing_id))',
      t || '_insert_owner', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.is_outing_owner(outing_id)) with check (public.is_outing_owner(outing_id))',
      t || '_update_owner', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_outing_owner(outing_id))',
      t || '_delete_owner', t
    );

    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;

revoke all on table public.outings from anon;
grant select, insert, update, delete on table public.outings to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: create outing with member entries (registered users + guests)
-- SECURITY INVOKER — relies on the RLS policies above. create_outing_with_members
-- is kept for backward compatibility.
-- ---------------------------------------------------------------------------

create or replace function public.create_outing_with_member_entries(
  p_title text,
  p_description text,
  p_currency_code text,
  p_currency_symbol text,
  p_members jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_outing_id uuid;
  v_member jsonb;
  v_name text;
  v_user_id uuid;
  v_idx integer := 0;
  v_seen uuid[] := '{}';
begin
  insert into public.outings (owner_id, title, description, currency_code, currency_symbol)
  values (
    auth.uid(),
    btrim(p_title),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_currency_code,
    p_currency_symbol
  )
  returning id into v_outing_id;

  if p_members is not null and jsonb_typeof(p_members) = 'array' then
    for v_member in select * from jsonb_array_elements(p_members) loop
      v_name := btrim(coalesce(v_member->>'name', ''));
      if char_length(v_name) not between 1 and 50 then
        raise exception 'Member name must be 1-50 characters';
      end if;

      v_user_id := nullif(v_member->>'user_id', '')::uuid;
      if v_user_id is not null then
        if v_user_id = any(v_seen) then
          raise exception 'Duplicate member user in outing';
        end if;
        v_seen := v_seen || v_user_id;
      end if;

      insert into public.outing_members (outing_id, name, user_id, sort_order)
      values (v_outing_id, v_name, v_user_id, v_idx);
      v_idx := v_idx + 1;
    end loop;
  end if;

  return v_outing_id;
end;
$$;

revoke all on function public.create_outing_with_member_entries(text, text, text, text, jsonb) from public, anon;
grant execute on function public.create_outing_with_member_entries(text, text, text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: public read-only snapshot by share token (SECURITY DEFINER)
-- Same shape as before — still NO owner_id / settled_at — but members now
-- expose is_guest instead of the raw user_id UUID.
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
