import { RosterManager } from "@/components/roster-manager";
import { requireConferenceAccess } from "@/lib/auth/current-org";
import type { Database } from "@/lib/supabase/database.types";

type Invite = Database["public"]["Tables"]["invites"]["Row"];

export default async function RosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ committee?: string }>;
}) {
  const { id } = await params;
  const { committee: requestedCommitteeId } = await searchParams;
  const { supabase } = await requireConferenceAccess(id);

  const { data: conference } = await supabase.from("conferences").select("name").eq("id", id).single();
  const { data: committees } = await supabase
    .from("committees")
    .select("id, name")
    .eq("conference_id", id)
    .order("created_at", { ascending: true });

  const activeCommitteeId =
    requestedCommitteeId && committees?.some((c) => c.id === requestedCommitteeId)
      ? requestedCommitteeId
      : (committees?.[0]?.id ?? null);

  let invites: Invite[] = [];
  let members: {
    id: string;
    role: Database["public"]["Tables"]["committee_members"]["Row"]["role"];
    delegation: string | null;
    displayName: string | null;
    email: string | null;
  }[] = [];

  if (activeCommitteeId) {
    const [{ data: inviteRows }, { data: memberRows }] = await Promise.all([
      supabase
        .from("invites")
        .select("*")
        .eq("committee_id", activeCommitteeId)
        .order("created_at", { ascending: false }),
      supabase
        .from("committee_members")
        .select("*")
        .eq("committee_id", activeCommitteeId)
        .order("created_at", { ascending: true }),
    ]);

    invites = inviteRows ?? [];

    const userIds = (memberRows ?? [])
      .map((row) => row.user_id)
      .filter((value): value is string => Boolean(value));

    // Peers never see emails (delegates are often minors); the database gives them to this conference's admins only.
    const [{ data: userRows }, { data: emailRows }] =
      userIds.length > 0
        ? await Promise.all([
            supabase.from("users").select("id, display_name").in("id", userIds),
            supabase.rpc("conference_member_emails", { conf_id: id }),
          ])
        : [{ data: [] }, { data: [] }];

    members = (memberRows ?? []).map((row) => {
      const user = userRows?.find((u) => u.id === row.user_id);
      return {
        id: row.id,
        role: row.role,
        delegation: row.delegation,
        displayName: user?.display_name ?? null,
        email: emailRows?.find((e) => e.user_id === row.user_id)?.email ?? null,
      };
    });
  }

  return (
    <RosterManager
      conferenceName={conference?.name ?? ""}
      committees={committees ?? []}
      activeCommitteeId={activeCommitteeId}
      invites={invites}
      members={members}
    />
  );
}
