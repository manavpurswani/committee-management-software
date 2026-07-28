-- M7: archiving a conference (conferences.status = 'archived') should freeze
-- its data — no further writes to anything nested under it, from org admins
-- or from chairs/delegates. Reads are untouched (an archived conference's
-- history still needs to be viewable/exportable). The conferences row
-- itself is deliberately NOT frozen here, so an admin can still flip status
-- back off 'archived' — freezing that row too would make archiving
-- irreversible through the UI.

create function conference_is_archived(conf_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce((select status = 'archived' from conferences where id = conf_id), false);
$$;

create function committee_conference_is_archived(comm_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select conference_is_archived(committee_conference_id(comm_id));
$$;

-- rooms, committees, schedule_items — conference_id directly on the row
drop policy "org admins manage rooms" on rooms;
create policy "org admins manage rooms"
on rooms for all
using (is_org_admin_of_conference(conference_id) and not conference_is_archived(conference_id));

drop policy "org admins manage committees" on committees;
create policy "org admins manage committees"
on committees for all
using (is_org_admin_of_conference(conference_id) and not conference_is_archived(conference_id));

drop policy "org admins manage schedule" on schedule_items;
create policy "org admins manage schedule"
on schedule_items for all
using (is_org_admin_of_conference(conference_id) and not conference_is_archived(conference_id));

-- committee_members, invites, sessions — committee_id on the row
drop policy "org admins manage committee membership" on committee_members;
create policy "org admins manage committee membership"
on committee_members for all
using (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id));

drop policy "org admins manage invites" on invites;
create policy "org admins manage invites"
on invites for all
using (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id));

drop policy "chairs manage sessions" on sessions;
create policy "chairs manage sessions"
on sessions for all
using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));

-- speakers_list / motions / requests / attendance / documents
drop policy "delegates manage their own speakers list entry" on speakers_list;
create policy "delegates manage their own speakers list entry"
on speakers_list for all
using (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
)
with check (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
);

drop policy "chairs manage speakers list" on speakers_list;
create policy "chairs manage speakers list"
on speakers_list for all
using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));

drop policy "delegates manage their own motions" on motions;
create policy "delegates manage their own motions"
on motions for all
using (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
)
with check (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
);

drop policy "chairs manage motions" on motions;
create policy "chairs manage motions"
on motions for all
using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));

drop policy "delegates cast their own vote" on votes;
create policy "delegates cast their own vote"
on votes for all
using (
  delegate_id = current_app_user_id()
  and exists (
    select 1 from motions m
    where m.id = votes.motion_id
    and is_committee_member(m.committee_id)
    and not committee_conference_is_archived(m.committee_id)
  )
)
with check (
  delegate_id = current_app_user_id()
  and exists (
    select 1 from motions m
    where m.id = votes.motion_id
    and is_committee_member(m.committee_id)
    and not committee_conference_is_archived(m.committee_id)
  )
);

drop policy "chairs manage votes" on votes;
create policy "chairs manage votes"
on votes for all
using (
  exists (
    select 1 from motions m
    where m.id = votes.motion_id
    and is_committee_chair(m.committee_id)
    and not committee_conference_is_archived(m.committee_id)
  )
);

drop policy "delegates manage their own requests" on requests;
create policy "delegates manage their own requests"
on requests for all
using (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
)
with check (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
);

drop policy "chairs manage requests" on requests;
create policy "chairs manage requests"
on requests for all
using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));

drop policy "delegates manage their own attendance" on attendance;
create policy "delegates manage their own attendance"
on attendance for all
using (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
)
with check (
  delegate_id = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
);

drop policy "chairs manage attendance" on attendance;
create policy "chairs manage attendance"
on attendance for all
using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));

drop policy "uploaders manage their own documents" on documents;
create policy "uploaders manage their own documents"
on documents for all
using (
  uploaded_by = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
)
with check (
  uploaded_by = current_app_user_id()
  and is_committee_member(committee_id)
  and not committee_conference_is_archived(committee_id)
);

drop policy "chairs manage documents" on documents;
create policy "chairs manage documents"
on documents for all
using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));

-- announcements — conference-wide (org admin) and committee-specific (chair)
drop policy "org admins manage conference-wide announcements" on announcements;
create policy "org admins manage conference-wide announcements"
on announcements for all
using (
  committee_id is null
  and is_org_admin_of_conference(conference_id)
  and not conference_is_archived(conference_id)
)
with check (
  committee_id is null
  and is_org_admin_of_conference(conference_id)
  and not conference_is_archived(conference_id)
);

drop policy "chairs manage their committee announcements" on announcements;
create policy "chairs manage their committee announcements"
on announcements for all
using (
  committee_id is not null
  and is_committee_chair(committee_id)
  and not committee_conference_is_archived(committee_id)
)
with check (
  committee_id is not null
  and is_committee_chair(committee_id)
  and not committee_conference_is_archived(committee_id)
);

-- drive_links — no new Drive connections against an archived conference
drop policy "chair manages their own drive link" on drive_links;
create policy "chair manages their own drive link"
on drive_links for all
using (chair_id = current_app_user_id() and not committee_conference_is_archived(committee_id))
with check (chair_id = current_app_user_id() and not committee_conference_is_archived(committee_id));
