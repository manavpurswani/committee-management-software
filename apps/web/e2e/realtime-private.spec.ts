import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, newSignedInPage, publicClient } from "./helpers";
import { seedConference } from "./seed";

type Joined = { status: string; presence: number };

// Joins a channel and reports whether it got in and how many people it sees online.
async function join(sb: SupabaseClient, topic: string, isPrivate: boolean): Promise<Joined> {
  const ch = sb.channel(topic, { config: { private: isPrivate } });
  let synced = 0;
  ch.on("presence", { event: "sync" }, () => {
    synced = Object.values(ch.presenceState()).flat().length;
  });
  const status = await new Promise<string>((resolve) => {
    const t = setTimeout(() => resolve("TIMED_OUT"), 8000);
    ch.subscribe((s) => {
      if (s === "SUBSCRIBED" || s === "CHANNEL_ERROR" || s === "CLOSED") {
        clearTimeout(t);
        resolve(s);
      }
    });
  });
  await new Promise((r) => setTimeout(r, 3000));
  const presence = Math.max(synced, Object.values(ch.presenceState()).flat().length);
  await sb.removeChannel(ch);
  return { status, presence };
}

// The committee channel carries the chairs' presence; only the committee may join it.
test("only committee members can join the committee channel", async ({ browser }) => {
  const s = await seedConference(2);
  const topic = `committee:${s.committeeId}`;
  const chair = await newSignedInPage(browser, s.emails.chair, "Chair Rivera");
  await chair.page.goto(`/committee/${s.committeeId}`);
  await expect(chair.page.getByText("Live", { exact: true })).toBeVisible({ timeout: 15_000 });

  const outsider = await publicClient(`outsider-${Date.now()}@example.test`);
  const member = await publicClient(s.emails.delegates[0]);
  const anon = await publicClient();

  expect((await join(anon, topic, true)).status).toBe("CHANNEL_ERROR");
  expect((await join(outsider, topic, true)).status).toBe("CHANNEL_ERROR");
  const asMember = await join(member, topic, true);
  expect(asMember.status).toBe("SUBSCRIBED");
  expect(asMember.presence).toBeGreaterThan(0); // the chair, online

  // Joining the same name as a public channel is a different channel: no presence leaks.
  const publicJoin = await join(anon, topic, false);
  expect(publicJoin.presence).toBe(0);

  for (const c of [outsider, member, anon]) await c.removeAllChannels();
  await chair.context.close();
  const { data } = await admin().auth.admin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((x) => x.email?.startsWith("outsider-"))) await admin().auth.admin.deleteUser(u.id);
});
