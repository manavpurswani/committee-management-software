import { expect, test, type Page } from "@playwright/test";
import { newSignedInPage, shot } from "./helpers";
import { COUNTRIES, seedConference } from "./seed";

/**
 * A committee session end to end, with every screen open at once: two
 * chairs on laptops, three delegates on phones and the room display. Each
 * step checks that the other screens catch up through Realtime.
 */
test("a live committee session across chairs, phones and the room display", async ({ browser }) => {
  test.setTimeout(180_000);
  const s = await seedConference(3, "not_started");
  const desktop = { viewport: { width: 1440, height: 900 } };
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

  const chair = (await newSignedInPage(browser, s.emails.chair, "Chair Rivera", desktop)).page;
  const cochair = (await newSignedInPage(browser, s.emails.cochair, "Chair Okafor", desktop)).page;
  const phones: Page[] = [];
  for (let i = 0; i < 3; i++) phones.push((await newSignedInPage(browser, s.emails.delegates[i], `Delegate ${i + 1}`, phone)).page);
  const display = await browser.newPage(desktop);

  const url = `/committee/${s.committeeId}`;
  await Promise.all([chair, cochair, ...phones].map((p) => p.goto(url)));
  await display.goto(`${url}/display`);
  await expect(chair.getByRole("heading", { name: "General Assembly" })).toBeVisible();
  await expect(phones[0].getByRole("heading", { name: `You are ${COUNTRIES[0]}` })).toBeVisible();
  await expect(phones[0].getByText("Waiting for the chair")).toBeVisible();
  await expect(phones[0].getByText("First time in a committee?")).toBeVisible();
  await phones[0].getByRole("button", { name: "More" }).click();
  await expect(phones[0].getByText("How was it?")).toHaveCount(0);
  await phones[0].getByRole("button", { name: "Floor" }).click();
  await expect(chair.getByText("Live", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(chair.getByText(/Chair Okafor is online/)).toBeVisible({ timeout: 15_000 });
  await shot(chair, "floor-01-chair-empty");
  await shot(phones[0], "floor-01-phone-waiting");

  // Roll call: the first ten delegations present, three of them present and voting.
  await chair.getByRole("tab", { name: "Roll call" }).click();
  for (const [i, name] of COUNTRIES.slice(0, 10).entries()) {
    await chair.getByRole("radiogroup", { name }).getByRole("radio", { name: i < 3 ? "Present & voting" : "Present", exact: true }).click();
  }
  await expect(chair.getByText("Quorum: 10 of 16 present (9 needed).")).toBeVisible();
  await expect(cochair.getByText("10/16 present")).toBeVisible({ timeout: 10_000 });

  // Open the General Speakers List.
  await chair.getByRole("button", { name: "General Speakers List" }).click();
  await expect(phones[1].getByText("The main list of speeches.", { exact: false })).toBeVisible({ timeout: 10_000 });

  // A delegate joins from a phone; the chair adds a delegation that has no account.
  await phones[0].getByRole("button", { name: "Add me to the speakers list" }).click();
  await expect(phones[0].getByText("You're number 1 on the list.")).toBeVisible();
  await chair.getByPlaceholder("Type a delegation").fill("kenya");
  await chair.getByRole("button", { name: "Add", exact: true }).click();
  await chair.getByPlaceholder("Type a delegation").fill("Kenya");
  await chair.getByRole("button", { name: "Add", exact: true }).click();
  await expect(chair.locator("#speakers").getByRole("alert")).toHaveText("That delegation is already on the list.");
  await expect(display.getByText("Kenya")).toBeVisible({ timeout: 10_000 });
  await shot(chair, "floor-02-chair-list");

  // Kenya jumps ahead, then the chair gives the floor with the keyboard.
  await chair.getByRole("button", { name: "Move Kenya up" }).click();
  await expect(chair.getByRole("list", { name: "Speakers list" }).getByRole("listitem").first()).toContainText("Kenya");
  await chair.locator("body").click({ position: { x: 5, y: 5 } });
  await chair.keyboard.press("n");
  await expect(cochair.getByText("Has the floor").locator("..").getByText("Kenya")).toBeVisible({ timeout: 10_000 });
  // The chair's buttons come back once their own screen shows Kenya speaking.
  await expect(chair.getByText(`Up next: ${COUNTRIES[0]}`)).toBeVisible();
  await expect(chair.getByRole("button", { name: /Next speaker/ })).toBeEnabled();
  await chair.keyboard.press("n");
  await expect(phones[0].getByText("You have the floor. Go ahead.")).toBeVisible({ timeout: 10_000 });
  await expect(display.getByText(COUNTRIES[0])).toBeVisible({ timeout: 10_000 });
  await shot(phones[0], "floor-03-phone-speaking");
  await shot(display, "floor-03-display-speaking");

  // Pause and resume.
  await expect(chair.getByRole("button", { name: /Pause/ })).toBeEnabled();
  await chair.keyboard.press("p");
  await expect(display.getByText("Paused")).toBeVisible({ timeout: 10_000 });
  await expect(chair.getByRole("button", { name: /Resume/ })).toBeEnabled();
  await chair.keyboard.press("p");
  await expect(display.getByText("Paused")).toBeHidden({ timeout: 10_000 });

  // A delegate moves a moderated caucus; the committee votes on phones.
  await phones[1].getByRole("button", { name: "Motions" }).click();
  await phones[1].getByRole("radio", { name: /Moderated caucus/ }).check();
  await phones[1].getByLabel("Topic", { exact: true }).fill("Water for rural schools");
  await phones[1].getByLabel("Minutes", { exact: true }).fill("5");
  await phones[1].getByLabel("Seconds each", { exact: true }).fill("45");
  await shot(phones[1], "floor-04-phone-motion");
  await phones[1].getByRole("button", { name: /Send to the chair/ }).click();
  await expect(phones[1].getByText("Sent to the chair.")).toBeVisible();
  await chair.getByRole("tab", { name: /Motions/ }).click();
  await expect(chair.getByRole("list", { name: "Motions on the floor" })).toContainText(COUNTRIES[1], { timeout: 10_000 });
  await chair.getByRole("button", { name: "Put to a vote" }).click();
  await expect(phones[2].getByText("Vote now", { exact: true })).toBeVisible({ timeout: 10_000 });
  // Nobody speaks during a vote: the clock stops.
  await expect(display.getByText("Paused")).toBeVisible({ timeout: 10_000 });
  await shot(phones[2], "floor-05-phone-vote");
  // Brazil is still on the Motions tab: the banner takes them to the vote.
  await phones[1].getByRole("button", { name: "Go to the vote" }).click();
  for (const p of phones) await p.getByRole("group", { name: "Vote now" }).getByRole("button", { name: "For" }).click();
  await expect(phones[0].getByText("You voted: For.")).toBeVisible();
  await expect(chair.getByText("needs 2 in favor, of 3")).toBeVisible({ timeout: 10_000 });
  await shot(chair, "floor-05-chair-vote");
  await chair.getByRole("button", { name: "Close vote: Passed" }).click();
  await expect(phones[0].getByText("Moderated caucus", { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(display.getByText("Moderated caucus")).toBeVisible({ timeout: 10_000 });

  // A resolution vote counted by roll call, for delegations with and without phones.
  await chair.getByLabel("Moved by", { exact: true }).fill("Norway");
  await chair.getByRole("combobox", { name: /^Motion or point/ }).selectOption("vote_on_resolution");
  await chair.getByRole("button", { name: "Add to the floor" }).click();
  await chair.getByRole("button", { name: "Begin voting" }).click();
  await chair.getByRole("tab", { name: "Roll call", exact: true }).first().click();
  const voteRoll = chair.locator("#vote");
  await voteRoll.getByRole("tab", { name: "Roll call" }).click();
  for (const name of COUNTRIES.slice(3, 10)) await voteRoll.getByRole("group", { name }).getByRole("button", { name: name === "Kenya" ? "No" : "Yes" }).click();
  await phones[0].getByRole("group", { name: "Vote now" }).getByRole("button", { name: "Against" }).click();
  await expect(voteRoll.getByText(/needs \d+ in favor, of 8/)).toBeVisible({ timeout: 10_000 });
  await shot(chair, "floor-06-chair-rollcall");
  await voteRoll.getByRole("button", { name: /Close vote/ }).click();
  await expect(chair.locator("#vote")).toBeHidden({ timeout: 10_000 });
});
