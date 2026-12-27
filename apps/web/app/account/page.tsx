import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AccountData } from "@/components/account-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your account · Dais", robots: { index: false } };

export default async function AccountPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/account");

  const t = await getTranslations("account");
  const { data: profile } = await supabase.from("users").select("display_name").eq("auth_user_id", user.id).maybeSingle();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-12">
      <header>
        <h1 className="font-display text-3xl font-semibold text-neutral-900 dark:text-neutral-100">{t("title")}</h1>
        <p className="mt-2 text-neutral-600 dark:text-neutral-400">
          {t("signedInAs", { name: profile?.display_name ?? "", email: user.email ?? "" })}
        </p>
      </header>
      <AccountData />
    </main>
  );
}
