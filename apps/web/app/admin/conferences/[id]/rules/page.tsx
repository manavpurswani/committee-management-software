import { getTranslations } from "next-intl/server";
import { RulesEditor } from "@/components/rules-editor";
import { requireConferenceAccess } from "@/lib/auth/current-org";
import { normalizeRules } from "@/lib/rules";

export default async function RulesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceAccess(id);
  const t = await getTranslations("rules");

  const [{ data: conf }, { data: committees }] = await Promise.all([
    supabase.from("conferences").select("rules").eq("id", id).single(),
    supabase.from("committees").select("id").eq("conference_id", id),
  ]);
  const ids = (committees ?? []).map((c) => c.id);
  const { data: delegations } = ids.length ? await supabase.from("delegations").select("committee_id").in("committee_id", ids) : { data: [] };
  // The worked example uses the biggest committee, or 20 delegations before any exist.
  const sizes = ids.map((cid) => (delegations ?? []).filter((d) => d.committee_id === cid).length);
  const exampleSize = Math.max(0, ...sizes) || 20;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("intro")}</p>
      <RulesEditor conferenceId={id} rules={normalizeRules(conf?.rules)} exampleSize={exampleSize} />
    </div>
  );
}
