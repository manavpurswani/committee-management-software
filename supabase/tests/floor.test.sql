-- The delegation-first floor: speakers list, motions, votes and attendance
-- by delegation name. Run with `supabase test db`. Every row is synthetic.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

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
  ('00000000-0000-0000-0000-00000000f001', 'floor-chair@example.test', now(), '{"full_name":"Floor Chair"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000f002', 'floor-del1@example.test', now(), '{"full_name":"Floor Delegate One"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000f003', 'floor-del2@example.test', now(), '{"full_name":"Floor Delegate Two"}', 'authenticated', 'authenticated');
create temp table fid as select
  (select id from users where email = 'floor-chair@example.test') as chair,
  (select id from users where email = 'floor-del1@example.test') as d1,
  (select id from users where email = 'floor-del2@example.test') as d2;
grant select on fid to authenticated;

insert into organizations (id, name, slug) values ('11000000-0000-0000-0000-00000000000f', 'Floor Org', 'floor-org');
insert into conferences (id, organization_id, name) values ('21000000-0000-0000-0000-00000000000f', '11000000-0000-0000-0000-00000000000f', 'Floor Conference');
insert into committees (id, conference_id, name) values ('31000000-0000-0000-0000-00000000000f', '21000000-0000-0000-0000-00000000000f', 'Floor Committee');
insert into committee_members (committee_id, user_id, role, delegation) values
  ('31000000-0000-0000-0000-00000000000f', (select chair from fid), 'chair', null),
  ('31000000-0000-0000-0000-00000000000f', (select d1 from fid), 'delegate', 'Atlantis'),
  ('31000000-0000-0000-0000-00000000000f', (select d2 from fid), 'delegate', 'Freedonia');
insert into sessions (id, committee_id, mode, status) values
  ('41000000-0000-0000-0000-00000000000f', '31000000-0000-0000-0000-00000000000f', 'gsl', 'active');

-- ------------------------------------------------------------- delegates
select pg_temp.act_as('00000000-0000-0000-0000-00000000f002');
insert into speakers_list (committee_id, session_id, delegate_id, list_type, delegation, position) values
  ('31000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', (select d1 from fid), 'gsl', 'Genovia', -1000);
select is((select delegation from speakers_list where delegate_id = (select d1 from fid)), 'Atlantis', 'a delegate always joins as their own delegation');
select is((select position from speakers_list where delegate_id = (select d1 from fid)), null, 'a delegate cannot jump the queue with a position');
select throws_ok($$ insert into speakers_list (committee_id, session_id, delegate_id, list_type) values
  ('31000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', (select d1 from fid), 'gsl') $$,
  '23505', null, 'a delegation waits on the list only once');
select throws_ok($$ insert into speakers_list (committee_id, session_id, delegate_id, list_type, delegation) values
  ('31000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', null, 'gsl', 'Genovia') $$,
  '42501', null, 'a delegate cannot add another delegation to the list');
insert into motions (committee_id, delegate_id, motion_type, delegation) values
  ('31000000-0000-0000-0000-00000000000f', (select d1 from fid), 'unmoderated_caucus', 'Freedonia');
select is((select delegation from motions where delegate_id = (select d1 from fid)), 'Atlantis', 'a delegate moves motions as their own delegation');
select throws_ok($$ select give_floor((select id from speakers_list where delegate_id = (select d1 from fid))) $$,
  '42501', null, 'a delegate cannot give themselves the floor');

-- ----------------------------------------------------------------- chair
select pg_temp.act_as('00000000-0000-0000-0000-00000000f001');
select lives_ok($$ insert into speakers_list (committee_id, session_id, list_type, delegation) values
  ('31000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', 'gsl', 'Genovia') $$,
  'a chair adds a delegation without an account to the list');
select lives_ok($$ update speakers_list set position = 1 where delegation = 'Genovia' $$, 'a chair reorders the list');
select is((committee_display('31000000-0000-0000-0000-00000000000f') -> 'upcoming' ->> 0), 'Genovia', 'the room display follows the chair''s order');
select throws_ok($$ insert into speakers_list (committee_id, session_id, list_type) values
  ('31000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', 'gsl') $$,
  'P0001', 'delegation_required', 'a list entry needs a delegation');
select lives_ok($$ select give_floor((select id from speakers_list where delegation = 'Genovia')) $$, 'a chair gives the floor');
select lives_ok($$ select give_floor((select id from speakers_list where delegation = 'Atlantis')) $$, 'a chair gives the floor to the next speaker');
select is((select count(*)::int from speakers_list where session_id = '41000000-0000-0000-0000-00000000000f' and status = 'speaking'), 1, 'only one delegation speaks at a time');
select is((select status::text from speakers_list where delegation = 'Genovia'), 'done', 'the previous speech ends');
select throws_ok($$ select give_floor((select id from speakers_list where delegation = 'Genovia')) $$, 'P0001', 'not_waiting', 'a finished speech cannot be given the floor again');

select lives_ok($$ insert into motions (id, committee_id, motion_type, delegation, params) values
  ('51000000-0000-0000-0000-00000000000f', '31000000-0000-0000-0000-00000000000f', 'vote_on_resolution', 'Genovia', '{}') $$,
  'a chair logs a motion for a delegation');
update motions set status = 'in_vote' where id = '51000000-0000-0000-0000-00000000000f';
select lives_ok($$ insert into votes (motion_id, delegation, value) values ('51000000-0000-0000-0000-00000000000f', 'Genovia', 'for') $$,
  'a chair records a roll-call vote by delegation');
select throws_ok($$ insert into votes (motion_id, delegation, value) values ('51000000-0000-0000-0000-00000000000f', 'Genovia', 'against') $$,
  '23505', null, 'a delegation votes once');
select lives_ok($$ insert into attendance (committee_id, delegation, session_date, present, present_and_voting) values
  ('31000000-0000-0000-0000-00000000000f', 'Freedonia', current_date, true, true) $$, 'a chair takes attendance by delegation');

-- -------------------------------------------------- delegate two votes
select pg_temp.act_as('00000000-0000-0000-0000-00000000f003');
select throws_ok($$ insert into votes (motion_id, delegate_id, value) values ('51000000-0000-0000-0000-00000000000f', (select d2 from fid), 'abstain') $$,
  'P0001', 'Delegations present and voting cannot abstain', 'a delegation the chair marked present and voting cannot abstain');
select lives_ok($$ insert into votes (motion_id, delegate_id, value) values ('51000000-0000-0000-0000-00000000000f', (select d2 from fid), 'for') $$,
  'that delegate votes from their phone');
select is((select delegation from votes where delegate_id = (select d2 from fid)), 'Freedonia', 'a phone vote is counted for the delegate''s delegation');

select * from finish();
rollback;
