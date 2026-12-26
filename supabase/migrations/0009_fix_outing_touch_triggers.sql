-- Fix broken outing touch triggers:
-- 1) `public.outings` has no `outing_id` column and must not run an UPDATE inside BEFORE UPDATE.
-- 2) Child-table triggers must branch on TG_OP so INSERT/DELETE never read unassigned OLD/NEW records.

create or replace function public.set_outings_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$ begin new.updated_at := now(); return new; end; $$;

drop trigger if exists trg_outings_touch on public.outings;
create trigger trg_outings_touch
  before update on public.outings
  for each row execute function public.set_outings_updated_at();

create or replace function public.touch_outing_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$ declare v_outing_id uuid; begin if tg_op = 'DELETE' then v_outing_id := old.outing_id; elsif tg_op = 'INSERT' then v_outing_id := new.outing_id; else v_outing_id := coalesce(new.outing_id, old.outing_id); end if;    if v_outing_id is not null then update public.outings set updated_at = now() where id = v_outing_id; end if;    if tg_op = 'DELETE' then return old; end if; return new; end; $$;
