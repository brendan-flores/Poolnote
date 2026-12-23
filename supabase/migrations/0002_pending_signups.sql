-- Poolnote deferred signup: pending_signups + signup_rate_limits
-- No auth.users row is created until OTP verification succeeds and the
-- user submits /auth/complete-signup. All access is via SECURITY DEFINER
-- functions granted to service_role only; RLS enabled with zero policies.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.pending_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email))),
  otp_hash text,
  otp_expires_at timestamptz,
  attempt_count integer not null default 0,
  send_count integer not null default 0,
  window_started_at timestamptz not null default now(),
  last_sent_at timestamptz,
  verified_at timestamptz,
  verification_token_hash text unique,
  verification_expires_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.signup_rate_limits (
  key_hash text primary key,
  request_count integer not null default 0,
  window_started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RLS: enabled, no policies, no grants to public/anon/authenticated.
-- service_role bypasses RLS and keeps its default table grants.
-- ---------------------------------------------------------------------------

alter table public.pending_signups enable row level security;
alter table public.signup_rate_limits enable row level security;

revoke all on public.pending_signups from public, anon, authenticated;
revoke all on public.signup_rate_limits from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Case-insensitive existence check against auth.users without listUsers().
create or replace function public.auth_user_exists_by_email(p_email text)
returns boolean
language sql
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1 from auth.users
    where lower(email) = lower(btrim(coalesce(p_email, '')))
  );
$$;

revoke all on function public.auth_user_exists_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_exists_by_email(text) to service_role;

-- Atomically consume one OTP attempt: increments attempt_count and returns
-- the row only when the OTP is still usable (unconsumed, unverified,
-- unexpired, under the attempt cap). Prevents parallel brute-force races.
create or replace function public.consume_signup_otp_attempt(p_email text)
returns table(id uuid, otp_hash text, attempt_count integer)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  return query
  update public.pending_signups ps
  set attempt_count = ps.attempt_count + 1,
      updated_at = now()
  where ps.email = lower(btrim(p_email))
    and ps.consumed_at is null
    and ps.verified_at is null
    and ps.otp_expires_at is not null
    and ps.otp_expires_at > now()
    and ps.attempt_count < 5
  returning ps.id, ps.otp_hash, ps.attempt_count;
end;
$$;

revoke all on function public.consume_signup_otp_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_signup_otp_attempt(text) to service_role;

-- Atomically claim a verified signup ticket: marks consumed_at so the
-- completion step can run exactly once per verified OTP.
create or replace function public.claim_signup_verification_ticket(p_token_hash text)
returns table(id uuid, email text)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  return query
  update public.pending_signups ps
  set consumed_at = now(),
      updated_at = now()
  where ps.verification_token_hash = p_token_hash
    and ps.verified_at is not null
    and ps.consumed_at is null
    and ps.verification_expires_at is not null
    and ps.verification_expires_at > now()
  returning ps.id, ps.email;
end;
$$;

revoke all on function public.claim_signup_verification_ticket(text) from public, anon, authenticated;
grant execute on function public.claim_signup_verification_ticket(text) to service_role;

-- Atomic fixed-window rate limiter. Returns true when the request is
-- allowed (count <= max), false when the window is exhausted.
create or replace function public.claim_signup_rate_limit(
  p_key_hash text,
  p_max_requests integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_count integer;
begin
  insert into public.signup_rate_limits (key_hash, request_count, window_started_at, updated_at)
  values (p_key_hash, 1, now(), now())
  on conflict (key_hash) do update
  set request_count = case
        when signup_rate_limits.window_started_at
             + make_interval(secs => p_window_seconds) <= now()
        then 1
        else signup_rate_limits.request_count + 1
      end,
      window_started_at = case
        when signup_rate_limits.window_started_at
             + make_interval(secs => p_window_seconds) <= now()
        then now()
        else signup_rate_limits.window_started_at
      end,
      updated_at = now()
  returning request_count into v_count;

  return v_count <= p_max_requests;
end;
$$;

revoke all on function public.claim_signup_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_signup_rate_limit(text, integer, integer) to service_role;

-- Remove rows that are stale well past their expiry/consumption horizon,
-- plus expired rate-limit windows. Called best-effort on each OTP request.
create or replace function public.purge_expired_pending_signups()
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  delete from public.pending_signups
  where (otp_expires_at is not null and otp_expires_at < now() - interval '24 hours')
     or (verification_expires_at is not null and verification_expires_at < now() - interval '24 hours')
     or (consumed_at is not null and consumed_at < now() - interval '24 hours')
     or (verified_at is null
         and consumed_at is null
         and otp_expires_at is null
         and created_at < now() - interval '24 hours');

  delete from public.signup_rate_limits
  where window_started_at < now() - interval '24 hours';
end;
$$;

revoke all on function public.purge_expired_pending_signups() from public, anon, authenticated;
grant execute on function public.purge_expired_pending_signups() to service_role;
