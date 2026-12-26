-- First run against a real Supabase project (2026-12-26). Fixes what the
-- database advisors and the role-by-role RLS tests found, and moves the
-- public and claim flows from the service-role key to narrow RPCs, so a
-- conference can run Dais with only the anon key (the service role is now
-- needed for Google Drive only).

-- ---------------------------------------------------------------------------
-- 1. Advisor: trigger functions get a fixed search_path.
alter function stamp_created_at() set search_path = public;
alter function stamp_joined_at() set search_path = public;
alter function notes_only_status_changes() set search_path = public;

-- ---------------------------------------------------------------------------
-- 2. Advisor: nothing is callable without signing in unless it is meant to
-- be. RLS helpers stay callable by signed-in users (policies run as them);
-- trigger functions are callable by nobody.
revoke execute on all functions in schema public from public, anon;
revoke execute on function handle_new_auth_user() from authenticated;
revoke execute on function check_abstention() from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------------------------------------------------------------------------
-- 3. Advisor: evaluate auth.uid() once per query, not once per row.
drop policy "users read self, committee peers, or their org admin" on users;
create policy "users read self, committee peers, or their org admin" on users for select using (
  auth_user_id = (select auth.uid())
  or exists (
    select 1 from committee_members mine
    join committee_members theirs on theirs.committee_id = mine.committee_id
    where mine.user_id = (select current_app_user_id()) and theirs.user_id = users.id
  )
  or exists (
    select 1 from committee_members cm
    join committees c on c.id = cm.committee_id
    where cm.user_id = users.id and is_org_admin_of_conference(c.conference_id)
  )
);
drop policy "users insert self" on users;
create policy "users insert self" on users for insert with check (auth_user_id = (select auth.uid()));
drop policy "users update self" on users;
create policy "users update self" on users for update
  using (auth_user_id = (select auth.uid()))
  with check (auth_user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 4. Advisor: index the foreign keys the app filters or joins on.
create index if not exists announcements_conference_idx on announcements (conference_id, created_at desc);
create index if not exists announcements_committee_idx on announcements (committee_id);
create index if not exists attendance_delegate_idx on attendance (delegate_id);
create index if not exists awards_committee_idx on awards (committee_id);
create index if not exists awards_user_idx on awards (user_id);
create index if not exists committee_members_user_idx on committee_members (user_id);
create index if not exists conferences_org_idx on conferences (organization_id);
create index if not exists documents_committee_idx on documents (committee_id, created_at desc);
create index if not exists feedback_from_user_idx on feedback (from_user_id);
create index if not exists invites_committee_idx on invites (committee_id);
create index if not exists motions_delegate_idx on motions (delegate_id);
create index if not exists notes_from_user_idx on notes (from_user_id);
create index if not exists notes_to_user_idx on notes (to_user_id);
create index if not exists org_admins_user_idx on org_admins (user_id);
create index if not exists registrations_committee_idx on registrations (assigned_committee_id);
create index if not exists requests_delegate_idx on requests (delegate_id);
create index if not exists rooms_conference_idx on rooms (conference_id);
create index if not exists schedule_conference_idx on schedule_items (conference_id, start_time);
create index if not exists speakers_session_idx on speakers_list (session_id, list_type, status);
create index if not exists speakers_delegate_idx on speakers_list (delegate_id);
create index if not exists submissions_author_idx on submissions (submitted_by);
create index if not exists votes_delegate_idx on votes (delegate_id);

-- ---------------------------------------------------------------------------
-- 5. A delegate revising their own paper could move it into any committee,
-- or write the chair's comment. Only the content changes on a revision.
create function submissions_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.committee_id is distinct from old.committee_id
     or new.submitted_by is distinct from old.submitted_by
     or new.created_at is distinct from old.created_at then
    raise exception 'A paper stays in its committee and with its author';
  end if;
  if not is_committee_chair(old.committee_id) then
    new.chair_comment := old.chair_comment;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function submissions_guard() from public, anon, authenticated;
create trigger submissions_guard before update on submissions for each row execute function submissions_guard();

-- ---------------------------------------------------------------------------
-- 6. Delegates could approve their own requests (FOR ALL on their rows).
-- They now send a request and withdraw it while it is pending; the chair
-- does the rest.
drop policy "delegates manage their own requests" on requests;
create policy "delegates send requests" on requests for insert
  with check (
    delegate_id = (select current_app_user_id())
    and status = 'pending'
    and is_committee_member(committee_id)
    and not committee_conference_is_archived(committee_id)
  );
create policy "delegates withdraw pending requests" on requests for delete
  using (delegate_id = (select current_app_user_id()) and status = 'pending' and not committee_conference_is_archived(committee_id));

-- A speakers-list entry must belong to a session of its own committee.
create function speakers_list_session_matches()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.session_id is not null and not exists (
    select 1 from sessions s where s.id = new.session_id and s.committee_id = new.committee_id
  ) then
    raise exception 'That session belongs to another committee';
  end if;
  return new;
end;
$$;
revoke execute on function speakers_list_session_matches() from public, anon, authenticated;
create trigger speakers_list_session_matches before insert or update on speakers_list
  for each row execute function speakers_list_session_matches();

-- ---------------------------------------------------------------------------
-- 7. The secretariat could not see what happens in committees it runs: the
-- live dashboard always showed 0 speakers and 0 requests, and archiving a
-- conference hid its own committees, rooms and roster from its admins.
-- Org admins read (never write through these) everything but private notes.
create policy "org admins read rooms" on rooms for select using (is_org_admin_of_conference(conference_id));
create policy "org admins read committees" on committees for select using (is_org_admin_of_conference(conference_id));
create policy "org admins read the schedule" on schedule_items for select using (is_org_admin_of_conference(conference_id));
create policy "org admins read membership" on committee_members for select using (is_org_admin_of_committee(committee_id));
create policy "org admins read invites" on invites for select using (is_org_admin_of_committee(committee_id));
create policy "org admins read speakers lists" on speakers_list for select using (is_org_admin_of_committee(committee_id));
create policy "org admins read motions" on motions for select using (is_org_admin_of_committee(committee_id));
create policy "org admins read votes" on votes for select
  using (exists (select 1 from motions m where m.id = votes.motion_id and is_org_admin_of_committee(m.committee_id)));
create policy "org admins read requests" on requests for select using (is_org_admin_of_committee(committee_id));
create policy "org admins read attendance" on attendance for select using (is_org_admin_of_committee(committee_id));
create policy "org admins read documents" on documents for select using (is_org_admin_of_committee(committee_id));
create policy "org admins read committee announcements" on announcements for select using (is_org_admin_of_conference(conference_id));

-- ---------------------------------------------------------------------------
-- 8. The chair can pause and resume the clock. paused_at is when the
-- current pause began; resuming moves mode_started_at (and the current
-- speaker's called_at) forward by the pause, so every timer stays exact.
alter table sessions add column if not exists paused_at timestamptz;

-- Runs as the caller, so only the committee's chairs (RLS on sessions and
-- speakers_list) can pause or resume.
create function set_session_paused(sess uuid, pause boolean)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  s sessions%rowtype;
  gap interval;
begin
  select * into s from sessions where id = sess;
  if not found then
    raise exception 'no such session';
  end if;
  if pause and s.paused_at is null then
    update sessions set paused_at = now() where id = sess;
  elsif not pause and s.paused_at is not null then
    gap := now() - s.paused_at;
    update sessions set paused_at = null, mode_started_at = mode_started_at + gap where id = sess;
    update speakers_list set called_at = called_at + gap where session_id = sess and status = 'speaking';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. RPCs that replace the service-role key.

-- 9a. Public registration form: only what the form shows.
create function registration_form(conf_id uuid)
returns json
language sql
security definer
stable
set search_path = public
as $$
  select json_build_object(
    'id', c.id,
    'name', c.name,
    'note', c.registration_note,
    'start_date', c.start_date,
    'end_date', c.end_date,
    'open', c.registration_open and coalesce(c.status, '') <> 'archived',
    'committees', coalesce((
      select json_agg(json_build_object('id', m.id, 'name', m.name) order by m.created_at)
      from committees m where m.conference_id = c.id
    ), '[]'::json)
  )
  from conferences c where c.id = conf_id;
$$;

-- 9b. Public registration. Returns 'ok', 'closed', 'invalid', 'duplicate' or 'busy'.
create function submit_registration(
  conf_id uuid,
  p_name text,
  p_email text,
  p_school text default null,
  p_committees uuid[] default '{}',
  p_countries text default null,
  p_experience text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  conf conferences%rowtype;
  clean_name text := left(btrim(coalesce(p_name, '')), 120);
  clean_email text := left(lower(btrim(coalesce(p_email, ''))), 254);
begin
  select * into conf from conferences where id = conf_id;
  if not found or not conf.registration_open or coalesce(conf.status, '') = 'archived' then
    return 'closed';
  end if;
  if clean_name = '' or clean_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    return 'invalid';
  end if;
  -- A flood guard: no real conference gets 30 sign-ups in one minute.
  if (select count(*) from registrations r where r.conference_id = conf_id and r.created_at > now() - interval '1 minute') >= 30 then
    return 'busy';
  end if;
  insert into registrations (conference_id, name, email, school, committee_preferences, delegation_preferences, experience)
  values (
    conf_id,
    clean_name,
    clean_email,
    nullif(left(btrim(coalesce(p_school, '')), 160), ''),
    coalesce((select array_agg(m.id) from committees m where m.conference_id = conf_id and m.id = any(coalesce(p_committees, '{}'))), '{}'),
    nullif(left(btrim(coalesce(p_countries, '')), 400), ''),
    nullif(left(btrim(coalesce(p_experience, '')), 600), '')
  );
  return 'ok';
exception when unique_violation then
  return 'duplicate';
end;
$$;

-- 9c. Room display: what is on the floor, by delegation, never by a person's name.
create function committee_display(comm_id uuid)
returns json
language sql
security definer
stable
set search_path = public
as $$
  with c as (select id, name from committees where id = comm_id),
  s as (
    select * from sessions where committee_id = comm_id and status = 'active'
    order by started_at desc limit 1
  ),
  q as (
    select sl.* from speakers_list sl join s on sl.session_id = s.id
    where sl.status in ('waiting', 'speaking')
      and sl.list_type = case s.mode when 'moderated_caucus' then 'moderated_caucus'::list_type else 'gsl'::list_type end
      and s.mode in ('gsl', 'moderated_caucus')
  ),
  named as (
    select q.status, q.called_at, q.joined_at, cm.delegation
    from q left join committee_members cm on cm.committee_id = comm_id and cm.user_id = q.delegate_id
  )
  select json_build_object(
    'name', c.name,
    'mode', (select mode from s),
    'topic', (select topic from s),
    'mode_started_at', (select mode_started_at from s),
    'paused_at', (select paused_at from s),
    'total_time_seconds', (select total_time_seconds from s),
    'speaking_time_seconds', (select speaking_time_seconds from s),
    'speaking', (select delegation from named where status = 'speaking' limit 1),
    'speaking_called_at', (select called_at from named where status = 'speaking' limit 1),
    'waiting_count', (select count(*) from named where status = 'waiting'),
    'upcoming', coalesce((
      select json_agg(delegation order by joined_at)
      from (select delegation, joined_at from named where status = 'waiting' order by joined_at limit 5) u
    ), '[]'::json)
  )
  from c;
$$;

-- 9d. Join codes. The person claiming one has no membership yet.
create function join_code_info(p_code text)
returns json
language sql
security definer
stable
set search_path = public
as $$
  select json_build_object(
    'role', i.role,
    'committee', m.name,
    'conference', c.name,
    'delegations', coalesce((
      select json_agg(d.name order by d.name) from delegations d
      where d.committee_id = m.id
        and not exists (select 1 from committee_members cm where cm.committee_id = m.id and cm.delegation = d.name)
    ), '[]'::json),
    'has_matrix', exists (select 1 from delegations d where d.committee_id = m.id)
  )
  from invites i
  join committees m on m.id = i.committee_id
  join conferences c on c.id = m.conference_id
  where i.invite_code = p_code and i.status = 'pending' and coalesce(c.status, '') <> 'archived'
    and (select auth.uid()) is not null;
$$;

-- Returns the committee id, or raises 'invalid_code', 'delegation_taken' or 'delegation_required'.
create function claim_join_code(p_code text, p_delegation text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := current_app_user_id();
  inv invites%rowtype;
  clean text := nullif(left(btrim(coalesce(p_delegation, '')), 120), '');
begin
  if me is null then
    raise exception 'not_signed_in';
  end if;
  select i.* into inv from invites i join committees m on m.id = i.committee_id join conferences c on c.id = m.conference_id
  where i.invite_code = p_code and i.status = 'pending' and coalesce(c.status, '') <> 'archived';
  if not found then
    raise exception 'invalid_code';
  end if;
  if exists (select 1 from committee_members where committee_id = inv.committee_id and user_id = me) then
    return inv.committee_id;
  end if;
  if inv.role = 'delegate' then
    if exists (select 1 from delegations d where d.committee_id = inv.committee_id) then
      if clean is null or not exists (select 1 from delegations d where d.committee_id = inv.committee_id and d.name = clean) then
        raise exception 'delegation_required';
      end if;
    end if;
    if clean is not null and exists (select 1 from committee_members cm where cm.committee_id = inv.committee_id and cm.delegation = clean) then
      raise exception 'delegation_taken';
    end if;
  else
    clean := null;
  end if;
  insert into committee_members (committee_id, user_id, role, delegation) values (inv.committee_id, me, inv.role, clean);
  return inv.committee_id;
end;
$$;

-- 9d2. Sign-in: the profile row, from auth.users. The callback used to upsert
-- users itself, which failed for everyone once emails stopped being
-- selectable ("permission denied for table users"): no one could sign in.
create function ensure_my_profile()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  a auth.users%rowtype;
  me uuid;
begin
  select * into a from auth.users where id = (select auth.uid());
  if not found or a.email is null then
    return null;
  end if;
  insert into users (auth_user_id, display_name, email)
  values (
    a.id,
    left(coalesce(nullif(btrim(a.raw_user_meta_data->>'full_name'), ''), nullif(btrim(a.raw_user_meta_data->>'name'), ''), split_part(a.email, '@', 1)), 120),
    a.email
  )
  on conflict (auth_user_id) do update set email = excluded.email
  returning id into me;
  return me;
end;
$$;

-- 9e. Roster invites for the signed-in person's own, confirmed email.
create function claim_my_invites()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := current_app_user_id();
  my_email text;
  inv record;
  claimed int := 0;
begin
  if me is null then
    return 0;
  end if;
  select lower(u.email) into my_email from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
  if my_email is null then
    return 0;
  end if;
  for inv in
    select i.* from invites i join committees m on m.id = i.committee_id join conferences c on c.id = m.conference_id
    where i.status = 'pending' and lower(i.email) = my_email and coalesce(c.status, '') <> 'archived'
  loop
    insert into committee_members (committee_id, user_id, role, delegation)
    values (inv.committee_id, me, inv.role, inv.delegation)
    on conflict (committee_id, user_id) do nothing;
    update invites set status = 'claimed', claimed_at = now() where id = inv.id;
    claimed := claimed + 1;
  end loop;
  return claimed;
end;
$$;

-- 9f. Emails, for the secretariat's roster only.
create function conference_member_emails(conf_id uuid)
returns table (user_id uuid, email text)
language sql
security definer
stable
set search_path = public
as $$
  select distinct u.id, u.email
  from committee_members cm
  join committees m on m.id = cm.committee_id
  join users u on u.id = cm.user_id
  where m.conference_id = conf_id and is_org_admin_of_conference(conf_id);
$$;

-- 9g. Whether a committee has a Drive folder, without exposing the token row.
create function committee_has_drive(comm_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select (is_committee_member(comm_id) or is_org_admin_of_committee(comm_id))
     and exists (select 1 from drive_links where committee_id = comm_id);
$$;

revoke execute on function set_session_paused(uuid, boolean) from public, anon;
revoke execute on function registration_form(uuid) from public;
revoke execute on function submit_registration(uuid, text, text, text, uuid[], text, text) from public;
revoke execute on function committee_display(uuid) from public;
revoke execute on function join_code_info(text) from public, anon;
revoke execute on function claim_join_code(text, text) from public, anon;
revoke execute on function claim_my_invites() from public, anon;
revoke execute on function ensure_my_profile() from public, anon;
revoke execute on function conference_member_emails(uuid) from public, anon;
revoke execute on function committee_has_drive(uuid) from public, anon;
grant execute on function set_session_paused(uuid, boolean) to authenticated;
grant execute on function registration_form(uuid) to anon, authenticated;
grant execute on function submit_registration(uuid, text, text, text, uuid[], text, text) to anon, authenticated;
grant execute on function committee_display(uuid) to anon, authenticated;
grant execute on function join_code_info(text) to authenticated;
grant execute on function claim_join_code(text, text) to authenticated;
grant execute on function claim_my_invites() to authenticated;
grant execute on function ensure_my_profile() to authenticated;
grant execute on function conference_member_emails(uuid) to authenticated;
grant execute on function committee_has_drive(uuid) to authenticated;
