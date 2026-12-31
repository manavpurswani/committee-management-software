import { expect, test } from "@playwright/test";
import { newSignedInPage, shot } from "./helpers";
import { seedConference } from "./seed";

// Dais sends no email, so the roster hands the secretariat a message to send themselves.
test("roster gives a ready invite message for each invite", async ({ browser }) => {
  const s = await seedConference(2);
  const sg = await newSignedInPage(browser, s.emails.sg, "Sam Secretary", { permissions: ["clipboard-read", "clipboard-write"] });
  const page = sg.page;
  await page.goto(`/admin/conferences/${s.conferenceId}/roster`);
  await expect(page.getByText("Dais doesn't send email.")).toBeVisible();

  await page.getByLabel("Email address").fill("new.chair@school.edu");
  await page.getByLabel("Role").selectOption("chair");
  await page.getByRole("button", { name: "Add to roster" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "new.chair@school.edu" });
  await expect(row).toContainText("Chair");

  await row.getByRole("button", { name: "Copy invite message" }).click();
  await expect(row.getByRole("button", { name: "Copied" })).toBeVisible();
  const message = await page.evaluate(() => navigator.clipboard.readText());
  expect(message).toContain("You're invited to General Assembly at Example MUN 2027 as a chair.");
  expect(message).toContain("/sign-in with this email address: new.chair@school.edu.");

  await page.getByRole("button", { name: "Generate delegate join code" }).click();
  const code = page.getByRole("listitem").filter({ hasText: "Delegate join code" });
  await expect(code.getByLabel("Join link")).toHaveValue(/\/join\/[a-z0-9]{8}$/);
  await code.getByRole("button", { name: "Copy invite message" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/as a delegate\. Open this link and sign in to join: .*\/join\/[a-z0-9]{8}$/);

  await shot(page, "roster-invites");
  await row.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("Used or revoked (1)")).toBeVisible();
  await sg.context.close();
});
