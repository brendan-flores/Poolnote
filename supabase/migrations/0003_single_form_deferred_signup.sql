-- Poolnote single-form deferred signup
-- /signup now collects full_name + password up front. The password is stored
-- only as AES-256-GCM ciphertext (password_ciphertext) bound to the email via
-- AAD; the plaintext never touches the database, cookies, or web storage.
-- OTP verification atomically claims the row and creates the auth.users row
-- in one step, so the ticket-claim function and ticket columns are removed.

-- ---------------------------------------------------------------------------
-- Schema changes
-- ---------------------------------------------------------------------------

alter table public.pending_signups
  add column if not exists full_name text;

alter table public.pending_signups
  add column if not exists password_ciphertext text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'pending_signups_full_name_len'
      and conrelid = 'public.pending_signups'::regclass
  ) then
    alter table public.pending_signups
      add constraint pending_signups_full_name_len
      check (full_name is null or char_length(full_name) <= 100);
  end if;
end $$;

alter table public.pending_signups
  drop column if exists verification_token_hash;

alter table public.pending_signups
  drop column if exists verification_expires_at;

-- The OTP verify step now creates the account directly; the intermediate
-- "verified ticket" claim is no longer needed.
drop function if exists public.claim_signup_verification_ticket(text);

-- ---------------------------------------------------------------------------
-- Purge: scrub credentials as soon as a row is verified/consumed/expired,
-- then delete rows that are stale well past their horizon.
-- ---------------------------------------------------------------------------

create or replace function public.purge_expired_pending_signups()
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  -- Immediately scrub credentials once the OTP is expired, verified, or
  -- consumed — only when at least one credential column is still populated.
  update public.pending_signups
  set password_ciphertext = null,
      full_name = null,
      otp_hash = null
  where (password_ciphertext is not null
         or full_name is not null
         or otp_hash is not null)
    and ((otp_expires_at is not null and otp_expires_at <= now())
         or verified_at is not null
         or consumed_at is not null);

  delete from public.pending_signups
  where (otp_expires_at is not null and otp_expires_at < now() - interval '24 hours')
     or (consumed_at is not null and consumed_at < now() - interval '24 hours')
     or (otp_hash is null
         and password_ciphertext is null
         and updated_at < now() - interval '24 hours');

  delete from public.signup_rate_limits
  where window_started_at < now() - interval '24 hours';
end;
$$;

revoke all on function public.purge_expired_pending_signups() from public, anon, authenticated;
grant execute on function public.purge_expired_pending_signups() to service_role;

-- RLS stays enabled with zero policies; re-assert revokes for safety.
alter table public.pending_signups enable row level security;
alter table public.signup_rate_limits enable row level security;

revoke all on public.pending_signups from public, anon, authenticated;
revoke all on public.signup_rate_limits from public, anon, authenticated;
