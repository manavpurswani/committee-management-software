import { expect, test } from "@playwright/test";
import { newSignedInPage } from "./helpers";
import { seedConference } from "./seed";

test("logged-out visitors get the landing page, with a working demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Run your committee from one screen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up your conference" }).first()).toHaveAttribute("href", "/sign-in?next=/admin");

  // The demo opens on an informative frame, then the chair moves on to the next speaker.
  const demo = page.getByRole("img", { name: /the chair calls the next speaker/ });
  await expect(demo.getByText("You're number 2 on the list.")).toBeVisible();
  await expect(demo.getByText("You're number 1 on the list.")).toBeVisible({ timeout: 10_000 });

  // One switch pauses every demo and shows its last frame.
  await page.getByRole("button", { name: "Pause animations" }).click();
  await expect(demo.getByText("You have the floor. Go ahead.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Play animations" })).toHaveAttribute("aria-pressed", "true");

  // What Dais refuses to do is on the page, with the policy one click away.
  await expect(page.getByText("No ads, analytics or trackers")).toBeVisible();
  await expect(page.getByRole("link", { name: "Read the privacy policy" })).toHaveAttribute("href", "/privacy");

  // A pasted invite link or a bare code both go to the join page (which asks a logged-out visitor to sign in first).
  await page.getByLabel("Join code").fill("https://example.org/join/abc123");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page).toHaveURL(/next=%2Fjoin%2Fabc123$/);
});

test("reduced motion shows the finished demo and no pause control", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByText("You have the floor. Go ahead.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause animations" })).toHaveCount(0);
  await context.close();
});

test("signed-in users skip the landing page", async ({ browser }) => {
  const s = await seedConference(2);
  const sg = await newSignedInPage(browser, s.emails.sg, "Sam Secretary");
  await sg.page.goto("/");
  await expect(sg.page).toHaveURL(/\/admin/);
  await sg.context.close();
});
