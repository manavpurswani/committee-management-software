import { ConferenceEditForm } from "@/components/conference-edit-form";
import { DeleteConference } from "@/components/delete-conference";
import { requireConferenceAccess } from "@/lib/auth/current-org";

export default async function ConferenceOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { conference } = await requireConferenceAccess(id);

  return (
    <div className="flex flex-col gap-10">
      <ConferenceEditForm conference={conference} />
      <DeleteConference conferenceId={conference.id} name={conference.name} />
    </div>
  );
}
