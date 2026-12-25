-- Allow free-form contribution payment methods and track where funds are held.
-- contribution_coverages intentionally keeps its legacy 5-value payment_method CHECK.

alter table public.contributions
  add column if not exists destination text;

do $$
declare
  con record;
begin
  for con in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'contributions'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%payment_method%'
  loop
    execute format('alter table public.contributions drop constraint if exists %I', con.conname);
  end loop;
end $$;

alter table public.contributions
  drop constraint if exists contributions_payment_method_length;
alter table public.contributions
  add constraint contributions_payment_method_length
  check (char_length(btrim(payment_method)) between 1 and 80);

alter table public.contributions
  drop constraint if exists contributions_destination_length;
alter table public.contributions
  add constraint contributions_destination_length
  check (destination is null or char_length(btrim(destination)) between 1 and 80);
