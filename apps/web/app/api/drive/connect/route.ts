import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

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

  const authorizeUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizeUrl.searchParams.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID!);
  authorizeUrl.searchParams.set("redirect_uri", process.env.GOOGLE_OAUTH_REDIRECT_URI!);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", DRIVE_SCOPE);
  authorizeUrl.searchParams.set("access_type", "offline");
  authorizeUrl.searchParams.set("prompt", "consent");
  authorizeUrl.searchParams.set("state", committeeId);

  return NextResponse.redirect(authorizeUrl.toString());
}
