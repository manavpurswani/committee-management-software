import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { BASE_URL, admin, newSignedInPage, shot } from "./helpers";
import { seedConference } from "./seed";

// Your data: a delegate downloads everything Dais holds about them, then
// deletes their account; the committee record keeps only the delegation.
// The secretariat deletes a whole conference by typing its name.
test("download data, delete account, delete conference", async ({ browser }) => {
  const s = await seedConference(3);
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const sb = admin();

  // Delegate 1 (Argentina) joins the speakers list, so there is something to keep.
  const d1 = await newSignedInPage(browser, s.emails.delegates[0], "Delegate One", phone);
  const { data: me } = await sb.from("users").select("id").eq("email", s.emails.delegates[0]).single();
  await sb.from("speakers_list").insert({ committee_id: s.committeeId, session_id: s.sessionId, delegate_id: me!.id, list_type: "gsl" });

  await d1.page.goto("/account");
  await expect(d1.page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  await shot(d1.page, "account-phone");

  const downloadPromise = d1.page.waitForEvent("download");
  await d1.page.getByRole("button", { name: "Download my data" }).click();
  const download = await downloadPromise;
  const data = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(data.account.email).toBe(s.emails.delegates[0]);
  expect(data.committees[0].delegation).toBe("Argentina");
  expect(data.speakers_list).toHaveLength(1);
  expect(data.account.auth_user_id).toBeUndefined();

  const deleteButton = d1.page.getByRole("button", { name: "Delete my account" });
  await expect(deleteButton).toBeDisabled();
  await d1.page.getByLabel("Type DELETE to confirm").fill("delete");
  await deleteButton.click();
  await expect(d1.page).toHaveURL(/\/sign-in\?deleted=1/);
  await expect(d1.page.getByRole("status")).toHaveText("Your account has been deleted.");

  const { count: users } = await sb.from("users").select("id", { count: "exact", head: true }).eq("email", s.emails.delegates[0]);
  expect(users).toBe(0);
  const { data: kept } = await sb.from("speakers_list").select("delegation, delegate_id").eq("session_id", s.sessionId);
  expect(kept).toEqual([{ delegation: "Argentina", delegate_id: null }]);

  // The secretariat deletes the conference.
  const sg = await newSignedInPage(browser, s.emails.sg, "Sam Secretary", { viewport: { width: 1440, height: 900 } });
  await sg.page.goto(`/admin/conferences/${s.conferenceId}`);
  const { data: conf } = await sb.from("conferences").select("name").eq("id", s.conferenceId).single();
  const del = sg.page.getByRole("button", { name: "Delete conference" });
  await sg.page.getByLabel(/Type the conference name to confirm/).fill("wrong name");
  await expect(del).toBeDisabled();
  await sg.page.getByLabel(/Type the conference name to confirm/).fill(conf!.name);
  await shot(sg.page, "sg-delete-conference");
  await del.click();
  await expect(sg.page).toHaveURL(/\/admin$/);
  const { count: left } = await sb.from("committees").select("id", { count: "exact", head: true }).eq("id", s.committeeId);
  expect(left).toBe(0);
});

// A Spanish-speaking delegate never meets an English word in the flow.
test("Spanish account page and delegate guide", async ({ browser }) => {
  const s = await seedConference(1, "not_started");
  const d = await newSignedInPage(browser, s.emails.delegates[0], "Delegada Uno", { viewport: { width: 390, height: 844 } });
  await d.context.addCookies([{ name: "NEXT_LOCALE", value: "es", url: BASE_URL }]);
  await d.page.goto("/account");
  await expect(d.page.getByLabel("Escribe ELIMINAR para confirmar")).toBeVisible();
  await d.page.goto(`/committee/${s.committeeId}`);
  await expect(d.page.getByText("¿Primera vez en un comité?")).toBeVisible();
  await d.page.getByRole("button", { name: "Mociones", exact: true }).click();
  await expect(d.page.getByText("Pasar a votación de la resolución")).toBeVisible();
});
