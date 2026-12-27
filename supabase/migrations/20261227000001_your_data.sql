-- Your data: every person can download what Dais holds about them and delete
-- their account; the secretariat can delete a whole conference; feedback
-- stays anonymous to the secretariat.
--
-- 1. export_my_data()      -> jsonb of everything tied to the signed-in user
-- 2. delete_my_account()   -> erases the user, keeps the committee record
--                             under delegation names only
-- 3. delete_conference()   -> type-the-name-to-confirm delete of a conference
-- 4. conference_feedback() -> feedback for org admins without author ids

-- ---------------------------------------------------------------------------
-- 0. Let the erasure function clear delegate_id without tripping the floor
--    trigger. The flag is a transaction-local setting that only
--    delete_my_account() sets; clients cannot call set_config through the API.

create or replace function fill_floor_delegation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  comm uuid;
  seat text;
  chair boolean;
begin
  if tg_op = 'UPDATE' and current_setting('dais.erasing', true) = 'on' then
    return new;
  end if;

  if tg_table_name = 'votes' then
    select committee_id into comm from motions where id = new.motion_id;
  else
    comm := new.committee_id;
  end if;
  chair := is_committee_chair(comm);

  if new.delegate_id is not null then
    select delegation into seat from committee_members where committee_id = comm and user_id = new.delegate_id;
    -- Delegates always act as their own seat; a chair may correct the name.
    if not chair or new.delegation is null then
      new.delegation := seat;
    end if;
  elsif not chair and current_app_user_id() is not null then
    -- Only a chair records something for a delegation without an account.
    raise exception 'delegation_requires_chair' using errcode = '42501';
  end if;

  if new.delegate_id is null and new.delegation is null then
    raise exception 'delegation_required';
  end if;

  if tg_table_name = 'speakers_list' and not chair then
    -- Only the chair reorders the list.
    if tg_op = 'INSERT' then
      new.position := null;
    else
      new.position := old.position;
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Export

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
  select email into my_email from users where id = me;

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

-- ---------------------------------------------------------------------------
-- 2. Delete my account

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

  select email into my_email from users where id = me;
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

-- ---------------------------------------------------------------------------
-- 3. Delete a conference (secretariat), typing its name to confirm

create or replace function delete_conference(p_conference uuid, p_confirm text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  conf_name text;
begin
  if not is_org_admin_of_conference(p_conference) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select name into conf_name from conferences where id = p_conference;
  if conf_name is null then
    raise exception 'not_found';
  end if;
  if btrim(coalesce(p_confirm, '')) <> btrim(conf_name) then
    raise exception 'confirm_mismatch' using errcode = 'P0001';
  end if;
  delete from conferences where id = p_conference;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Feedback without author ids for the secretariat

drop policy if exists "org admins read feedback" on feedback;

create or replace function conference_feedback(p_conference uuid)
returns table (committee_id uuid, about feedback_about, rating int, comment text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select f.committee_id, f.about, f.rating, f.comment, f.created_at
  from feedback f
  join committees c on c.id = f.committee_id
  where c.conference_id = p_conference
    and is_org_admin_of_conference(p_conference)
  order by f.created_at desc;
$$;

revoke all on function export_my_data() from public, anon;
revoke all on function delete_my_account() from public, anon;
revoke all on function delete_conference(uuid, text) from public, anon;
revoke all on function conference_feedback(uuid) from public, anon;
grant execute on function export_my_data() to authenticated;
grant execute on function delete_my_account() to authenticated;
grant execute on function delete_conference(uuid, text) to authenticated;
grant execute on function conference_feedback(uuid) to authenticated;
