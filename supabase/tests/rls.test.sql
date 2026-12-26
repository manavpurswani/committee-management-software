-- Row-level security, tested from each role's point of view.
-- Run with `supabase test db` (local stack). Every row here is synthetic.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(74);

-- ---------------------------------------------------------------- helpers
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.act_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.act_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on function pg_temp.act_as(uuid), pg_temp.act_anon(), pg_temp.act_postgres() to anon, authenticated;

-- ------------------------------------------------------------------ world
-- Two organizations. A: admin, two chairs, three delegates. B: admin, one delegate.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000a001', 'admin-a@example.test', now(), '{"full_name":"Admin A"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a002', 'chair-a@example.test', now(), '{"full_name":"Chair A"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a003', 'del1@example.test', now(), '{"full_name":"Delegate One"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a004', 'del2@example.test', now(), '{"full_name":"Delegate Two"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a005', 'newbie@example.test', now(), '{"full_name":"New Delegate"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a006', 'unconfirmed@example.test', null, '{"full_name":"Unconfirmed"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b001', 'admin-b@example.test', now(), '{"full_name":"Admin B"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b002', 'del-b@example.test', now(), '{"full_name":"Delegate B"}', 'authenticated', 'authenticated');

create temp table ids as
select
  (select id from users where email = 'admin-a@example.test') as admin_a,
  (select id from users where email = 'chair-a@example.test') as chair_a,
  (select id from users where email = 'del1@example.test') as del1,
  (select id from users where email = 'del2@example.test') as del2,
  (select id from users where email = 'newbie@example.test') as newbie,
  (select id from users where email = 'admin-b@example.test') as admin_b,
  (select id from users where email = 'del-b@example.test') as del_b;
grant select on ids to anon, authenticated;

select is((select count(*)::int from users where auth_user_id in (select id from auth.users where email like '%@example.test' and id::text like '00000000-0000-0000-0000-%')), 8, 'signing up creates a profile row');

insert into organizations (id, name, slug) values
  ('10000000-0000-0000-0000-00000000000a', 'Example Org A', 'example-a'),
  ('10000000-0000-0000-0000-00000000000b', 'Example Org B', 'example-b');
insert into org_admins (organization_id, user_id) values
  ('10000000-0000-0000-0000-00000000000a', (select admin_a from ids)),
  ('10000000-0000-0000-0000-00000000000b', (select admin_b from ids));
insert into conferences (id, organization_id, name, registration_open) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Example Conference A', true),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'Example Conference B', false);
insert into committees (id, conference_id, name) values
  ('30000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Example Committee A'),
  ('30000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'Example Committee B');
insert into committee_members (committee_id, user_id, role, delegation) values
  ('30000000-0000-0000-0000-00000000000a', (select chair_a from ids), 'chair', null),
  ('30000000-0000-0000-0000-00000000000a', (select del1 from ids), 'delegate', 'Atlantis'),
  ('30000000-0000-0000-0000-00000000000a', (select del2 from ids), 'delegate', 'Freedonia'),
  ('30000000-0000-0000-0000-00000000000b', (select del_b from ids), 'delegate', 'Ruritania');
insert into delegations (committee_id, name) values
  ('30000000-0000-0000-0000-00000000000a', 'Atlantis'),
  ('30000000-0000-0000-0000-00000000000a', 'Freedonia'),
  ('30000000-0000-0000-0000-00000000000a', 'Genovia');
insert into sessions (id, committee_id, mode, status) values
  ('40000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 'gsl', 'active'),
  ('40000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'gsl', 'active');
insert into invites (committee_id, email, role, delegation, invite_code) values
  ('30000000-0000-0000-0000-00000000000a', null, 'delegate', null, 'open-code-a'),
  ('30000000-0000-0000-0000-00000000000a', 'unconfirmed@example.test', 'delegate', 'Genovia', null),
  ('30000000-0000-0000-0000-00000000000a', 'NEWBIE@example.test', 'delegate', 'Genovia', null);

-- =============================================================== anonymous
select pg_temp.act_anon();
select throws_ok($$ select * from conferences $$, '42501', null, 'anon cannot query tables');
select is((select (registration_form('20000000-0000-0000-0000-00000000000a') ->> 'open')::boolean), true, 'anon reads an open registration form');
select is(submit_registration('20000000-0000-0000-0000-00000000000a', 'Sam Example', 'sam@example.test'), 'ok', 'anon registers while registration is open');
select is(submit_registration('20000000-0000-0000-0000-00000000000a', 'Sam Again', 'SAM@example.test'), 'duplicate', 'the same email cannot register twice');
select is(submit_registration('20000000-0000-0000-0000-00000000000a', '', 'x@example.test'), 'invalid', 'a name is required');
select is(submit_registration('20000000-0000-0000-0000-00000000000b', 'Sam', 'sam@example.test'), 'closed', 'a closed conference refuses registrations');
select throws_ok($$ select join_code_info('open-code-a') $$, '42501', null, 'anon cannot look up join codes');
select throws_ok($$ select create_organization('Spam', 'spam') $$, '42501', null, 'anon cannot create organizations');

-- ============================================================ delegate one
select pg_temp.act_as('00000000-0000-0000-0000-00000000a003');
select is((select count(*)::int from conferences), 1, 'a delegate sees only their own conference');
select is((select count(*)::int from committees), 1, 'a delegate sees only their own committee');
select is((select count(*)::int from committee_members), 3, 'a delegate sees their committee roster');
select is((select count(*)::int from invites), 0, 'a delegate sees no invites');
select is((select count(*)::int from registrations), 0, 'a delegate sees no registrations');
select throws_ok($$ select email from users $$, '42501', null, 'nobody reads emails through the API');
select is((select count(*)::int from users), 3, 'a delegate sees names of their committee only');

-- speakers list
select lives_ok($$ insert into speakers_list (committee_id, session_id, delegate_id, list_type) values
  ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', (select del1 from ids), 'gsl') $$, 'a delegate joins their speakers list');
select throws_ok($$ insert into speakers_list (committee_id, session_id, delegate_id, list_type, status) values
  ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', (select del1 from ids), 'gsl', 'speaking') $$, '42501', null, 'a delegate cannot put themselves on the floor');
select throws_ok($$ insert into speakers_list (committee_id, session_id, delegate_id, list_type) values
  ('30000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-00000000000b', (select del1 from ids), 'gsl') $$, '42501', null, 'a delegate cannot join another organization''s list');
select throws_ok($$ insert into speakers_list (committee_id, session_id, delegate_id, list_type) values
  ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000b', (select del1 from ids), 'gsl') $$, 'P0001', null, 'a list entry must use its own committee''s session');
select throws_ok($$ update speakers_list set joined_at = now() - interval '1 hour' where delegate_id = (select del1 from ids) $$,
  '42501', null, 'a delegate cannot backdate their place in the queue');

-- motions
select lives_ok($$ insert into motions (id, committee_id, delegate_id, motion_type, params) values
  ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-00000000000a', (select del1 from ids), 'moderated_caucus', '{"topic":"Water","total_time_seconds":600,"speaking_time_seconds":60}') $$, 'a delegate raises a motion');
select throws_ok($$ insert into motions (committee_id, delegate_id, motion_type, status) values
  ('30000000-0000-0000-0000-00000000000a', (select del1 from ids), 'open_gsl', 'approved') $$, '42501', null, 'a delegate cannot raise an already-approved motion');
update motions set status = 'approved' where id = '50000000-0000-0000-0000-000000000001';
select is((select status::text from motions where id = '50000000-0000-0000-0000-000000000001'), 'pending', 'a delegate cannot approve their own motion');
select throws_ok($$ insert into votes (motion_id, delegate_id, value) values ('50000000-0000-0000-0000-000000000001', (select del1 from ids), 'for') $$,
  '42501', null, 'nobody votes on a motion that is not in a vote');

-- requests
select lives_ok($$ insert into requests (id, committee_id, delegate_id, type) values
  ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-00000000000a', (select del1 from ids), 'bathroom') $$, 'a delegate sends a request');
update requests set status = 'approved' where id = '60000000-0000-0000-0000-000000000001';
select is((select status::text from requests where id = '60000000-0000-0000-0000-000000000001'), 'pending', 'a delegate cannot approve their own request');

-- attendance
select throws_ok($$ insert into attendance (committee_id, delegate_id, session_date, present, present_and_voting) values
  ('30000000-0000-0000-0000-00000000000a', (select del1 from ids), current_date, true, true) $$, '42501', null, 'a delegate cannot mark themselves present');

-- sessions
update sessions set mode = 'unmoderated_caucus' where id = '40000000-0000-0000-0000-00000000000a';
select is((select mode::text from sessions where id = '40000000-0000-0000-0000-00000000000a'), 'gsl', 'a delegate cannot change the committee''s mode');
select set_session_paused('40000000-0000-0000-0000-00000000000a', true);
select is((select paused_at from sessions where id = '40000000-0000-0000-0000-00000000000a'), null, 'a delegate cannot pause the clock');

-- notes
select lives_ok($$ insert into notes (id, committee_id, from_user_id, to_user_id, body) values
  ('70000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-00000000000a', (select del1 from ids), (select del2 from ids), 'Co-sponsor our paper?') $$, 'a delegate sends a note to a peer');
select throws_ok($$ insert into notes (committee_id, from_user_id, to_user_id, body) values
  ('30000000-0000-0000-0000-00000000000a', (select del1 from ids), (select del_b from ids), 'hi') $$, '42501', null, 'a note cannot go to someone outside the committee');

-- papers
select lives_ok($$ insert into submissions (id, committee_id, submitted_by, kind, title) values
  ('80000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-00000000000a', (select del1 from ids), 'working_paper', 'Clean water') $$, 'a delegate submits a working paper');
select throws_ok($$ update submissions set committee_id = '30000000-0000-0000-0000-00000000000b' where id = '80000000-0000-0000-0000-000000000001' $$,
  'P0001', null, 'a paper cannot be moved to another committee');
update submissions set chair_comment = 'Approved by me', title = 'Clean water for all' where id = '80000000-0000-0000-0000-000000000001';
select is((select chair_comment from submissions where id = '80000000-0000-0000-0000-000000000001'), null, 'a delegate cannot write the chair''s comment');

-- feedback and RPCs
select lives_ok($$ insert into feedback (committee_id, from_user_id, about, rating) values ('30000000-0000-0000-0000-00000000000a', (select del1 from ids), 'chair', 5) $$, 'a delegate rates their chair');
select is((select committee_display('30000000-0000-0000-0000-00000000000a') ->> 'name'), 'Example Committee A', 'the room display returns the committee');
select is((select conference_member_emails('20000000-0000-0000-0000-00000000000a')), null, 'a delegate cannot list emails');
select is(committee_has_drive('30000000-0000-0000-0000-00000000000b'), false, 'drive status of another committee reads false');

-- ============================================================ delegate two
select pg_temp.act_as('00000000-0000-0000-0000-00000000a004');
select is((select count(*)::int from notes), 1, 'the recipient reads the note');
select is((select count(*)::int from submissions), 0, 'other delegates do not see a paper before approval');
select is((select count(*)::int from feedback), 0, 'feedback is private to its author');

-- ================================================================== chair
select pg_temp.act_as('00000000-0000-0000-0000-00000000a002');
select is((select count(*)::int from notes), 1, 'the chair reads notes in their committee');
update notes set status = 'held' where id = '70000000-0000-0000-0000-000000000001';
select throws_ok($$ update notes set body = 'rewritten' where id = '70000000-0000-0000-0000-000000000001' $$, 'P0001', null, 'a chair cannot rewrite a note');
select is((select count(*)::int from submissions), 1, 'the chair sees submitted papers');
update submissions set status = 'approved', chair_comment = 'Good' where id = '80000000-0000-0000-0000-000000000001';
select is((select chair_comment from submissions where id = '80000000-0000-0000-0000-000000000001'), 'Good', 'the chair comments on a paper');
update motions set status = 'in_vote' where id = '50000000-0000-0000-0000-000000000001';
select is((select status::text from motions where id = '50000000-0000-0000-0000-000000000001'), 'in_vote', 'the chair puts a motion to a vote');
select lives_ok($$ insert into attendance (committee_id, delegate_id, session_date, present, present_and_voting) values
  ('30000000-0000-0000-0000-00000000000a', (select del2 from ids), current_date, true, true) $$, 'the chair takes attendance');
select set_session_paused('40000000-0000-0000-0000-00000000000a', true);
select isnt((select paused_at from sessions where id = '40000000-0000-0000-0000-00000000000a'), null, 'the chair pauses the clock');
select set_session_paused('40000000-0000-0000-0000-00000000000a', false);
select is((select paused_at from sessions where id = '40000000-0000-0000-0000-00000000000a'), null, 'the chair resumes the clock');
update sessions set mode = 'suspended' where id = '40000000-0000-0000-0000-00000000000b';
select is((select count(*)::int from sessions where id = '40000000-0000-0000-0000-00000000000b'), 0, 'a chair cannot see another organization''s session');
select throws_ok($$ insert into feedback (committee_id, from_user_id, about, rating) values ('30000000-0000-0000-0000-00000000000a', (select chair_a from ids), 'chair', 5) $$,
  '42501', null, 'a chair cannot rate their own chairing');

-- =============================================================== voting
select pg_temp.act_as('00000000-0000-0000-0000-00000000a003');
select lives_ok($$ insert into votes (motion_id, delegate_id, value) values ('50000000-0000-0000-0000-000000000001', (select del1 from ids), 'for') $$, 'a delegate votes while the vote is open');
select throws_ok($$ insert into votes (motion_id, delegate_id, value) values ('50000000-0000-0000-0000-000000000001', (select del2 from ids), 'for') $$, '42501', null, 'a delegate cannot vote for someone else');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a004');
select throws_ok($$ insert into votes (motion_id, delegate_id, value) values ('50000000-0000-0000-0000-000000000001', (select del2 from ids), 'abstain') $$, 'P0001', null, 'no abstaining on a procedural vote');
select pg_temp.act_as('00000000-0000-0000-0000-00000000b002');
select throws_ok($$ insert into votes (motion_id, delegate_id, value) values ('50000000-0000-0000-0000-000000000001', (select del_b from ids), 'against') $$, '42501', null, 'outsiders cannot vote');
select is((select count(*)::int from motions), 0, 'outsiders see no motions');

-- =============================================================== join flow
select pg_temp.act_as('00000000-0000-0000-0000-00000000a005');
select is((select join_code_info('open-code-a') ->> 'committee'), 'Example Committee A', 'a signed-in person reads an open code');
select is((select json_array_length(join_code_info('open-code-a') -> 'delegations')), 1, 'only free delegations are offered');
select throws_ok($$ select claim_join_code('open-code-a', 'Atlantis') $$, 'P0001', 'delegation_taken', 'a held delegation cannot be claimed');
select throws_ok($$ select claim_join_code('open-code-a', 'Narnia') $$, 'P0001', 'delegation_required', 'only matrix delegations can be claimed');
select is(claim_my_invites(), 1, 'a confirmed email claims its roster invite');
select is((select delegation from committee_members where user_id = (select newbie from ids)), 'Genovia', 'the invite''s delegation comes with it');
select pg_temp.act_as('00000000-0000-0000-0000-00000000a006');
select is(claim_my_invites(), 0, 'an unconfirmed email claims nothing');

-- ============================================================ secretariat
select pg_temp.act_as('00000000-0000-0000-0000-00000000a001');
select is((select count(*)::int from speakers_list), 1, 'the secretariat sees speakers lists');
select is((select count(*)::int from requests), 1, 'the secretariat sees requests');
select is((select count(*)::int from notes), 0, 'the secretariat does not read private notes');
select is((select count(*)::int from registrations), 1, 'the secretariat reads its registrations');
select is((select count(*)::int from conference_member_emails('20000000-0000-0000-0000-00000000000a')), 4, 'the secretariat reads its members'' emails');
select is((select count(*)::int from conference_member_emails('20000000-0000-0000-0000-00000000000b')), 0, 'but not another organization''s');
update conferences set status = 'archived' where id = '20000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from committees), 1, 'an archived conference stays readable');
update committees set name = 'Renamed' where id = '30000000-0000-0000-0000-00000000000a';
select is((select name from committees where id = '30000000-0000-0000-0000-00000000000a'), 'Example Committee A', 'an archived conference is frozen');

select pg_temp.act_as('00000000-0000-0000-0000-00000000b001');
select is((select count(*)::int from conferences), 1, 'org B''s admin sees only org B');
select is((select count(*)::int from committee_members), 1, 'org B''s admin sees only org B''s roster');

select * from finish();
rollback;
