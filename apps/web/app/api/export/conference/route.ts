import { NextResponse } from "next/server";
import { toCsv } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";

/**
 * Conference-wide spreadsheets for the secretariat: registrations, and awards
 * with each winner's school. Faculty advisors have no accounts in Dais, so this
 * is how the secretariat sends each school its own list. Org admins only; RLS
 * would return nothing to anyone else anyway.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const conferenceId = searchParams.get("conferenceId");
  const kind = searchParams.get("kind");
  if (!conferenceId || (kind !== "registrations" && kind !== "awards")) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "not_authenticated" }, { status: 401 });

  const { data: isAdmin } = await supabase.rpc("is_org_admin_of_conference", { conf_id: conferenceId });
  if (!isAdmin) return NextResponse.json({ error: "not_an_organizer" }, { status: 403 });

  const [{ data: committees }, { data: registrations }] = await Promise.all([
    supabase.from("committees").select("id, name").eq("conference_id", conferenceId),
    supabase.from("registrations").select("*").eq("conference_id", conferenceId).order("created_at"),
  ]);
  const committeeName = (id: string | null) => committees?.find((c) => c.id === id)?.name ?? "";

  let csv: string;
  if (kind === "registrations") {
    csv = toCsv(
      ["Name", "Email", "School", "Status", "Committee", "Delegation", "Committee preferences", "Country preferences", "Experience", "Registered"],
      (registrations ?? []).map((r) => [
        r.name,
        r.email,
        r.school ?? "",
        r.status,
        committeeName(r.assigned_committee_id),
        r.assigned_delegation ?? "",
        r.committee_preferences.map(committeeName).filter(Boolean).join("; "),
        r.delegation_preferences ?? "",
        r.experience ?? "",
        r.created_at.slice(0, 10),
      ]),
    );
  } else {
    const ids = (committees ?? []).map((c) => c.id);
    const [{ data: awards }, { data: emails }] = await Promise.all([
      ids.length ? supabase.from("awards").select("*").in("committee_id", ids).order("created_at") : Promise.resolve({ data: [] as never[] }),
      supabase.rpc("conference_member_emails", { conf_id: conferenceId }),
    ]);
    const userIds = Array.from(new Set((awards ?? []).map((a) => a.user_id).filter((v): v is string => Boolean(v))));
    const { data: users } = userIds.length ? await supabase.from("users").select("id, display_name").in("id", userIds) : { data: [] };
    const schoolOf = (userId: string | null) => {
      const email = emails?.find((e) => e.user_id === userId)?.email?.toLowerCase();
      return email ? (registrations?.find((r) => r.email.toLowerCase() === email)?.school ?? "") : "";
    };
    csv = toCsv(
      ["Committee", "Award", "Delegation", "Delegate", "School", "Citation"],
      (awards ?? []).map((a) => [
        committeeName(a.committee_id),
        a.title,
        a.delegation ?? "",
        users?.find((u) => u.id === a.user_id)?.display_name ?? "",
        schoolOf(a.user_id),
        a.citation ?? "",
      ]),
    );
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
