import { describe, expect, it } from "vitest";
import { checkUpload, MAX_UPLOAD_BYTES } from "../drive/file-check";

const bytes = (...xs: number[]) => new Uint8Array(xs);
const text = (s: string) => new TextEncoder().encode(s);

describe("checkUpload", () => {
  it("accepts papers whose content matches the name", () => {
    expect(checkUpload("Position paper.PDF", text("%PDF-1.7 ..."))).toEqual({ ok: true, mime: "application/pdf" });
    expect(checkUpload("draft.docx", bytes(0x50, 0x4b, 0x03, 0x04, 1, 2)).ok).toBe(true);
    expect(checkUpload("old.doc", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0)).ok).toBe(true);
    expect(checkUpload("notas.txt", text("Resolución 1.2: el comité…")).ok).toBe(true);
  });

  it("refuses a page or a program renamed as a paper", () => {
    expect(checkUpload("paper.pdf", text("<html><script>alert(1)</script>"))).toEqual({ ok: false, error: "file_type" });
    expect(checkUpload("logo.svg", text("<svg onload=alert(1)>"))).toEqual({ ok: false, error: "file_type" });
    expect(checkUpload("run.exe", bytes(0x4d, 0x5a))).toEqual({ ok: false, error: "file_type" });
    expect(checkUpload("notes.txt", bytes(0x4d, 0x5a, 0x00, 0x01))).toEqual({ ok: false, error: "file_type" });
  });

  it("refuses files over 8 MB", () => {
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(text("%PDF-"));
    expect(checkUpload("big.pdf", big)).toEqual({ ok: false, error: "too_large" });
  });
});
