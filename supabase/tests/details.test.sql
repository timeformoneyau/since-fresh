-- Details (migration 008), as an account and an older build that doesn't know
-- the column. Run by run.sh on a fresh copy of the schema. Every check prints
-- "ok   <what>"; the first failure stops the run.

\set ON_ERROR_STOP on
\set o '''00000000-0000-4000-8000-00000000000a'''

create function public._check(ok boolean, what text)
returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if;
  raise warning 'ok   %', what;
end $$;
grant execute on function public._check(boolean, text) to authenticated;

insert into auth.users (id) values (:o);
set role authenticated;
select set_config('request.jwt.claim.sub', :o, false);

insert into public.items
  (id, user_id, name, category, last_done_date, history, created_at, updated_at, details)
values ('filter', :o, 'Air filter', 'Household', '2026-10-25', '[]', now(), now(), '400 x 600 mm');
select _check((select details = '400 x 600 mm' from public.items where id = 'filter'), 'details are saved');

do $$
declare h text; c text;
begin
  update public.items set details = repeat('x', 5001) where id = 'filter';
  perform _check(false, 'details over 5000 characters are refused');
exception when others then
  get stacked diagnostics h = pg_exception_hint, c = returned_sqlstate;
  perform _check(c = 'SN009' and h = 'since_item_details_too_long',
    'details over 5000 characters are refused with their own code and hint');
end $$;
update public.items set details = repeat('é', 5000) where id = 'filter';
select _check((select char_length(details) = 5000 from public.items where id = 'filter'), 'exactly 5000 is fine');

-- Exactly the columns an older build upserts
insert into public.items (id, user_id, name, category, last_done_date, history, repeat_value, repeat_unit, created_at, updated_at)
  values ('filter', :o, 'Air filter (old build)', 'Household', '2026-11-01', '[]', 1, 'years', now(), now())
  on conflict (user_id, id) do update set name = excluded.name, last_done_date = excluded.last_done_date;
select _check((select name = 'Air filter (old build)' and details is not null from public.items where id = 'filter'),
  'an older build''s upsert keeps the details');
update public.items set details = null where id = 'filter';
select _check((select details is null from public.items where id = 'filter'), 'details can be cleared');
