import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(next: string | null) {
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")) {
    return next;
  }
  return "/admin";
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(`${origin}/sign-in`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    // Usually an old or already-used link, or a link opened in another browser.
    return NextResponse.redirect(`${origin}/sign-in?error=link_expired${next !== "/admin" ? `&next=${encodeURIComponent(next)}` : ""}`);
  }

  // Creates or refreshes the profile row on every sign-in, then turns any
  // roster invites sent to this (confirmed) email into memberships.
  const { data: profileId, error: profileError } = await supabase.rpc("ensure_my_profile");
  if (profileError || !profileId) {
    console.error("auth callback: profile failed", profileError?.code);
    return NextResponse.redirect(`${origin}/sign-in?error=profile`);
  }
  await supabase.rpc("claim_my_invites");

  return NextResponse.redirect(`${origin}${next}`);
}
