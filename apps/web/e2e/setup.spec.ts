import { expect, test } from "@playwright/test";
import { admin, newSignedInPage, shot } from "./helpers";
import { seedConference } from "./seed";

// The secretariat's setup checklist and the rules page with rulebook presets.
test("setup checklist and rules presets", async ({ browser }) => {
  const s = await seedConference(3);
  const sb = admin();
  await sb.from("conferences").update({ rules: {} }).eq("id", s.conferenceId);
  const sg = await newSignedInPage(browser, s.emails.sg, "Sam Secretary", { viewport: { width: 1440, height: 900 } });
  const page = sg.page;

  await page.goto(`/admin/conferences/${s.conferenceId}`);
  const checklist = page.getByRole("region", { name: /Get your conference ready|Your conference is ready/ });
  await expect(checklist).toContainText("4 of 5 done");
  await expect(checklist).toContainText("Using Dais defaults until you choose");
  await shot(page, "sg-setup");

  await checklist.getByRole("link", { name: /Choose your rules of procedure/ }).click();
  await expect(page).toHaveURL(/\/rules$/);
  await page.getByRole("radio", { name: /^UNA-USA/ }).click();
  await expect(page.getByRole("radio", { name: /^UNA-USA/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByLabel("Quorum", { exact: true })).toHaveValue("33.3");
  await expect(page.getByText(/A resolution passes with 9 yes votes if all 16 are present/)).toBeVisible();
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByText("Rules saved.")).toBeVisible();
  await shot(page, "sg-rules");

  const { data } = await sb.from("conferences").select("rules").eq("id", s.conferenceId).single();
  expect(data!.rules).toMatchObject({ preset: "una_usa", majority_base: "present", simple_majority: 0.5 });

  // Changing a number turns the preset into custom rules.
  await page.getByLabel("Substantive majority", { exact: true }).fill("66.7");
  await expect(page.getByText(/Custom rules/)).toBeVisible();

  // One click fills the country list with every UN member state; the 16 already there are skipped.
  await page.goto(`/admin/conferences/${s.conferenceId}/matrix`);
  await page.getByRole("button", { name: "All 193 UN member states" }).click();
  await page.getByRole("button", { name: "Add countries" }).click();
  await expect(page.getByRole("status")).toContainText("177");
  const { count } = await sb.from("delegations").select("id", { count: "exact", head: true }).eq("committee_id", s.committeeId);
  expect(count).toBe(193);

  await page.goto(`/admin/conferences/${s.conferenceId}`);
  await expect(checklist).toContainText("5 of 5 done");
  await expect(page.getByRole("heading", { name: "Your conference is ready" })).toBeVisible();

  // The conference keeps its own clock, so an evening roll call doesn't roll over to "tomorrow" in UTC.
  await page.getByLabel("Time zone").selectOption("America/Montevideo");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(async () => (await sb.from("conferences").select("timezone").eq("id", s.conferenceId).single()).data?.timezone)
    .toBe("America/Montevideo");
});
