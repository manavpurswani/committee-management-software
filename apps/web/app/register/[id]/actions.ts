"use server";

import { createClient } from "@/lib/supabase/server";

export interface RegisterState {
  ok: boolean;
  error: "closed" | "invalid" | "duplicate" | "busy" | "failed" | null;
}

/**
 * Public delegate registration. The database function checks that the
 * conference is open, validates every field and only ever inserts a
 * pending row, so this runs with the public key, not the service role.
 */
export async function register(conferenceId: string, _prev: RegisterState, form: FormData): Promise<RegisterState> {
  // Honeypot: a field people can't see; bots fill it in.
  if (String(form.get("website") ?? "")) return { ok: true, error: null };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_registration", {
    conf_id: conferenceId,
    p_name: String(form.get("name") ?? ""),
    p_email: String(form.get("email") ?? ""),
    p_school: String(form.get("school") ?? "") || null,
    p_committees: form.getAll("committees").map(String).slice(0, 5),
    p_countries: String(form.get("countries") ?? "") || null,
    p_experience: String(form.get("experience") ?? "") || null,
  });
  if (error || !data) return { ok: false, error: "failed" };
  return data === "ok" ? { ok: true, error: null } : { ok: false, error: data };
}
