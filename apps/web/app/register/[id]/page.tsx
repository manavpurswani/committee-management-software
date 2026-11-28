import { getTranslations } from "next-intl/server";
import { RegisterForm } from "@/components/register-form";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export default async function RegisterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations("register");
  // Public page: read only the conference name, its note and committee names.
  const supabase = createServiceRoleClient();
  const { data: conference } = await supabase.from("conferences").select("id, name, registration_open, registration_note, status").eq("id", id).maybeSingle();
  const { data: committees } = conference ? await supabase.from("committees").select("id, name").eq("conference_id", id).order("created_at") : { data: [] };

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-6 py-16">
      {!conference ? (
        <p>{t("notFound")}</p>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">{t("title", { conference: conference.name })}</h1>
          {conference.registration_note && <p className="whitespace-pre-wrap text-neutral-600 dark:text-neutral-400">{conference.registration_note}</p>}
          {conference.registration_open && conference.status !== "archived" ? (
            <RegisterForm conferenceId={conference.id} committees={committees ?? []} />
          ) : (
            <p className="rounded border border-neutral-200 p-4 text-sm dark:border-neutral-800">{t("closed")}</p>
          )}
        </>
      )}
    </main>
  );
}
