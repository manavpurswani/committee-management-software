import { NextResponse } from "next/server";
import { toCsv } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const committeeId = searchParams.get("committeeId");

  if (!committeeId) {
    return NextResponse.json({ error: "missing_committee_id" }, { status: 400 });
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

  if (!membership || membership.role !== "chair") {
    return NextResponse.json({ error: "not_a_chair" }, { status: 403 });
  }

  const { data: attendanceRows } = await supabase
    .from("attendance")
    .select("delegate_id, session_date, present, present_and_voting")
    .eq("committee_id", committeeId)
    .order("session_date", { ascending: true });

  const delegateIds = Array.from(
    new Set((attendanceRows ?? []).map((row) => row.delegate_id).filter((value): value is string => Boolean(value)))
  );

  const [{ data: userRows }, { data: memberRows }] = await Promise.all([
    delegateIds.length > 0
      ? supabase.from("users").select("id, display_name").in("id", delegateIds)
      : Promise.resolve({ data: [] }),
    delegateIds.length > 0
      ? supabase.from("committee_members").select("user_id, delegation").eq("committee_id", committeeId).in("user_id", delegateIds)
      : Promise.resolve({ data: [] }),
  ]);

  const rows = (attendanceRows ?? []).map((row) => {
    const user = userRows?.find((u) => u.id === row.delegate_id);
    const member = memberRows?.find((m) => m.user_id === row.delegate_id);
    return [
      row.session_date,
      member?.delegation ?? "",
      user?.display_name ?? "",
      row.present ? "Yes" : "No",
      row.present_and_voting ? "Yes" : "No",
    ];
  });

  const csv = toCsv(["Date", "Delegation", "Delegate", "Present", "Present & voting"], rows);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="attendance.csv"',
    },
  });
}
