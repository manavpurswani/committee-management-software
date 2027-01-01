import { expect, test } from "@playwright/test";
import { admin, newSignedInPage } from "./helpers";
import { seedConference } from "./seed";

// Advisors have no accounts, so the secretariat downloads lists to send to each school.
test("secretariat downloads registrations and awards; nobody else can", async ({ browser, playwright }) => {
  const s = await seedConference(2);
  const sb = admin();
  const { error: regError } = await sb.from("registrations").insert([
    { conference_id: s.conferenceId, name: "=HYPERLINK(\"http://example.org\",\"x\")", email: "someone@school.edu", school: "Example School", committee_preferences: [s.committeeId] },
    { conference_id: s.conferenceId, name: "Delegate One", email: s.emails.delegates[0], school: "Colegio Ejemplo de Perú", committee_preferences: [] },
  ]);
  expect(regError).toBeNull();
  const { data: del } = await sb.from("users").select("id").eq("email", s.emails.delegates[0]).single();
  const { error: awardError } = await sb.from("awards").insert({ committee_id: s.committeeId, title: "Best Delegate", user_id: del!.id, delegation: "Argentina" });
  expect(awardError).toBeNull();

  const sg = await newSignedInPage(browser, s.emails.sg, "Sam Secretary");
  const reg = await sg.page.request.get(`/api/export/conference?conferenceId=${s.conferenceId}&kind=registrations`);
  expect(reg.status()).toBe(200);
  const regCsv = await reg.text();
  expect(regCsv.startsWith("\uFEFFName,Email,School")).toBe(true);
  expect(regCsv).toContain(`"'=HYPERLINK(`); // stays text in a spreadsheet
  expect(regCsv).toContain("General Assembly");

  const awards = await sg.page.request.get(`/api/export/conference?conferenceId=${s.conferenceId}&kind=awards`);
  expect(await awards.text()).toContain("General Assembly,Best Delegate,Argentina,Delegate 1,Colegio Ejemplo de Perú");

  // The download links are on the pages.
  await sg.page.goto(`/admin/conferences/${s.conferenceId}/awards`);
  await expect(sg.page.getByRole("link", { name: "Download awards (CSV)" })).toBeVisible();
  await sg.page.goto(`/admin/conferences/${s.conferenceId}/registrations`);
  await expect(sg.page.getByRole("link", { name: "Download all registrations (CSV)" })).toBeVisible();

  const chair = await newSignedInPage(browser, s.emails.chair, "Chair Rivera");
  expect((await chair.page.request.get(`/api/export/conference?conferenceId=${s.conferenceId}&kind=registrations`)).status()).toBe(403);

  const anon = await playwright.request.newContext({ baseURL: process.env.BASE_URL ?? "http://localhost:4420" });
  expect((await anon.get(`/api/export/conference?conferenceId=${s.conferenceId}&kind=awards`)).status()).toBe(401);
  await anon.dispose();
  await sg.context.close();
  await chair.context.close();
});
