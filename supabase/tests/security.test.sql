-- Security pass: profile columns, sign-in address, links. Run with
-- `supabase test db`. Every row is synthetic.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(10);

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.act_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on function pg_temp.act_as(uuid), pg_temp.act_postgres() to authenticated;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000e001', 'sec-admin@example.test', now(), '{"full_name":"Sec Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000e002', 'sec-attacker@example.test', now(), '{"full_name":"Sec Attacker"}', 'authenticated', 'authenticated');
create temp table sid as select
  (select id from users where auth_user_id = '00000000-0000-0000-0000-00000000e001') as admin,
  (select id from users where auth_user_id = '00000000-0000-0000-0000-00000000e002') as attacker;
grant select on sid to authenticated;

insert into organizations (id, name, slug) values ('13000000-0000-0000-0000-0000000000e1', 'Sec Org', 'sec-org');
insert into org_admins (organization_id, user_id) values ('13000000-0000-0000-0000-0000000000e1', (select admin from sid));
insert into conferences (id, organization_id, name) values ('23000000-0000-0000-0000-0000000000e1', '13000000-0000-0000-0000-0000000000e1', 'Sec Conference');
insert into committees (id, conference_id, name) values ('33000000-0000-0000-0000-0000000000e1', '23000000-0000-0000-0000-0000000000e1', 'Sec Committee');
insert into committee_members (committee_id, user_id, role, delegation) values
  ('33000000-0000-0000-0000-0000000000e1', (select attacker from sid), 'delegate', 'Atlantis');
-- Someone else's registration, under an address the attacker doesn't own.
insert into registrations (conference_id, name, email, school, committee_preferences) values
  ('23000000-0000-0000-0000-0000000000e1', 'Victim Student', 'victim@example.test', 'Victim School', '{}');

-- Profile columns
select pg_temp.act_as('00000000-0000-0000-0000-00000000e002');
select throws_ok($$ update users set email = 'victim@example.test' where auth_user_id = '00000000-0000-0000-0000-00000000e002' $$,
  '42501', null, 'a user cannot change the email on their profile');
select lives_ok($$ update users set display_name = 'New Name' where auth_user_id = '00000000-0000-0000-0000-00000000e002' $$,
  'a user can change their display name');
select throws_ok($$ update users set display_name = repeat('x', 121) where auth_user_id = '00000000-0000-0000-0000-00000000e002' $$,
  '23514', null, 'display names have a length limit');
select throws_ok($$ insert into users (auth_user_id, display_name, email) values ('00000000-0000-0000-0000-00000000e002', 'x', 'x@example.test') $$,
  '42501', null, 'profiles are created by the server, not the browser');

-- Even if public.users.email were wrong, the functions read the sign-in address.
select pg_temp.act_postgres();
update users set email = 'victim@example.test' where id = (select attacker from sid);
select pg_temp.act_as('00000000-0000-0000-0000-00000000e002');
select is(jsonb_array_length(export_my_data() -> 'registrations'), 0, 'export does not return a registration under someone else''s address');

select pg_temp.act_as('00000000-0000-0000-0000-00000000e001');
select is((select email from conference_member_emails('23000000-0000-0000-0000-0000000000e1') where user_id = (select attacker from sid)),
  'sec-attacker@example.test', 'organizers see the address the member signed in with');

-- Links shown to the committee
select pg_temp.act_as('00000000-0000-0000-0000-00000000e002');
select throws_ok($$ insert into submissions (committee_id, submitted_by, kind, title, body, link) values
  ('33000000-0000-0000-0000-0000000000e1', (select attacker from sid), 'working_paper', 'Paper', '', 'javascript:alert(1)') $$,
  '23514', null, 'a paper link must be a web link');
select lives_ok($$ insert into submissions (committee_id, submitted_by, kind, title, body, link) values
  ('33000000-0000-0000-0000-0000000000e1', (select attacker from sid), 'working_paper', 'Paper', '', 'https://docs.google.com/document/d/example') $$,
  'a normal paper link still works');

select lives_ok($$ select delete_my_account() $$, 'the attacker deletes their account');
select pg_temp.act_postgres();
select is((select count(*) from registrations where email = 'victim@example.test')::int, 1, 'deleting an account does not delete someone else''s registration');

select * from finish();
rollback;
