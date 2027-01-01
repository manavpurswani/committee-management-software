import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createDriveFolder } from "@/lib/drive/client";
import { encryptToken } from "@/lib/drive/encryption";
import { createClient } from "@/lib/supabase/server";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const OAUTH_STATE_COOKIE = "drive_oauth_state";

/** Constant-time comparison, so response time says nothing about how much of the nonce matched. */
function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const [nonce, committeeId] = state?.split(".") ?? [];

  if (!code || !nonce || !committeeId) {
    return NextResponse.json({ error: "missing_code_or_state" }, { status: 400 });
  }

  // The chair-membership check below proves the current session can act on
  // this committee, but not that THIS session is the one that started this
  // OAuth flow — an attacker could feed a victim chair a callback URL built
  // from the attacker's own authorization code (login/account-swap CSRF).
  // Comparing the state nonce against the httpOnly cookie set in /connect
  // closes that: only the browser that initiated the flow holds it.
  const expectedNonce = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!expectedNonce || !nonce || !sameSecret(expectedNonce, nonce)) {
    return NextResponse.json({ error: "invalid_state" }, { status: 400 });
  }

  // The nonce has done its job (or is about to) — one-time use, so clear it
  // regardless of which path below the flow takes from here.
  function redirect(url: string) {
    const response = NextResponse.redirect(url);
    response.cookies.delete(OAUTH_STATE_COOKIE);
    return response;
  }

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return redirect(`${origin}/sign-in`);
  }

  const { data: appUser } = await supabase
    .from("users")
    .select("id")
    .eq("auth_user_id", authUser.id)
    .single();

  // Re-verify chair status independently of the state param — the state
  // only tells us which committee was requested, it isn't trusted as proof
  // of authorization on its own.
  const { data: membership } = appUser
    ? await supabase
        .from("committee_members")
        .select("role")
        .eq("committee_id", committeeId)
        .eq("user_id", appUser.id)
        .maybeSingle()
    : { data: null };

  if (!membership || membership.role !== "chair" || !appUser) {
    return NextResponse.json({ error: "not_a_chair" }, { status: 403 });
  }

  const tokenResponse = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      code,
      grant_type: "authorization_code",
      redirect_uri: process.env.GOOGLE_OAUTH_REDIRECT_URI!,
    }),
  });

  if (!tokenResponse.ok) {
    return redirect(`${origin}/committee/${committeeId}?drive_error=token_exchange`);
  }

  const tokens = (await tokenResponse.json()) as {
    access_token: string;
    refresh_token?: string;
  };

  if (!tokens.refresh_token) {
    // Google omits refresh_token on a repeat consent unless prompt=consent
    // forced re-issuance (which we do send) — if it's still missing here,
    // there's nothing safe to store, so send the chair back to retry.
    return redirect(`${origin}/committee/${committeeId}?drive_error=no_refresh_token`);
  }

  const { data: committee } = await supabase
    .from("committees")
    .select("name, conference_id")
    .eq("id", committeeId)
    .single();

  const { data: conference } = committee
    ? await supabase.from("conferences").select("name").eq("id", committee.conference_id).single()
    : { data: null };

  const folderName = `Dais · ${committee?.name ?? "Committee"} · ${conference?.name ?? "Conference"}`;
  const folderId = await createDriveFolder(tokens.access_token, folderName);

  await supabase.from("drive_links").upsert(
    {
      committee_id: committeeId,
      chair_id: appUser.id,
      drive_folder_id: folderId,
      oauth_refresh_token_encrypted: encryptToken(tokens.refresh_token),
    },
    { onConflict: "committee_id" }
  );

  return redirect(`${origin}/committee/${committeeId}?drive_connected=1`);
}
