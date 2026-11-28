import { headers } from "next/headers";
import { RegistrationsManager } from "@/components/registrations-manager";
import { requireConferenceAccess } from "@/lib/auth/current-org";
import { normalizeRules } from "@/lib/rules";

export default async function RegistrationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, conference } = await requireConferenceAccess(id);

  const [{ data: conf }, { data: registrations }, { data: committees }] = await Promise.all([
    supabase.from("conferences").select("rules, registration_open, registration_note, awards_published").eq("id", id).single(),
    supabase.from("registrations").select("*").eq("conference_id", id).order("created_at"),
    supabase.from("committees").select("id, name").eq("conference_id", id).order("created_at"),
  ]);
  const ids = (committees ?? []).map((c) => c.id);
  const [{ data: delegations }, { data: members }, { data: invites }] = await Promise.all([
    ids.length ? supabase.from("delegations").select("committee_id, name").in("committee_id", ids).order("name") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("committee_members").select("committee_id, delegation").in("committee_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("invites").select("committee_id, delegation").in("committee_id", ids).eq("status", "pending") : Promise.resolve({ data: [] }),
  ]);
  const taken = new Set(
    [...(members ?? []), ...(invites ?? [])].filter((m) => m.delegation).map((m) => `${m.committee_id}::${(m.delegation as string).toLowerCase()}`),
  );

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "localhost:3000"}`;

  return (
    <RegistrationsManager
      conferenceId={id}
      conferenceName={conference.name}
      registerUrl={`${origin}/register/${id}`}
      settings={{
        registrationOpen: conf?.registration_open ?? false,
        registrationNote: conf?.registration_note ?? "",
        awardsPublished: conf?.awards_published ?? false,
        rules: normalizeRules(conf?.rules),
      }}
      registrations={registrations ?? []}
      committees={(committees ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        freeDelegations: (delegations ?? []).filter((d) => d.committee_id === c.id && !taken.has(`${c.id}::${d.name.toLowerCase()}`)).map((d) => d.name),
      }))}
    />
  );
}
