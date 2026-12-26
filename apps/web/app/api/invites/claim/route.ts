import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const KNOWN_ERRORS = ["invalid_code", "delegation_taken", "delegation_required", "not_signed_in"] as const;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const code = body?.code;
  const delegation = body?.delegation;

  if (typeof code !== "string" || !code || code.length > 64) {
    return NextResponse.json({ error: "missing_code" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: committeeId, error } = await supabase.rpc("claim_join_code", {
    p_code: code,
    p_delegation: typeof delegation === "string" && delegation ? delegation.slice(0, 120) : null,
  });

  if (error || !committeeId) {
    const known = KNOWN_ERRORS.find((k) => error?.message?.includes(k));
    return NextResponse.json({ error: known ?? "failed" }, { status: known === "not_signed_in" ? 401 : 400 });
  }

  return NextResponse.json({ committeeId });
}
