import { AnnouncementsManager } from "@/components/announcements-manager";
import { requireConferenceAccess } from "@/lib/auth/current-org";

export default async function AnnouncementsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase } = await requireConferenceAccess(id);

  const { data: announcements } = await supabase
    .from("announcements")
    .select("*")
    .eq("conference_id", id)
    .is("committee_id", null)
    .order("created_at", { ascending: false });

  return <AnnouncementsManager conferenceId={id} announcements={announcements ?? []} />;
}
