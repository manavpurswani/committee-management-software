-- The "delegates manage their own X" policies added in the initial RLS
-- migration only verified delegate_id/uploaded_by = current_app_user_id() —
-- they never checked the row's committee_id is a committee the caller
-- actually belongs to. Since RLS policies are OR'd (permissive), that was
-- enough on its own to let any authenticated delegate write a row (vote,
-- motion, speakers_list entry, request, attendance, document) into ANY
-- committee, in any organization, just by knowing its UUID — a cross-tenant
-- write bypassing the isolation guarantee. Add is_committee_member() to
-- every one of these policies.

drop policy "delegates manage their own speakers list entry" on speakers_list;
create policy "delegates manage their own speakers list entry"
on speakers_list for all
using (delegate_id = current_app_user_id() and is_committee_member(committee_id))
with check (delegate_id = current_app_user_id() and is_committee_member(committee_id));

drop policy "delegates manage their own motions" on motions;
create policy "delegates manage their own motions"
on motions for all
using (delegate_id = current_app_user_id() and is_committee_member(committee_id))
with check (delegate_id = current_app_user_id() and is_committee_member(committee_id));

-- votes has no committee_id of its own — scope through the parent motion,
-- same join the pre-existing "committee members read votes" policy uses.
drop policy "delegates cast their own vote" on votes;
create policy "delegates cast their own vote"
on votes for all
using (
  delegate_id = current_app_user_id()
  and exists (select 1 from motions m where m.id = votes.motion_id and is_committee_member(m.committee_id))
)
with check (
  delegate_id = current_app_user_id()
  and exists (select 1 from motions m where m.id = votes.motion_id and is_committee_member(m.committee_id))
);

drop policy "delegates manage their own requests" on requests;
create policy "delegates manage their own requests"
on requests for all
using (delegate_id = current_app_user_id() and is_committee_member(committee_id))
with check (delegate_id = current_app_user_id() and is_committee_member(committee_id));

drop policy "delegates manage their own attendance" on attendance;
create policy "delegates manage their own attendance"
on attendance for all
using (delegate_id = current_app_user_id() and is_committee_member(committee_id))
with check (delegate_id = current_app_user_id() and is_committee_member(committee_id));

drop policy "uploaders manage their own documents" on documents;
create policy "uploaders manage their own documents"
on documents for all
using (uploaded_by = current_app_user_id() and is_committee_member(committee_id))
with check (uploaded_by = current_app_user_id() and is_committee_member(committee_id));
