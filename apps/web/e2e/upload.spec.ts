import { expect, test } from "@playwright/test";
import { newSignedInPage } from "./helpers";
import { seedConference } from "./seed";

// Files go to the chair's Google Drive; the server checks them by content first.
test("uploads are checked by content and size before they reach Drive", async ({ browser }) => {
  const s = await seedConference(2);
  const d = await newSignedInPage(browser, s.emails.delegates[0], "Delegate 1");
  const post = (name: string, body: Buffer, mimeType = "application/pdf") =>
    d.page.request.post("/api/drive/upload", {
      multipart: { committeeId: s.committeeId, title: "Position paper", docType: "position_paper", file: { name, mimeType, buffer: body } },
    });

  const html = await post("paper.pdf", Buffer.from("<html><script>alert(1)</script></html>"));
  expect(html.status()).toBe(415);
  expect((await html.json()).error).toBe("file_type");

  const big = Buffer.alloc(8 * 1024 * 1024 + 1);
  big.write("%PDF-");
  expect((await post("big.pdf", big)).status()).toBe(413);

  // A real PDF gets past the checks (and stops at Drive, which this committee hasn't connected).
  const pdf = await post("paper.pdf", Buffer.from("%PDF-1.7\n%%EOF"));
  expect((await pdf.json()).error).toBe("drive_not_connected");

  const outsider = await newSignedInPage(browser, `outsider-up-${Date.now()}@example.test`, "Outsider");
  const denied = await outsider.page.request.post("/api/drive/upload", {
    multipart: { committeeId: s.committeeId, title: "x", docType: "other", file: { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") } },
  });
  expect(denied.status()).toBe(403);
  await d.context.close();
  await outsider.context.close();
});
