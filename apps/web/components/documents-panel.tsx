"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Database, DocType } from "@/lib/supabase/database.types";

type Document = Database["public"]["Tables"]["documents"]["Row"] & {
  uploaderName: string | null;
};

const DOC_TYPES: DocType[] = ["resolution", "amendment", "position_paper", "other"];

export function DocumentsPanel({
  committeeId,
  documents,
  driveConnected,
  isChair,
}: {
  committeeId: string;
  documents: Document[];
  driveConnected: boolean;
  isChair: boolean;
}) {
  const t = useTranslations("documents");
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState<DocType>("position_paper");
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<"idle" | "uploading" | "error" | "reauth" | "too_large" | "file_type">("idle");

  async function handleUpload(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    setStatus("uploading");

    const formData = new FormData();
    formData.set("committeeId", committeeId);
    formData.set("title", title);
    formData.set("docType", docType);
    formData.set("file", file);

    const response = await fetch("/api/drive/upload", { method: "POST", body: formData });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setStatus(
        body.error === "drive_reauth_required" ? "reauth" : body.error === "too_large" ? "too_large" : body.error === "file_type" ? "file_type" : "error",
      );
      return;
    }

    setTitle("");
    setFile(null);
    setStatus("idle");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t("title")}</h2>

      {isChair && !driveConnected && (
        <a
          href={`/api/drive/connect?committee_id=${committeeId}`}
          className="self-start rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
        >
          {t("connectDrive")}
        </a>
      )}

      {isChair && driveConnected && (
        <p className="text-sm text-green-600">{t("driveConnected")}</p>
      )}

      {documents.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800"
            >
              <a href={doc.drive_link} target="_blank" rel="noreferrer" className="font-medium underline">
                {doc.title}
              </a>
              <p className="text-neutral-500">
                {t(`type_${doc.doc_type}`)} · v{doc.version} · {doc.uploaderName}
              </p>
            </li>
          ))}
        </ul>
      )}

      {driveConnected && (
        <form onSubmit={handleUpload} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            {t("titleLabel")}
            <input
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("typeLabel")}
            <select
              value={docType}
              onChange={(event) => setDocType(event.target.value as DocType)}
              className="rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
            >
              {DOC_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`type_${type}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("fileLabel")}
            <input
              required
              type="file"
              accept=".pdf,.doc,.docx,.odt,.rtf,.txt,.ppt,.pptx,.odp,.xls,.xlsx,.ods"
              aria-describedby="file-help"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="text-sm"
            />
            <span id="file-help" className="text-xs text-neutral-600 dark:text-neutral-400">{t("fileHelp")}</span>
          </label>
          <button
            type="submit"
            disabled={status === "uploading"}
            className="rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900"
          >
            {t("upload")}
          </button>
        </form>
      )}

      {status === "error" && <p className="text-sm text-red-600">{t("errorGeneric")}</p>}
      {status === "reauth" && <p className="text-sm text-red-600">{t("errorReauth")}</p>}
      {status === "too_large" && <p role="alert" className="text-sm text-danger">{t("errorTooLarge")}</p>}
      {status === "file_type" && <p role="alert" className="text-sm text-danger">{t("errorFileType")}</p>}
    </div>
  );
}
