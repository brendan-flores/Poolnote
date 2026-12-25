-- Poolnote: manual settlement flag on outings (Option B)
-- Nullable settled_at: non-null = manually marked settled by the owner.
-- Kept owner-only: get_public_outing_by_token uses an explicit column list
-- and is intentionally not updated, so this column is never exposed publicly.
-- outings_owner_all (FOR ALL, auth.uid() = owner_id) already covers new columns.

alter table public.outings
  add column if not exists settled_at timestamptz;
