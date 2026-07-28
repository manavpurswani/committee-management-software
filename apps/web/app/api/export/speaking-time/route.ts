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

  const { data: memberRows } = await supabase
    .from("committee_members")
    .select("user_id, delegation")
    .eq("committee_id", committeeId)
    .eq("role", "delegate");

  const delegateIds = (memberRows ?? [])
    .map((row) => row.user_id)
    .filter((value): value is string => Boolean(value));

  const [{ data: userRows }, { data: speakerRows }] = await Promise.all([
    delegateIds.length > 0
      ? supabase.from("users").select("id, display_name").in("id", delegateIds)
      : Promise.resolve({ data: [] }),
    supabase
      .from("speakers_list")
      .select("delegate_id, called_at, finished_at")
      .eq("committee_id", committeeId)
      .not("called_at", "is", null),
  ]);

  // A speaker still mid-turn (called_at set, finished_at not yet) counts
  // their elapsed time up to now rather than being dropped from the export.
  const totals = new Map<string, { seconds: number; turns: number }>();
  for (const row of speakerRows ?? []) {
    if (!row.delegate_id || !row.called_at) continue;
    const start = new Date(row.called_at).getTime();
    const end = row.finished_at ? new Date(row.finished_at).getTime() : Date.now();
    const seconds = Math.max(0, Math.round((end - start) / 1000));
    const existing = totals.get(row.delegate_id) ?? { seconds: 0, turns: 0 };
    totals.set(row.delegate_id, { seconds: existing.seconds + seconds, turns: existing.turns + 1 });
  }

  const rows = (memberRows ?? []).map((member) => {
    const user = userRows?.find((u) => u.id === member.user_id);
    const total = member.user_id ? totals.get(member.user_id) : undefined;
    return [
      member.delegation ?? "",
      user?.display_name ?? "",
      total?.turns ?? 0,
      total?.seconds ?? 0,
    ];
  });

  const csv = toCsv(["Delegation", "Delegate", "Speaking turns", "Total speaking time (seconds)"], rows);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="speaking-time.csv"',
    },
  });
}
