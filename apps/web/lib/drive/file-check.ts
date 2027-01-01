// Which files a committee may upload to the chair's Google Drive. Checked on
// the server by content, not by the name or the browser's content type.

// 8 MB, so the whole form stays under the 10 MB that Next's proxy buffers.
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const ZIP_DOCS = ["docx", "pptx", "xlsx", "odt", "odp", "ods"];
const OLE_DOCS = ["doc", "ppt", "xls"];

export type FileCheck = { ok: true; mime: string } | { ok: false; error: "too_large" | "file_type" };

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  odt: "application/vnd.oasis.opendocument.text",
  odp: "application/vnd.oasis.opendocument.presentation",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  doc: "application/msword",
  ppt: "application/vnd.ms-powerpoint",
  xls: "application/vnd.ms-excel",
  rtf: "application/rtf",
  txt: "text/plain",
};

const startsWith = (bytes: Uint8Array, sig: number[]) => sig.every((b, i) => bytes[i] === b);

/** Papers, slides and spreadsheets only, up to 8 MB. The type sent to Drive comes from here, not the browser. */
export function checkUpload(name: string, bytes: Uint8Array): FileCheck {
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return { ok: false, error: "too_large" };
  const ext = name.toLowerCase().split(".").pop() ?? "";
  let fits = false;
  if (ext === "pdf") fits = startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
  else if (ZIP_DOCS.includes(ext)) fits = startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
  else if (OLE_DOCS.includes(ext)) fits = startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  else if (ext === "rtf") fits = startsWith(bytes, [0x7b, 0x5c, 0x72, 0x74, 0x66]); // {\rtf
  else if (ext === "txt") {
    fits = !bytes.includes(0);
    if (fits) {
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        fits = false;
      }
    }
  }
  return fits ? { ok: true, mime: MIME[ext] } : { ok: false, error: "file_type" };
}
