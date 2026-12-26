import { admin, ensureUser } from "./helpers";

export const COUNTRIES = [
  "Argentina", "Brazil", "Canada", "Chile", "China", "Egypt", "France", "Germany",
  "India", "Japan", "Kenya", "Mexico", "Nigeria", "Norway", "Peru", "South Africa",
];

export interface Seeded {
  prefix: string;
  orgId: string;
  conferenceId: string;
  committeeId: string;
  sessionId: string;
  emails: { sg: string; chair: string; cochair: string; delegates: string[] };
}

/**
 * A small synthetic conference: one organization, one conference, a General
 * Assembly committee with a 16-country matrix, a chair, a co-chair and
 * `delegateCount` delegates holding the first countries. Every name and
 * address is invented (example.test).
 */
export async function seedConference(delegateCount = 8, mode: "gsl" | "not_started" = "gsl"): Promise<Seeded> {
  const sb = admin();
  const prefix = `t${Date.now().toString(36)}`;
  const emails = {
    sg: `${prefix}-sg@example.test`,
    chair: `${prefix}-chair@example.test`,
    cochair: `${prefix}-cochair@example.test`,
    delegates: Array.from({ length: delegateCount }, (_, i) => `${prefix}-d${i + 1}@example.test`),
  };
  await ensureUser(emails.sg, "Sam Secretary");
  await ensureUser(emails.chair, "Chair Rivera");
  await ensureUser(emails.cochair, "Chair Okafor");
  for (const [i, e] of emails.delegates.entries()) await ensureUser(e, `Delegate ${i + 1}`);

  const { data: users } = await sb.from("users").select("id, email").like("email", `${prefix}-%`);
  const idOf = (e: string) => users!.find((u) => u.email === e)!.id;

  const { data: org } = await sb.from("organizations").insert({ name: `Example MUN ${prefix}`, slug: `example-${prefix}` }).select("id").single();
  await sb.from("org_admins").insert({ organization_id: org!.id, user_id: idOf(emails.sg) });
  const { data: conf } = await sb
    .from("conferences")
    .insert({ organization_id: org!.id, name: "Example MUN 2027", venue_name: "Example High School", start_date: "2027-03-12", end_date: "2027-03-13", registration_open: true })
    .select("id")
    .single();
  const { data: room } = await sb.from("rooms").insert({ conference_id: conf!.id, name: "Room 101" }).select("id").single();
  const { data: committee } = await sb
    .from("committees")
    .insert({ conference_id: conf!.id, name: "General Assembly", room_id: room!.id, capacity: 30 })
    .select("id")
    .single();
  await sb.from("committee_topics").insert([
    { committee_id: committee!.id, position: 0, title: "Access to clean water" },
    { committee_id: committee!.id, position: 1, title: "Regulating autonomous weapons" },
  ]);
  await sb.from("delegations").insert(COUNTRIES.map((name) => ({ committee_id: committee!.id, name })));
  await sb.from("committee_members").insert([
    { committee_id: committee!.id, user_id: idOf(emails.chair), role: "chair" },
    { committee_id: committee!.id, user_id: idOf(emails.cochair), role: "chair" },
    ...emails.delegates.map((e, i) => ({ committee_id: committee!.id, user_id: idOf(e), role: "delegate", delegation: COUNTRIES[i] })),
  ]);
  const { data: session } = await sb
    .from("sessions")
    .insert({ committee_id: committee!.id, mode, speaking_time_seconds: 60, status: "active" })
    .select("id")
    .single();
  return { prefix, orgId: org!.id, conferenceId: conf!.id, committeeId: committee!.id, sessionId: session!.id, emails };
}
