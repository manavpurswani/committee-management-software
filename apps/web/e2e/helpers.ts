import os from "node:os";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import WebSocket from "ws";

// Reads apps/web/.env.local (written for the local stack) without printing it.
function env(name: string): string {
  if (process.env[name]) return process.env[name]!;
  const file = readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
  const line = file.split("\n").find((l) => l.startsWith(`${name}=`));
  if (!line) throw new Error(`${name} missing from .env.local`);
  return line.slice(name.length + 1).trim();
}

export const SUPABASE_URL = env("NEXT_PUBLIC_SUPABASE_URL");
const ANON = env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:4420";
export const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:4425";
const PASSWORD = "dais-e2e-password-1";

export function admin() {
  return createClient(SUPABASE_URL, env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
    // Node 20 has no global WebSocket; supabase-js needs one even if unused.
    realtime: { transport: WebSocket as unknown as typeof globalThis.WebSocket },
  });
}

/** A browser-side client: the public key, optionally signed in as a synthetic user. What an attacker has. */
export async function publicClient(email?: string) {
  const sb = createClient(SUPABASE_URL, ANON, {
    auth: { persistSession: false },
    realtime: { transport: WebSocket as unknown as typeof globalThis.WebSocket },
  });
  if (email) {
    await ensureUser(email, email.split("@")[0]);
    const { data, error } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
    if (error) throw error;
    await sb.realtime.setAuth(data.session!.access_token);
  }
  return sb;
}

/** A synthetic account with a confirmed email (created on first use). */
export async function ensureUser(email: string, fullName: string) {
  const sb = admin();
  const { error } = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error && !/already|registered|exists/i.test(error.message)) throw error;
}

/** Signs a browser context in as `email`, using the same cookies @supabase/ssr writes. */
export async function signInContext(context: BrowserContext, email: string, fullName = email.split("@")[0]) {
  await ensureUser(email, fullName);
  const jar: { name: string; value: string }[] = [];
  const sb = createServerClient(SUPABASE_URL, ANON, {
    realtime: { transport: WebSocket as unknown as typeof globalThis.WebSocket },
    cookies: {
      getAll: () => jar,
      setAll: (cookies) => {
        for (const c of cookies) {
          const i = jar.findIndex((j) => j.name === c.name);
          if (i >= 0) jar.splice(i, 1);
          if (c.value) jar.push({ name: c.name, value: c.value });
        }
      },
    },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  const url = new URL(BASE_URL);
  await context.addCookies(jar.map((c) => ({ name: c.name, value: c.value, domain: url.hostname, path: "/", sameSite: "Lax" as const })));
  // The app's own callback links invites to confirmed emails; do the same here.
  const page = await context.newPage();
  await page.goto("/admin");
  await page.close();
}

export async function newSignedInPage(browser: Browser, email: string, fullName?: string, options: Parameters<Browser["newContext"]>[0] = {}) {
  const context = await browser.newContext(options);
  await signInContext(context, email, fullName);
  const page = await context.newPage();
  return { context, page };
}

/** The most recent sign-in link Mailpit received for `email`. */
export async function latestMagicLink(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const body = (await res.json()) as { messages?: { ID: string }[] };
    if (body.messages?.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${body.messages[0].ID}`)).json();
      const match = String(msg.HTML ?? msg.Text).match(/href="([^"]+verify[^"]+)"/) ?? String(msg.Text).match(/(http\S+verify\S+)/);
      if (match) return match[1].replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no email for ${email}`);
}

export async function shot(page: Page, name: string) {
  // Screenshots go outside the repo (SHOTS_DIR, or the OS temp folder).
  const dir = process.env.SHOTS_DIR ?? path.join(os.tmpdir(), "dais-shots");
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
}
