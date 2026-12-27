import { MatrixManager } from "@/components/matrix-manager";
import { requireConferenceAccess } from "@/lib/auth/current-org";

export default async function MatrixPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceAccess(id);

  const { data: committees } = await supabase.from("committees").select("id, name, interface_language").eq("conference_id", id).order("created_at");
  const ids = (committees ?? []).map((c) => c.id);
  const [{ data: topics }, { data: delegations }, { data: members }, { data: invites }] = await Promise.all([
    ids.length ? supabase.from("committee_topics").select("*").in("committee_id", ids).order("position") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("delegations").select("*").in("committee_id", ids).order("name") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("committee_members").select("committee_id, delegation").in("committee_id", ids).eq("role", "delegate") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("invites").select("committee_id, delegation, status").in("committee_id", ids).eq("status", "pending") : Promise.resolve({ data: [] }),
  ]);

  // A delegation is taken once someone holds it, or a pending invite is for it.
  const taken = new Set(
    [...(members ?? []), ...(invites ?? [])]
      .filter((m) => m.delegation)
      .map((m) => `${m.committee_id}::${(m.delegation as string).toLowerCase()}`),
  );

  return (
    <MatrixManager
      committees={(committees ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        language: c.interface_language,
        topics: (topics ?? []).filter((t) => t.committee_id === c.id),
        delegations: (delegations ?? [])
          .filter((d) => d.committee_id === c.id)
          .map((d) => ({ id: d.id, name: d.name, taken: taken.has(`${c.id}::${d.name.toLowerCase()}`) })),
      }))}
    />
  );
}
