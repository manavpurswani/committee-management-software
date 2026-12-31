-- Conference time zones: "today" for attendance and abstentions follows the
-- conference's clock. Run with `supabase test db`. Every row is synthetic.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(6);

insert into organizations (id, name, slug) values ('12000000-0000-0000-0000-0000000000a1', 'Clock Org', 'clock-org');
insert into conferences (id, organization_id, name) values ('22000000-0000-0000-0000-0000000000a1', '12000000-0000-0000-0000-0000000000a1', 'Clock Conference');
insert into committees (id, conference_id, name) values ('32000000-0000-0000-0000-0000000000a1', '22000000-0000-0000-0000-0000000000a1', 'Clock Committee');

select is((select timezone from conferences where id = '22000000-0000-0000-0000-0000000000a1'), 'UTC', 'conferences default to UTC');

select throws_ok(
  $$ update conferences set timezone = 'Mars/Olympus_Mons' where id = '22000000-0000-0000-0000-0000000000a1' $$,
  '22023', null, 'an unknown time zone is refused');

update conferences set timezone = 'Pacific/Kiritimati' where id = '22000000-0000-0000-0000-0000000000a1';
select is(committee_today('32000000-0000-0000-0000-0000000000a1'), (now() at time zone 'Pacific/Kiritimati')::date, 'today follows the conference clock (UTC+14)');
create temp table east as select committee_today('32000000-0000-0000-0000-0000000000a1') as d;

update conferences set timezone = 'Etc/GMT+12' where id = '22000000-0000-0000-0000-0000000000a1';
select is(committee_today('32000000-0000-0000-0000-0000000000a1'), (now() at time zone 'Etc/GMT+12')::date, 'today follows the conference clock (UTC-12)');
-- 26 hours apart, so the two are never the same date.
select isnt((select d from east), committee_today('32000000-0000-0000-0000-0000000000a1'), 'the date changes with the time zone');

select ok(not has_function_privilege('anon', 'committee_today(uuid)', 'execute') and not has_function_privilege('authenticated', 'committee_today(uuid)', 'execute'), 'committee_today is not on the API');

select * from finish();
rollback;
