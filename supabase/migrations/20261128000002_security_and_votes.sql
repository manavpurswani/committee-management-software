-- Security review fixes (2026-11-28) and vote results.
--
-- Delegate policies were FOR ALL on their own rows, which let a delegate
-- approve their own motion, put it to a vote, vote after a vote closed,
-- mark themselves present-and-voting, or backdate a speakers-list entry to
-- jump the queue. Delegates now get exactly the writes the app performs.

-- ---------------------------------------------------------------- motions
drop policy "delegates manage their own motions" on motions;
create policy "delegates raise motions" on motions for insert
  with check (
    delegate_id = current_app_user_id()
    and status = 'pending'
    and is_committee_member(committee_id)
    and not committee_conference_is_archived(committee_id)
  );
create policy "delegates withdraw their pending motions" on motions for delete
  using (delegate_id = current_app_user_id() and status = 'pending' and not committee_conference_is_archived(committee_id));

alter table motions add column result text check (result in ('passed', 'failed'));
alter table motions add column vote_tally jsonb;

-- ------------------------------------------------------------------ votes
drop policy "delegates cast their own vote" on votes;
create function can_vote_on(motion uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from motions m
    join committee_members cm on cm.committee_id = m.committee_id
    where m.id = motion
      and m.status = 'in_vote'
      and cm.user_id = current_app_user_id()
      and cm.role = 'delegate'
      and not committee_conference_is_archived(m.committee_id)
  );
$$;
create policy "delegates vote while the vote is open" on votes for insert
  with check (delegate_id = current_app_user_id() and can_vote_on(motion_id));
create policy "delegates change their vote while it is open" on votes for update
  using (delegate_id = current_app_user_id() and can_vote_on(motion_id))
  with check (delegate_id = current_app_user_id() and can_vote_on(motion_id));

-- ------------------------------------------------------------- attendance
-- Only the chair takes attendance, so quorum can't be self-reported.
drop policy "delegates manage their own attendance" on attendance;

-- ---------------------------------------------------------- speakers list
drop policy "delegates manage their own speakers list entry" on speakers_list;
create policy "delegates join the speakers list" on speakers_list for insert
  with check (
    delegate_id = current_app_user_id()
    and status = 'waiting'
    and is_committee_member(committee_id)
    and not committee_conference_is_archived(committee_id)
  );
create policy "delegates withdraw from the speakers list" on speakers_list for update
  using (delegate_id = current_app_user_id() and status = 'waiting' and not committee_conference_is_archived(committee_id))
  with check (delegate_id = current_app_user_id() and status = 'withdrawn');

-- Motion order comes from created_at, so the server sets it. (The speakers_list trigger
-- here was wrong: see 20261129000001.)
create function stamp_created_at()
returns trigger
language plpgsql
as $$
begin
  new.created_at := now();
  return new;
end;
$$;
create trigger speakers_list_stamp before insert on speakers_list for each row execute function stamp_created_at();
create trigger motions_stamp before insert on motions for each row execute function stamp_created_at();

-- ------------------------------------------------------------------ notes
-- Chairs may hold or release a note, never rewrite or delete it.
drop policy "chairs read and hold notes" on notes;
create policy "chairs hold or release notes" on notes for update
  using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id))
  with check (is_committee_chair(committee_id));
create function notes_only_status_changes()
returns trigger
language plpgsql
as $$
begin
  if new.body is distinct from old.body
     or new.from_user_id is distinct from old.from_user_id
     or new.to_user_id is distinct from old.to_user_id
     or new.committee_id is distinct from old.committee_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Only a note''s status can change';
  end if;
  return new;
end;
$$;
create trigger notes_status_only before update on notes for each row execute function notes_only_status_changes();

-- --------------------------------------------------------------- feedback
-- Chairs can't rate their own chairing.
drop policy "members give feedback once per topic" on feedback;
create policy "delegates give feedback once per topic" on feedback for insert
  with check (
    from_user_id = current_app_user_id()
    and exists (select 1 from committee_members cm where cm.committee_id = feedback.committee_id and cm.user_id = current_app_user_id() and cm.role <> 'chair')
    and not committee_conference_is_archived(committee_id)
  );

-- ------------------------------------------------------------------ users
-- Committee peers can read each other's names, never emails (delegates are
-- often minors). Org admins read emails on the server after an admin check.
revoke select on users from anon, authenticated;
grant select (id, auth_user_id, display_name, preferred_interface_language, created_at) on users to anon, authenticated;

-- --------------------------------------------------------------- sessions
-- One active session per committee, even if two co-chairs open the console at once.
create unique index one_active_session_per_committee on sessions (committee_id) where status = 'active';
