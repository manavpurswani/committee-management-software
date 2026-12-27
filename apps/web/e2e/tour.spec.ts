import { expect, test } from "@playwright/test";
import { newSignedInPage, shot } from "./helpers";
import { seedConference } from "./seed";

// A visual tour: every main screen, for each role, at laptop and phone size.
test("tour of every role's screens", async ({ browser }) => {
  const s = await seedConference(8);
  const desktop = { viewport: { width: 1440, height: 900 } };
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

  const sg = await newSignedInPage(browser, s.emails.sg, "Sam Secretary", desktop);
  for (const tab of ["", "/dashboard", "/rooms", "/committees", "/matrix", "/rules", "/registrations", "/schedule", "/roster", "/announcements", "/awards"]) {
    await sg.page.goto(`/admin/conferences/${s.conferenceId}${tab}`);
    await sg.page.waitForLoadState("networkidle");
    await shot(sg.page, `sg${tab.replace("/", "-") || "-overview"}`);
  }
  await sg.page.goto("/admin");
  await shot(sg.page, "sg-admin-home");

  const chair = await newSignedInPage(browser, s.emails.chair, "Chair Rivera", desktop);
  await chair.page.goto(`/committee/${s.committeeId}`);
  await expect(chair.page.getByRole("heading").first()).toBeVisible();
  await shot(chair.page, "chair-console");

  const del = await newSignedInPage(browser, s.emails.delegates[0], "Delegate 1", phone);
  await del.page.goto(`/committee/${s.committeeId}`);
  await del.page.waitForLoadState("networkidle");
  await shot(del.page, "delegate-phone");

  const display = await browser.newPage(desktop);
  await display.goto(`/committee/${s.committeeId}/display`);
  await shot(display, "display");

  const reg = await browser.newPage(phone);
  await reg.goto(`/register/${s.conferenceId}`);
  await shot(reg, "register-phone");
});
