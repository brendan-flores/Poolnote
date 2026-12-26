-- Poolnote: user profiles + usernames
-- Adds public.profiles (id -> auth.users), a SECURITY DEFINER trigger that
-- mirrors auth.users signups into profiles, username login/search RPCs, and
-- owner-scoped RLS. profiles intentionally stores ONLY id, username,
-- full_name, and timestamps — no email or other sensitive fields.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text check (username is null or username ~ '^[a-z0-9_]{3,24}$'),
  full_name text check (full_name is null or char_length(btrim(full_name)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username))
  where username is not null;

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------

create or replace function public.touch_profile_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch
  before update on public.profiles
  for each row execute function public.touch_profile_updated_at();

-- ---------------------------------------------------------------------------
-- auth.users -> profiles mirror trigger
-- ---------------------------------------------------------------------------
-- Pulls full_name/username out of raw_user_meta_data (Supabase signUp options
-- and updateUser metadata). A non-null username that collides raises a unique
-- violation on purpose — do not silently swallow it.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_full_name text;
  v_username text;
begin
  v_full_name := left(
    nullif(btrim(coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      ''
    )), ''),
    100
  );
  v_username := nullif(
    lower(ltrim(btrim(coalesce(new.raw_user_meta_data->>'username', '')), '@')),
    ''
  );

  insert into public.profiles (id, full_name, username)
  values (new.id, v_full_name, v_username)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- Backfill existing auth.users into profiles (username = null; full_name
-- from raw_user_meta_data when present).
-- ---------------------------------------------------------------------------

insert into public.profiles (id, full_name, username)
select
  u.id,
  left(nullif(btrim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')), ''), 100),
  null
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security & grants
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

revoke all on table public.profiles from public, anon;

grant select, insert, update on table public.profiles to authenticated;

drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles
  for select to authenticated
  using (true);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- RPC: resolve a username to an account email (service_role only)
-- Used by /api/auth/login — the resolved email is never returned to clients.
-- ---------------------------------------------------------------------------

create or replace function public.get_login_email_by_username(p_username text)
returns text
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_username text;
  v_email text;
begin
  v_username := lower(ltrim(btrim(coalesce(p_username, '')), '@'));
  if v_username = '' then
    return null;
  end if;

  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = v_username
  limit 1;

  return v_email;
end;
$$;

revoke all on function public.get_login_email_by_username(text) from public, anon, authenticated;
grant execute on function public.get_login_email_by_username(text) to service_role;

-- ---------------------------------------------------------------------------
-- RPC: username availability check (callable by anon + authenticated)
-- ---------------------------------------------------------------------------

create or replace function public.is_username_available(
  p_username text,
  p_exclude_user_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text;
begin
  v_username := lower(ltrim(btrim(coalesce(p_username, '')), '@'));
  if v_username !~ '^[a-z0-9_]{3,24}$' then
    return false;
  end if;

  return not exists (
    select 1
    from public.profiles p
    where lower(p.username) = v_username
      and (p_exclude_user_id is null or p.id <> p_exclude_user_id)
  );
end;
$$;

revoke all on function public.is_username_available(text, uuid) from public;
grant execute on function public.is_username_available(text, uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RPC: member search for future member-picker UIs (authenticated only)
-- ---------------------------------------------------------------------------

create or replace function public.search_poolnote_users(
  p_query text,
  p_limit integer default 8
)
returns table (id uuid, username text, full_name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_query text;
  v_limit integer;
begin
  if auth.uid() is null then
    return;
  end if;

  v_query := lower(ltrim(btrim(coalesce(p_query, '')), '@'));
  if v_query = '' then
    return;
  end if;

  v_limit := least(greatest(coalesce(p_limit, 8), 1), 20);

  return query
  select p.id, p.username, p.full_name
  from public.profiles p
  where p.username is not null
    and (
      p.username ilike '%' || v_query || '%'
      or coalesce(p.full_name, '') ilike '%' || v_query || '%'
    )
  order by
    case when p.username ilike v_query || '%' then 0 else 1 end,
    p.username asc
  limit v_limit;
end;
$$;

revoke all on function public.search_poolnote_users(text, integer) from public, anon;
grant execute on function public.search_poolnote_users(text, integer) to authenticated;
