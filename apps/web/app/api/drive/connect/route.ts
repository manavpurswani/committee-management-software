import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const OAUTH_STATE_COOKIE = "drive_oauth_state";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const committeeId = searchParams.get("committee_id");

  if (!committeeId) {
    return NextResponse.json({ error: "missing_committee_id" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return NextResponse.redirect(`${origin}/sign-in`);
  }

  const { data: appUser } = await supabase
    .from("users")
    .select("id")
    .eq("auth_user_id", authUser.id)
    .single();

  const { data: membership } = appUser
    ? await supabase
        .from("committee_members")
        .select("role")
        .eq("committee_id", committeeId)
        .eq("user_id", appUser.id)
        .maybeSingle()
    : { data: null };

  if (!membership || membership.role !== "chair") {
    return NextResponse.json({ error: "not_a_chair" }, { status: 403 });
  }

  // The state param round-trips through Google verbatim, but an attacker can
  // also set it to anything when crafting a callback URL — it isn't proof on
  // its own that this session is the one that started this OAuth flow. A
  // random nonce, held only in an httpOnly cookie and compared back on
  // /callback, closes that gap (otherwise an attacker could get their own
  // Drive tokens bound to a victim chair's committee — see callback route).
  const nonce = randomBytes(16).toString("hex");

  const authorizeUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizeUrl.searchParams.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID!);
  authorizeUrl.searchParams.set("redirect_uri", process.env.GOOGLE_OAUTH_REDIRECT_URI!);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", DRIVE_SCOPE);
  authorizeUrl.searchParams.set("access_type", "offline");
  authorizeUrl.searchParams.set("prompt", "consent");
  authorizeUrl.searchParams.set("state", `${nonce}.${committeeId}`);

  const response = NextResponse.redirect(authorizeUrl.toString());
  response.cookies.set(OAUTH_STATE_COOKIE, nonce, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/api/drive",
  });
  return response;
}
