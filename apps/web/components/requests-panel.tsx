"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Database, RequestType } from "@/lib/supabase/database.types";

type Request = Database["public"]["Tables"]["requests"]["Row"] & {
  delegateName: string | null;
};

const REQUEST_TYPES: RequestType[] = [
  "bathroom",
  "point_of_information",
  "chair_assistance",
  "other",
];

export function RequestsPanel({
  committeeId,
  currentUserId,
  requests,
  canRequest,
  isChair,
}: {
  committeeId: string;
  currentUserId: string;
  requests: Request[];
  canRequest: boolean;
  isChair: boolean;
}) {
  const t = useTranslations("requests");
  const router = useRouter();

  const pending = requests.filter((r) => r.status === "pending");
  const myPending = pending.filter((r) => r.delegate_id === currentUserId);

  async function submitRequest(type: RequestType) {
    const supabase = createClient();
    await supabase.from("requests").insert({
      committee_id: committeeId,
      delegate_id: currentUserId,
      type,
    });
    router.refresh();
  }

  async function resolveRequest(requestId: string, status: "approved" | "held" | "denied") {
    const supabase = createClient();
    await supabase
      .from("requests")
      .update({ status, resolved_at: new Date().toISOString() })
      .eq("id", requestId);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
        {isChair ? t("queueTitle", { count: pending.length }) : t("title")}
      </h2>

      {canRequest && (
        <div className="flex flex-wrap gap-2">
          {REQUEST_TYPES.map((type) => (
            <button
              key={type}
              onClick={() => submitRequest(type)}
              className="rounded border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700"
            >
              {t(`type_${type}`)}
            </button>
          ))}
        </div>
      )}

      {!isChair && myPending.length > 0 && (
        <p className="text-sm text-neutral-500">{t("pendingNotice")}</p>
      )}

      {isChair && (
        <ul className="flex flex-col gap-2">
          {pending.length === 0 ? (
            <p className="text-sm text-neutral-500">{t("queueEmpty")}</p>
          ) : (
            pending.map((request) => (
              <li
                key={request.id}
                className="flex items-center justify-between rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800"
              >
                <div>
                  <p className="font-medium">{request.delegateName}</p>
                  <p className="text-neutral-500">{t(`type_${request.type}`)}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => resolveRequest(request.id, "approved")}
                    className="rounded bg-neutral-900 px-2 py-1 text-white dark:bg-white dark:text-neutral-900"
                  >
                    {t("approve")}
                  </button>
                  <button
                    onClick={() => resolveRequest(request.id, "held")}
                    className="rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700"
                  >
                    {t("hold")}
                  </button>
                  <button
                    onClick={() => resolveRequest(request.id, "denied")}
                    className="rounded border border-neutral-300 px-2 py-1 text-red-600 dark:border-neutral-700"
                  >
                    {t("deny")}
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
