-- Your data: export, account deletion, conference deletion and anonymous
-- feedback. Run with `supabase test db`. Every row is synthetic.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(23);

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.act_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.act_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on function pg_temp.act_as(uuid), pg_temp.act_anon(), pg_temp.act_postgres() to authenticated, anon;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'data-admin@example.test', now(), '{"full_name":"Data Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000d002', 'data-del1@example.test', now(), '{"full_name":"Data Delegate One"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000d003', 'data-del2@example.test', now(), '{"full_name":"Data Delegate Two"}', 'authenticated', 'authenticated');
create temp table did as select
  (select id from users where email = 'data-admin@example.test') as admin,
  (select id from users where email = 'data-del1@example.test') as d1,
  (select id from users where email = 'data-del2@example.test') as d2;
grant select on did to authenticated, anon;

insert into organizations (id, name, slug) values ('11000000-0000-0000-0000-0000000000da', 'Data Org', 'data-org');
insert into org_admins (organization_id, user_id) values ('11000000-0000-0000-0000-0000000000da', (select admin from did));
insert into conferences (id, organization_id, name) values ('21000000-0000-0000-0000-0000000000da', '11000000-0000-0000-0000-0000000000da', 'Data Conference');
insert into committees (id, conference_id, name) values ('31000000-0000-0000-0000-0000000000da', '21000000-0000-0000-0000-0000000000da', 'Data Committee');
insert into committee_members (committee_id, user_id, role, delegation) values
  ('31000000-0000-0000-0000-0000000000da', (select d1 from did), 'delegate', 'Atlantis'),
  ('31000000-0000-0000-0000-0000000000da', (select d2 from did), 'delegate', 'Freedonia');
insert into sessions (id, committee_id, mode, status) values
  ('41000000-0000-0000-0000-0000000000da', '31000000-0000-0000-0000-0000000000da', 'gsl', 'active');
insert into speakers_list (committee_id, session_id, delegate_id, list_type) values
  ('31000000-0000-0000-0000-0000000000da', '41000000-0000-0000-0000-0000000000da', (select d1 from did), 'gsl');
insert into motions (id, committee_id, delegate_id, motion_type, status) values
  ('51000000-0000-0000-0000-0000000000da', '31000000-0000-0000-0000-0000000000da', (select d1 from did), 'vote_on_resolution', 'in_vote');
insert into votes (motion_id, delegate_id, value) values ('51000000-0000-0000-0000-0000000000da', (select d1 from did), 'for');
insert into attendance (committee_id, delegate_id, session_date, present, present_and_voting) values
  ('31000000-0000-0000-0000-0000000000da', (select d1 from did), current_date, true, false);
insert into notes (committee_id, from_user_id, to_user_id, body) values
  ('31000000-0000-0000-0000-0000000000da', (select d1 from did), (select d2 from did), 'Will you co-sponsor?');
insert into feedback (committee_id, from_user_id, about, rating, comment) values
  ('31000000-0000-0000-0000-0000000000da', (select d1 from did), 'chair', 5, 'Clear and fair');
insert into registrations (conference_id, name, email) values
  ('21000000-0000-0000-0000-0000000000da', 'Data Delegate One', 'DATA-DEL1@example.test');

-- ------------------------------------------------------------------ export
select pg_temp.act_anon();
select throws_ok($$ select export_my_data() $$, '42501', null, 'a visitor without an account cannot export anything');

select pg_temp.act_as('00000000-0000-0000-0000-00000000d002');
select is(export_my_data() -> 'account' ->> 'email', 'data-del1@example.test', 'the export includes your account');
select ok(not (export_my_data() -> 'account' ? 'auth_user_id'), 'the export leaves out internal sign-in ids');
select is(export_my_data() -> 'committees' -> 0 ->> 'delegation', 'Atlantis', 'the export includes your seat');
select is(export_my_data() -> 'notes' -> 0 ->> 'body', 'Will you co-sponsor?', 'the export includes notes you sent');
select is(jsonb_array_length(export_my_data() -> 'registrations'), 1, 'the export finds your registration whatever the email case');
select is(jsonb_array_length(export_my_data() -> 'votes'), 1, 'the export includes your votes');

select pg_temp.act_as('00000000-0000-0000-0000-00000000d003');
select is(export_my_data() -> 'notes' -> 0 ->> 'direction', 'received', 'the recipient sees the note as received');
select is(jsonb_array_length(export_my_data() -> 'feedback_you_gave'), 0, 'nobody else''s feedback shows up in your export');

-- ---------------------------------------------------------------- feedback
select pg_temp.act_as('00000000-0000-0000-0000-00000000d001');
select is((select count(*)::int from feedback), 0, 'the secretariat cannot read feedback rows, which carry the author');
select is((select comment from conference_feedback('21000000-0000-0000-0000-0000000000da') limit 1), 'Clear and fair', 'the secretariat reads feedback without names');
select pg_temp.act_as('00000000-0000-0000-0000-00000000d003');
select is((select count(*)::int from conference_feedback('21000000-0000-0000-0000-0000000000da')), 0, 'a delegate cannot read the conference''s feedback');

-- ---------------------------------------------------------- delete account
select pg_temp.act_as('00000000-0000-0000-0000-00000000d001');
select throws_ok($$ select delete_my_account() $$, 'P0001', 'sole_org_admin', 'the only admin of an organization cannot leave it without an admin');

select pg_temp.act_as('00000000-0000-0000-0000-00000000d002');
select lives_ok($$ select delete_my_account() $$, 'a delegate deletes their account');
select pg_temp.act_postgres();
select is((select count(*)::int from users where email = 'data-del1@example.test') + (select count(*)::int from auth.users where id = '00000000-0000-0000-0000-00000000d002'), 0, 'the account and its sign-in are gone');
select is((select delegation from speakers_list where session_id = '41000000-0000-0000-0000-0000000000da' and delegate_id is null), 'Atlantis', 'the speakers list keeps the delegation, not the person');
select is((select delegation || ':' || value from votes where motion_id = '51000000-0000-0000-0000-0000000000da' and delegate_id is null), 'Atlantis:for', 'the vote still counts for the delegation');
select is((select count(*)::int from notes where committee_id = '31000000-0000-0000-0000-0000000000da') + (select count(*)::int from feedback where committee_id = '31000000-0000-0000-0000-0000000000da') + (select count(*)::int from registrations where conference_id = '21000000-0000-0000-0000-0000000000da'), 0, 'notes, feedback and registration are deleted');

-- ------------------------------------------------------- delete conference
select pg_temp.act_as('00000000-0000-0000-0000-00000000d003');
select throws_ok($$ select delete_conference('21000000-0000-0000-0000-0000000000da', 'Data Conference') $$, '42501', null, 'a delegate cannot delete a conference');
select pg_temp.act_as('00000000-0000-0000-0000-00000000d001');
select throws_ok($$ select delete_conference('21000000-0000-0000-0000-0000000000da', 'Data') $$, 'P0001', 'confirm_mismatch', 'the secretariat must type the conference name');
select lives_ok($$ select delete_conference('21000000-0000-0000-0000-0000000000da', ' Data Conference ') $$, 'the secretariat deletes the conference and everything in it');
select pg_temp.act_postgres();
select is((select count(*)::int from committees where id = '31000000-0000-0000-0000-0000000000da'), 0, 'its committees go with it');
select pg_temp.act_as('00000000-0000-0000-0000-00000000d001');
select lives_ok($$ select delete_my_account() $$, 'the only admin of an empty organization can delete their account');

select * from finish();
rollback;
