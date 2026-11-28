"use server";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

export interface RegisterState {
  ok: boolean;
  error: "closed" | "invalid" | "duplicate" | "failed" | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Public delegate registration. Uses the service role because sign-ups
 * come from people without accounts, so it checks for itself that this
 * conference is open for registration and only ever inserts a pending row.
 */
export async function register(conferenceId: string, _prev: RegisterState, form: FormData): Promise<RegisterState> {
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const school = String(form.get("school") ?? "").trim().slice(0, 160) || null;
  const delegationPreferences = String(form.get("countries") ?? "").trim().slice(0, 400) || null;
  const experience = String(form.get("experience") ?? "").trim().slice(0, 600) || null;
  const committees = form.getAll("committees").map(String).slice(0, 5);
  if (!name || !EMAIL.test(email)) return { ok: false, error: "invalid" };
  // Honeypot: a field people can't see; bots fill it in.
  if (String(form.get("website") ?? "")) return { ok: true, error: null };

  const supabase = createServiceRoleClient();
  const { data: conference } = await supabase.from("conferences").select("id, registration_open, status").eq("id", conferenceId).maybeSingle();
  if (!conference || !conference.registration_open || conference.status === "archived") return { ok: false, error: "closed" };

  const { data: valid } = committees.length
    ? await supabase.from("committees").select("id").eq("conference_id", conferenceId).in("id", committees)
    : { data: [] as { id: string }[] };

  const { error } = await supabase.from("registrations").insert({
    conference_id: conferenceId,
    name,
    email,
    school,
    delegation_preferences: delegationPreferences,
    experience,
    committee_preferences: (valid ?? []).map((c) => c.id),
  });
  if (error) return { ok: false, error: error.code === "23505" ? "duplicate" : "failed" };
  return { ok: true, error: null };
}
