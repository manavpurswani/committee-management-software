-- Security pass (attacks + "what the checklists miss"). Found by reading the
-- grants and functions; supabase/tests/security.test.sql proves each fix.
--
-- 1. public.users.email was writable by its owner over the API, and three
--    functions trusted it. Setting it to someone else's address let you
--    download their registration (name, school, experience: usually a
--    minor's) with export_my_data, delete it with delete_my_account, and
--    show organizers a false address in the roster. Users may now change
--    only their display name and language, and the functions read the
--    confirmed sign-in address from auth.users.
revoke insert, update, delete, truncate on users from authenticated;
grant update (display_name, preferred_interface_language) on users to authenticated;
drop policy if exists "users insert self" on users;
alter table users add constraint users_display_name_length check (char_length(display_name) between 1 and 120) not valid;
alter table users validate constraint users_display_name_length;

create or replace function export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := current_app_user_id();
  my_email text;
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  -- The address the person signed in with (auth.users), never public.users.email.
  select lower(a.email) into my_email from auth.users a join users u on u.auth_user_id = a.id
  where u.id = me and a.email_confirmed_at is not null;

  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(u) - 'auth_user_id' from users u where u.id = me),
    'organizations_you_run', coalesce((
      select jsonb_agg(jsonb_build_object('organization', o.name, 'since', oa.created_at))
      from org_admins oa join organizations o on o.id = oa.organization_id where oa.user_id = me), '[]'),
    'committees', coalesce((
      select jsonb_agg(jsonb_build_object('conference', cf.name, 'committee', c.name, 'role', cm.role, 'delegation', cm.delegation, 'since', cm.created_at))
      from committee_members cm join committees c on c.id = cm.committee_id join conferences cf on cf.id = c.conference_id
      where cm.user_id = me), '[]'),
    'registrations', coalesce((
      select jsonb_agg(to_jsonb(r) - 'id' - 'conference_id' || jsonb_build_object('conference', cf.name))
      from registrations r join conferences cf on cf.id = r.conference_id
      where lower(r.email) = lower(my_email)), '[]'),
    'speakers_list', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'list', s.list_type, 'status', s.status, 'joined_at', s.joined_at, 'called_at', s.called_at, 'finished_at', s.finished_at))
      from speakers_list s join committees c on c.id = s.committee_id where s.delegate_id = me), '[]'),
    'motions', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'type', m.motion_type, 'params', m.params, 'status', m.status, 'result', m.result, 'raised_at', m.created_at))
      from motions m join committees c on c.id = m.committee_id where m.delegate_id = me), '[]'),
    'votes', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'motion', m.motion_type, 'value', v.value, 'cast_at', v.cast_at))
      from votes v join motions m on m.id = v.motion_id join committees c on c.id = m.committee_id where v.delegate_id = me), '[]'),
    'attendance', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'date', a.session_date, 'present', a.present, 'present_and_voting', a.present_and_voting))
      from attendance a join committees c on c.id = a.committee_id where a.delegate_id = me), '[]'),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'type', q.type, 'status', q.status, 'sent_at', q.created_at))
      from requests q join committees c on c.id = q.committee_id where q.delegate_id = me), '[]'),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'direction', case when n.from_user_id = me then 'sent' else 'received' end, 'body', n.body, 'status', n.status, 'at', n.created_at))
      from notes n join committees c on c.id = n.committee_id
      where n.from_user_id = me or (n.to_user_id = me and n.status = 'sent')), '[]'),
    'papers', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'kind', p.kind, 'title', p.title, 'body', p.body, 'link', p.link, 'status', p.status, 'submitted_at', p.created_at))
      from submissions p join committees c on c.id = p.committee_id where p.submitted_by = me), '[]'),
    'awards', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'title', w.title, 'citation', w.citation))
      from awards w join committees c on c.id = w.committee_id where w.user_id = me), '[]'),
    'feedback_you_gave', coalesce((
      select jsonb_agg(jsonb_build_object('committee', c.name, 'about', f.about, 'rating', f.rating, 'comment', f.comment, 'at', f.created_at))
      from feedback f join committees c on c.id = f.committee_id where f.from_user_id = me), '[]')
  );
end;
$$;

create or replace function delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := current_app_user_id();
  my_auth uuid := (select auth.uid());
  my_email text;
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  -- An organization with conferences must keep at least one admin, or nobody
  -- could run them. An empty organization you alone run goes with you.
  if exists (
    select 1 from org_admins oa
    where oa.user_id = me
      and not exists (select 1 from org_admins other where other.organization_id = oa.organization_id and other.user_id <> me)
      and exists (select 1 from conferences cf where cf.organization_id = oa.organization_id)
  ) then
    raise exception 'sole_org_admin' using errcode = 'P0001';
  end if;
  delete from organizations o
  where exists (select 1 from org_admins oa where oa.organization_id = o.id and oa.user_id = me)
    and not exists (select 1 from org_admins other where other.organization_id = o.id and other.user_id <> me);

  -- The address the person signed in with (auth.users), never public.users.email.
  select lower(a.email) into my_email from auth.users a join users u on u.auth_user_id = a.id
  where u.id = me and a.email_confirmed_at is not null;
  perform set_config('dais.erasing', 'on', true);

  -- The committee record stays under the delegation's name; rows with no
  -- delegation name would say nothing once the person is gone.
  delete from speakers_list where delegate_id = me and delegation is null;
  update speakers_list set delegate_id = null where delegate_id = me;
  delete from votes where delegate_id = me and delegation is null;
  update votes set delegate_id = null where delegate_id = me;
  delete from attendance where delegate_id = me and delegation is null;
  update attendance set delegate_id = null where delegate_id = me;
  delete from motions where delegate_id = me and delegation is null;
  update motions set delegate_id = null where delegate_id = me;
  update motions set resolved_by = null where resolved_by = me;
  delete from requests where delegate_id = me;

  update invites set created_by = null where created_by = me;
  update documents set uploaded_by = null where uploaded_by = me;
  update announcements set created_by = null where created_by = me;
  update awards set created_by = null where created_by = me;
  -- A chair's Google Drive connection is theirs: remove it.
  delete from drive_links where chair_id = me;

  delete from registrations where lower(email) = lower(my_email);

  -- Cascades: org_admins, committee_members, notes, submissions, feedback;
  -- awards.user_id is set to null.
  delete from users where id = me;
  delete from auth.users where id = my_auth;
end;
$$;

create or replace function conference_member_emails(conf_id uuid)
returns table (user_id uuid, email text)
language sql
security definer
stable
set search_path = public
as $$
  select distinct u.id, a.email::text
  from committee_members cm
  join committees m on m.id = cm.committee_id
  join users u on u.id = cm.user_id
  join auth.users a on a.id = u.auth_user_id
  where m.conference_id = conf_id and is_org_admin_of_conference(conf_id);
$$;

-- 2. Links delegates and chairs supply are shown to the whole committee:
--    web links only, and of a sane length.
alter table submissions add constraint submissions_link_web check (link is null or (link ~* '^https?://' and char_length(link) <= 2000)) not valid;
alter table submissions validate constraint submissions_link_web;
alter table documents add constraint documents_drive_link_web check (drive_link ~* '^https://' and char_length(drive_link) <= 2000) not valid;
alter table documents validate constraint documents_drive_link_web;
alter table documents add constraint documents_title_length check (char_length(title) between 1 and 200) not valid;
alter table documents validate constraint documents_title_length;
