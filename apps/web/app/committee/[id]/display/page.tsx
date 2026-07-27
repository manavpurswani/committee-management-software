import { notFound } from "next/navigation";
import { DisplayView } from "@/components/display-view";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

// Public, no-auth, read-only — meant for a room projector (Section 8). It
// deliberately bypasses requireCommitteeAccess and reads via the
// service-role client instead of RLS, since there's no signed-in user to
// scope against here. Only the minimal "what's on the floor right now"
// fields are selected — no motions, votes, requests, or documents — so
// this route can't be used to read anything beyond what's already visible
// to everyone in the room.
export default async function CommitteeDisplayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createServiceRoleClient();

  const { data: committee } = await supabase
    .from("committees")
    .select("id, name")
    .eq("id", id)
    .maybeSingle();

  if (!committee) {
    notFound();
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("*")
    .eq("committee_id", id)
    .eq("status", "active")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const currentListType =
    session?.mode === "gsl" ? "gsl" : session?.mode === "moderated_caucus" ? "moderated_caucus" : null;

  let speakingName: string | null = null;
  let speakingCalledAt: string | null = null;
  let waitingCount = 0;

  if (session && currentListType) {
    const { data: speakerRows } = await supabase
      .from("speakers_list")
      .select("delegate_id, status, called_at")
      .eq("session_id", session.id)
      .eq("list_type", currentListType)
      .in("status", ["waiting", "speaking"]);

    waitingCount = (speakerRows ?? []).filter((row) => row.status === "waiting").length;
    const speaking = (speakerRows ?? []).find((row) => row.status === "speaking");

    if (speaking?.delegate_id) {
      const { data: delegateUser } = await supabase
        .from("users")
        .select("display_name")
        .eq("id", speaking.delegate_id)
        .maybeSingle();
      speakingName = delegateUser?.display_name ?? null;
      speakingCalledAt = speaking.called_at;
    }
  }

  return (
    <DisplayView
      committeeName={committee.name}
      mode={session?.mode ?? null}
      topic={session?.topic ?? null}
      modeStartedAt={session?.mode_started_at ?? null}
      totalTimeSeconds={session?.total_time_seconds ?? null}
      speakingTimeSeconds={session?.speaking_time_seconds ?? null}
      speakingName={speakingName}
      speakingCalledAt={speakingCalledAt}
      waitingCount={waitingCount}
    />
  );
}
