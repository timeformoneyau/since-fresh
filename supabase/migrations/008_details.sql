-- Migration 008 — Details: a free-text note on the item itself
--
-- RUN ORDER: after 007. Can be run at any time, before or after the build
-- that offers details: until it's run, that build keeps details on the phone
-- and sends them once the column exists. Earlier builds never send
-- items.details, so their writes leave it as it is.
--
-- Additive only. What it adds:
--   - items.details: part sizes, phone numbers, what it cost. null is none.
--   - Over 5000 characters is refused with SN009 (hint
--     since_item_details_too_long), so the app parks the change like the
--     other size limits (006). Checked only when the value is written or
--     changed. The same rule as a constraint behind the trigger.
--   - No change to access rules: details is an item field like name.
--
-- One transaction, safe to re-run: each step checks the current state first.

begin;

alter table public.items
  add column if not exists details text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.items'::regclass and conname = 'items_details_length'
  ) then
    alter table public.items
      add constraint items_details_length
        check (details is null or char_length(details) <= 5000);
  end if;
end $$;

create or replace function public.items_details_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if char_length(new.details) > 5000 and (tg_op = 'INSERT' or new.details is distinct from old.details) then
    raise exception 'Details can be up to 5000 characters.'
      using errcode = 'SN009', hint = 'since_item_details_too_long';
  end if;
  return new;
end;
$$;

drop trigger if exists items_details_before_write on public.items;
create trigger items_details_before_write
  before insert or update on public.items
  for each row execute function public.items_details_before_write();

commit;

-- So the API sees the new column straight away
notify pgrst, 'reload schema';
