import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { JoinForm } from "@/components/join-form";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const t = await getTranslations("join");
  return { title: `${t("title")} · Dais`, robots: { index: false } };
}

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    redirect(`/sign-in?next=${encodeURIComponent(`/join/${code}`)}`);
  }

  // The database answers for open codes only, with just what this page shows.
  const { data: info } = await supabase.rpc("join_code_info", { p_code: code });

  if (!info) {
    const t = await getTranslations("join");
    return (
      <main className="mx-auto flex max-w-sm flex-col gap-2 px-6 py-24 text-center">
        <h1 className="text-xl font-semibold">{t("invalidTitle")}</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("invalidBody")}</p>
      </main>
    );
  }

  return <JoinForm code={code} info={info} />;
}
