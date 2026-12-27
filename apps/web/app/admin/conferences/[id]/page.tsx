import { ConferenceEditForm } from "@/components/conference-edit-form";
import { DeleteConference } from "@/components/delete-conference";
import { SetupChecklist } from "@/components/setup-checklist";
import { requireConferenceAccess } from "@/lib/auth/current-org";

export default async function ConferenceOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, conference } = await requireConferenceAccess(id);

  const [{ data: committees }, { count: scheduleItems }] = await Promise.all([
    supabase.from("committees").select("id").eq("conference_id", id),
    supabase.from("schedule_items").select("id", { count: "exact", head: true }).eq("conference_id", id),
  ]);
  const ids = (committees ?? []).map((c) => c.id);
  const [{ data: delegations }, { data: members }, { data: invites }] = ids.length
    ? await Promise.all([
        supabase.from("delegations").select("committee_id").in("committee_id", ids),
        supabase.from("committee_members").select("committee_id, role").in("committee_id", ids),
        supabase.from("invites").select("committee_id, role").in("committee_id", ids).eq("status", "pending"),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  const people = [...(members ?? []), ...(invites ?? [])];
  const rules = (conference.rules ?? {}) as Record<string, unknown>;

  const state = {
    committees: ids.length,
    committeesWithCountries: new Set((delegations ?? []).map((d) => d.committee_id)).size,
    rulesChosen: Object.keys(rules).length > 0,
    committeesWithChair: new Set(people.filter((p) => p.role === "chair").map((p) => p.committee_id)).size,
    delegates: people.filter((p) => p.role === "delegate").length,
    registrationOpen: Boolean(conference.registration_open),
    scheduleItems: scheduleItems ?? 0,
  };

  return (
    <div className="flex flex-col gap-10">
      <SetupChecklist conferenceId={id} state={state} />
      <ConferenceEditForm conference={conference} />
      <DeleteConference conferenceId={conference.id} name={conference.name} />
    </div>
  );
}
