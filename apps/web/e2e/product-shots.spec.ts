import { expect, test } from "@playwright/test";
import { admin, newSignedInPage } from "./helpers";
import { COUNTRIES, seedConference } from "./seed";

// Screenshots of the real app, with invented data, for the landing page.
// Run on purpose only: PRODUCT_SHOTS=1 pnpm exec playwright test product-shots
test.skip(!process.env.PRODUCT_SHOTS, "set PRODUCT_SHOTS=1 to refresh the landing page images");

test("landing page screenshots", async ({ browser }) => {
  const s = await seedConference(8);
  const sb = admin();
  const today = new Date().toISOString().slice(0, 10);
  const ok = ({ error }: { error: { message: string } | null }) => expect(error?.message ?? null).toBeNull();
  ok(await sb.from("attendance").insert(
    COUNTRIES.slice(0, 14).map((delegation, i) => ({ committee_id: s.committeeId, delegation, session_date: today, present: true, present_and_voting: i % 3 === 0 })),
  ));
  const at = (secondsAgo: number) => new Date(Date.now() - secondsAgo * 1000).toISOString();
  ok(await sb.from("speakers_list").insert([
    { committee_id: s.committeeId, session_id: s.sessionId, list_type: "gsl", delegation: "Argentina", status: "speaking", joined_at: at(600), called_at: at(22) },
    { committee_id: s.committeeId, session_id: s.sessionId, list_type: "gsl", delegation: "Canada", status: "waiting", called_at: null, joined_at: at(500) },
    { committee_id: s.committeeId, session_id: s.sessionId, list_type: "gsl", delegation: "Chile", status: "waiting", called_at: null, joined_at: at(400) },
    { committee_id: s.committeeId, session_id: s.sessionId, list_type: "gsl", delegation: "Kenya", status: "waiting", called_at: null, joined_at: at(300) },
    { committee_id: s.committeeId, session_id: s.sessionId, list_type: "gsl", delegation: "Norway", status: "waiting", called_at: null, joined_at: at(200) },
  ]));
  ok(await sb.from("motions").insert([
    { committee_id: s.committeeId, motion_type: "moderated_caucus", delegation: "France", params: { topic: "Water for rural schools", total_time_seconds: 600, speaking_time_seconds: 45 } },
    { committee_id: s.committeeId, motion_type: "unmoderated_caucus", delegation: "Mexico", params: { total_time_seconds: 900 } },
  ]));

  const chair = await newSignedInPage(browser, s.emails.chair, "Chair Rivera", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await chair.page.goto(`/committee/${s.committeeId}`);
  await expect(chair.page.getByText("Argentina").first()).toBeVisible();
  await chair.page.waitForTimeout(1500);
  await chair.page.screenshot({ path: "public/product/chair-console.png" });
  await chair.page.emulateMedia({ colorScheme: "dark" });
  await chair.page.waitForTimeout(500);
  await chair.page.screenshot({ path: "public/product/chair-console-dark.png" });

  // Chile is third on the list.
  const phone = await newSignedInPage(browser, s.emails.delegates[3], "Delegate 4", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await phone.page.goto(`/committee/${s.committeeId}`);
  await expect(phone.page.getByRole("heading", { name: "You are Chile" })).toBeVisible();
  await phone.page.waitForTimeout(1500);
  await phone.page.screenshot({ path: "public/product/delegate-phone.png" });
  await phone.page.emulateMedia({ colorScheme: "dark" });
  await phone.page.waitForTimeout(500);
  await phone.page.screenshot({ path: "public/product/delegate-phone-dark.png" });
});
