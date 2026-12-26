import { SecretariatDashboard, type CommitteeStatus } from "@/components/secretariat-dashboard";
import { requireConferenceAccess } from "@/lib/auth/current-org";

const STUCK_THRESHOLD_MS = 5 * 60 * 1000;

/** Requests older than this have waited too long for a chair. */
function stuckCutoff() {
  return Date.now() - STUCK_THRESHOLD_MS;
}

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase } = await requireConferenceAccess(id);

  const { data: committees } = await supabase
    .from("committees")
    .select("id, name")
    .eq("conference_id", id)
    .order("created_at", { ascending: true });

  const statuses: CommitteeStatus[] = await Promise.all(
    (committees ?? []).map(async (committee) => {
      const { data: session } = await supabase
        .from("sessions")
        .select("id, mode")
        .eq("committee_id", committee.id)
        .eq("status", "active")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { count: speakerCount } = session
        ? await supabase
            .from("speakers_list")
            .select("id", { count: "exact", head: true })
            .eq("session_id", session.id)
            .eq("status", "waiting")
        : { count: 0 };

      const { data: pendingRequests } = await supabase
        .from("requests")
        .select("created_at")
        .eq("committee_id", committee.id)
        .eq("status", "pending");

      const cutoff = stuckCutoff();
      const hasStuckRequest = (pendingRequests ?? []).some(
        (request) => new Date(request.created_at).getTime() < cutoff
      );

      return {
        id: committee.id,
        name: committee.name,
        mode: session?.mode ?? null,
        speakerCount: speakerCount ?? 0,
        pendingRequestCount: pendingRequests?.length ?? 0,
        hasStuckRequest,
      };
    })
  );

  return <SecretariatDashboard committees={statuses} />;
}
