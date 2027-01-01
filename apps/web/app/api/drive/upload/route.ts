import { NextResponse } from "next/server";
import { DriveReauthRequiredError, getAccessToken, uploadFileToDrive } from "@/lib/drive/client";
import { checkUpload, MAX_UPLOAD_BYTES } from "@/lib/drive/file-check";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { DocType } from "@/lib/supabase/database.types";

const VALID_DOC_TYPES: DocType[] = ["resolution", "amendment", "position_paper", "other"];

export async function POST(request: Request) {
  // Refuse an oversized body before reading it (the form adds a little on top of the file).
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "too_large" }, { status: 413 });
  }
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const committeeId = formData.get("committeeId");
  const title = formData.get("title");
  const docType = formData.get("docType");
  const file = formData.get("file");

  if (
    typeof committeeId !== "string" ||
    typeof title !== "string" ||
    typeof docType !== "string" ||
    !VALID_DOC_TYPES.includes(docType as DocType) ||
    !(file instanceof File) ||
    title.trim().length === 0 ||
    title.length > 200
  ) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return NextResponse.json({ error: "not_authenticated" }, { status: 401 });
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

  if (!appUser || !membership) {
    return NextResponse.json({ error: "not_a_committee_member" }, { status: 403 });
  }

  const fileBuffer = Buffer.from(await file.arrayBuffer());
  const check = checkUpload(file.name, fileBuffer);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.error === "too_large" ? 413 : 415 });
  }

  // Service-role only for the one thing an uploading delegate genuinely
  // can't read themselves — the chair's Drive folder id and encrypted
  // token. The actual documents row below is still inserted through the
  // caller's own RLS-respecting client.
  const serviceClient = createServiceRoleClient();
  const { data: driveLink } = await serviceClient
    .from("drive_links")
    .select("drive_folder_id, oauth_refresh_token_encrypted")
    .eq("committee_id", committeeId)
    .maybeSingle();

  if (!driveLink) {
    return NextResponse.json({ error: "drive_not_connected" }, { status: 400 });
  }

  let accessToken: string;
  try {
    accessToken = await getAccessToken(driveLink.oauth_refresh_token_encrypted);
  } catch (error) {
    if (error instanceof DriveReauthRequiredError) {
      return NextResponse.json({ error: "drive_reauth_required" }, { status: 409 });
    }
    throw error;
  }


  const uploaded = await uploadFileToDrive(
    accessToken,
    driveLink.drive_folder_id,
    file.name,
    check.mime,
    fileBuffer
  );

  const { data: existingVersions } = await supabase
    .from("documents")
    .select("version")
    .eq("committee_id", committeeId)
    .eq("title", title)
    .order("version", { ascending: false })
    .limit(1);

  const nextVersion = (existingVersions?.[0]?.version ?? 0) + 1;

  const { error: insertError } = await supabase.from("documents").insert({
    committee_id: committeeId,
    uploaded_by: appUser.id,
    title,
    doc_type: docType as DocType,
    drive_file_id: uploaded.id,
    drive_link: uploaded.webViewLink,
    version: nextVersion,
  });

  if (insertError) {
    return NextResponse.json({ error: "db_insert_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
