import { notFound } from "next/navigation";
import { DisplayView } from "@/components/display-view";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Room display · Dais", robots: { index: false } };

// Public and read-only, for the room projector. The database function returns
// only what everyone in the room can already see, and names delegations
// (countries), never the students behind them.
export default async function CommitteeDisplayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("committee_display", { comm_id: id });
  if (!data) notFound();
  return <DisplayView data={data} serverNow={new Date().toISOString()} />;
}
