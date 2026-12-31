"use client";

import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Button, inputClass } from "@/components/floor/ui";
import { QrCode } from "@/components/qr-code";
import { createClient } from "@/lib/supabase/client";
import type { CommitteeRole, Database } from "@/lib/supabase/database.types";

type Invite = Database["public"]["Tables"]["invites"]["Row"];
type MemberRow = {
  id: string;
  role: CommitteeRole;
  delegation: string | null;
  displayName: string | null;
  email: string | null;
};

// The page origin, read after hydration so server and client render the same first frame.
function useOrigin() {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
}

function generateInviteCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 8);
}

export function RosterManager({
  committees,
  activeCommitteeId,
  invites,
  members,
  conferenceName,
}: {
  conferenceName: string;
  committees: { id: string; name: string }[];
  activeCommitteeId: string | null;
  invites: Invite[];
  members: MemberRow[];
}) {
  const t = useTranslations("roster");
  const router = useRouter();
  const pathname = usePathname();
  const origin = useOrigin();
  const [copied, setCopied] = useState<string | null>(null);
  const committeeName = committees.find((c) => c.id === activeCommitteeId)?.name ?? "";

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<CommitteeRole>("delegate");
  const [delegation, setDelegation] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");

  function handleCommitteeChange(id: string) {
    router.push(`${pathname}?committee=${id}`);
  }

  async function handleAddInvite(event: React.FormEvent) {
    event.preventDefault();
    if (!activeCommitteeId) return;
    setStatus("saving");

    const supabase = createClient();
    const { error } = await supabase.from("invites").insert({
      committee_id: activeCommitteeId,
      email,
      role,
      delegation: delegation || null,
    });

    if (error) {
      setStatus("error");
      return;
    }

    setEmail("");
    setDelegation("");
    setStatus("idle");
    router.refresh();
  }

  async function handleGenerateCode(codeRole: CommitteeRole) {
    if (!activeCommitteeId) return;
    const supabase = createClient();
    await supabase.from("invites").insert({
      committee_id: activeCommitteeId,
      role: codeRole,
      invite_code: generateInviteCode(),
    });
    router.refresh();
  }

  async function handleRevoke(inviteId: string) {
    const supabase = createClient();
    await supabase.from("invites").update({ status: "revoked" }).eq("id", inviteId);
    router.refresh();
  }

  // Dais sends no email, so the secretariat gets a ready message to paste into their own email or chat.
  function inviteMessage(invite: Invite) {
    const as = invite.delegation ? t(`asFor_${invite.role}`, { delegation: invite.delegation }) : t(`as_${invite.role}`);
    return invite.email
      ? t("messageEmail", { committee: committeeName, conference: conferenceName, as, url: `${origin}/sign-in`, email: invite.email })
      : t("messageCode", { committee: committeeName, conference: conferenceName, as, url: `${origin}/join/${invite.invite_code}` });
  }

  async function copy(invite: Invite) {
    try {
      await navigator.clipboard.writeText(inviteMessage(invite));
      setCopied(invite.id);
      setTimeout(() => setCopied((c) => (c === invite.id ? null : c)), 2500);
    } catch {
      setCopied(null);
    }
  }

  if (committees.length === 0) {
    return <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("noCommittees")}</p>;
  }

  const pending = invites.filter((i) => i.status === "pending");
  const past = invites.filter((i) => i.status !== "pending");

  return (
    <div className="flex flex-col gap-8">
      <label className="flex max-w-sm flex-col gap-1 text-sm font-medium">
        {t("committeeLabel")}
        <select value={activeCommitteeId ?? ""} onChange={(event) => handleCommitteeChange(event.target.value)} className={inputClass}>
          {committees.map((committee) => (
            <option key={committee.id} value={committee.id}>
              {committee.name}
            </option>
          ))}
        </select>
      </label>

      <section aria-labelledby="add-invite">
        <h2 id="add-invite" className="mb-1 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          {t("addInviteTitle")}
        </h2>
        <p className="mb-3 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">{t("addInviteHelp")}</p>
        <form onSubmit={handleAddInvite} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("emailLabel")}
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("roleLabel")}
            <select value={role} onChange={(event) => setRole(event.target.value as CommitteeRole)} className={inputClass}>
              <option value="delegate">{t("role_delegate")}</option>
              <option value="chair">{t("role_chair")}</option>
              <option value="observer">{t("role_observer")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("delegationLabel")}
            <input value={delegation} onChange={(event) => setDelegation(event.target.value)} placeholder={t("delegationPlaceholder")} className={inputClass} />
          </label>
          <Button type="submit" variant="primary" disabled={status === "saving"}>
            {t("addInvite")}
          </Button>
        </form>
        {status === "error" && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {t("errorGeneric")}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm text-neutral-600 dark:text-neutral-400">{t("joinCodeTitle")}:</span>
          <Button size="sm" onClick={() => handleGenerateCode("chair")}>
            {t("generateChairCode")}
          </Button>
          <Button size="sm" onClick={() => handleGenerateCode("delegate")}>
            {t("generateDelegateCode")}
          </Button>
        </div>
      </section>

      <section aria-labelledby="invites-title">
        <h2 id="invites-title" className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          {t("invitesTitle")} <span className="tabular font-normal text-neutral-600 dark:text-neutral-400">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("noInvites")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pending.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-neutral-200 bg-white/80 p-3 text-sm dark:border-neutral-800 dark:bg-white/[0.03]">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-neutral-900 dark:text-neutral-100">
                    {invite.email ?? (invite.role === "chair" ? t("chairCode") : t("delegateCode"))}
                    {invite.delegation ? ` · ${invite.delegation}` : ""}
                  </p>
                  <p className="text-neutral-600 dark:text-neutral-400">{t(`role_${invite.role}`)}</p>
                  {invite.invite_code && origin && (
                    <div className="mt-2 flex flex-wrap items-start gap-3">
                      <input
                        readOnly
                        aria-label={t("joinLinkLabel")}
                        value={`${origin}/join/${invite.invite_code}`}
                        onFocus={(event) => event.currentTarget.select()}
                        className={`${inputClass} tabular w-72 max-w-full text-xs`}
                      />
                      <QrCode value={`${origin}/join/${invite.invite_code}`} size={96} />
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Button size="sm" onClick={() => copy(invite)} disabled={!origin}>
                    {copied === invite.id ? t("copied") : t("copyMessage")}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleRevoke(invite.id)}>
                    {t("revoke")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {past.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-neutral-700 dark:text-neutral-300">{t("pastInvites", { count: past.length })}</summary>
            <ul className="mt-2 flex flex-col gap-1 text-neutral-600 dark:text-neutral-400">
              {past.map((invite) => (
                <li key={invite.id}>
                  {invite.email ?? (invite.role === "chair" ? t("chairCode") : t("delegateCode"))} · {t(`role_${invite.role}`)} · {t(`status_${invite.status}`)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="members-title">
        <h2 id="members-title" className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          {t("membersTitle")} <span className="tabular font-normal text-neutral-600 dark:text-neutral-400">{members.length}</span>
        </h2>
        {members.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("noMembers")}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white/80 text-sm dark:divide-neutral-800 dark:border-neutral-800 dark:bg-white/[0.03]">
            {members.map((member) => (
              <li key={member.id} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                <span className="font-medium text-neutral-900 dark:text-neutral-100">{member.displayName ?? member.email}</span>
                <span className="text-neutral-600 dark:text-neutral-400">
                  {t(`role_${member.role}`)}
                  {member.delegation ? ` · ${member.delegation}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
