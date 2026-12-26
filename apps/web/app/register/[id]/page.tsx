import { getTranslations } from "next-intl/server";
import { RegisterForm } from "@/components/register-form";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const t = await getTranslations("register");
  return { title: `${t("metaTitle")} · Dais`, robots: { index: false } };
}

export default async function RegisterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations("register");
  // Public page: the database returns only the name, the note and committee names.
  const supabase = await createClient();
  const { data: form } = /^[0-9a-f-]{36}$/i.test(id) ? await supabase.rpc("registration_form", { conf_id: id }) : { data: null };

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-6 py-16">
      {!form ? (
        <p>{t("notFound")}</p>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">{t("title", { conference: form.name })}</h1>
          {form.note && <p className="whitespace-pre-wrap text-neutral-600 dark:text-neutral-400">{form.note}</p>}
          {form.open ? (
            <RegisterForm conferenceId={form.id} committees={form.committees} />
          ) : (
            <p className="rounded border border-neutral-200 p-4 text-sm dark:border-neutral-800">{t("closed")}</p>
          )}
        </>
      )}
    </main>
  );
}
