# Dais

Dais is free, open-source software for running a Model UN conference in real
time, for the secretariat, chairs and delegates. It is MIT licensed and
multi-tenant: it ships with no pre-loaded committees, rooms, schedules, or
language assumptions. Every organization builds its own conference structure
from an empty admin console, and no conference's data lives in this codebase.

## What it covers

Dais runs a whole Model UN conference, from the secretariat to the delegate's phone:

- **Secretariat**: conferences, rooms, committees, schedule, roster and announcements; **topics and a country matrix** per committee; **public delegate registration** with assignment to a committee and country (an assignment becomes a roster invite the delegate claims by signing in); **rules of procedure** per conference (quorum, procedural and substantive majorities, motion precedence); awards and feedback overview; exports and archiving.
- **Chairs**: one console with the speakers list, moderated and unmoderated caucuses, motions ranked by precedence, voting, attendance with live **quorum**, the timer, a room display, requests, documents in the chair's Google Drive, **notes** oversight, **working paper and resolution review**, and **awards**.
- **Delegates**: their place in the speaking order, motions, requests, **notes** to other delegates or the chair, **working papers, draft resolutions and amendments** with sponsors and signatories, and **feedback** on the chair, committee and conference.
- Bilingual (English and Spanish), and nothing is specific to one school: any organization signs up and builds its conference from an empty console.

When you pull a new version, apply any migrations in `supabase/migrations/` you haven't run yet, in filename order (`supabase db push` does this for you).

## Stack

Next.js 16 (App Router) + TypeScript + Tailwind, on Supabase (Postgres +
Realtime + Auth, permissions enforced via Postgres RLS). Committee documents
live in the chair's own Google Drive, not Supabase Storage. pnpm workspace.

## Repository layout

```
apps/web/            Next.js app
supabase/migrations/  Schema + RLS, applied in filename order; never edited
                       by hand in the Supabase dashboard
supabase/tests/       pgTAP tests for the schema and its policies
```

## Local setup

### 1. Prerequisites

- Node.js 22 (Next.js 16 needs 20.9 or later; supabase-js warns below 22)
- pnpm (`corepack enable` or `npm i -g pnpm`)

### 2. Create a Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. Open your project's **Connect** dialog (or **Settings → API Keys**) and
   copy the Project URL, the **publishable** key (`sb_publishable_...`) and a
   **secret** key (`sb_secret_...`). Supabase is retiring the older `anon` and
   `service_role` keys; they still work in the same two variables, but use
   the new ones for a new project.
3. Apply the migrations in `supabase/migrations/` in order, either via the
   [Supabase CLI](https://supabase.com/docs/guides/cli) (`supabase link` then
   `supabase db push`) or by pasting each file's contents into the SQL editor
   in order. Do not hand-edit schema in the dashboard afterwards: every
   schema change should be a new migration file.
4. Under **Authentication → Providers**, enable **Email** (magic link is on
   by default) and **Google**.
5. **Before any real event, set up your own email sender** (Authentication →
   Emails → SMTP Settings; any provider such as Resend, Postmark or Amazon SES
   works). Supabase's built-in sender is for testing only: it delivers a
   couple of emails per hour, and only to your project's team members, so a
   room of delegates signing in by magic link will mostly get nothing. Then
   raise **Authentication → Rate Limits → emails per hour** to cover your
   largest committee signing in at once. On the same page, the limit on
   sign-ins is counted per IP address, and a whole venue on one Wi-Fi shares
   one address, so raise it too before the first session.
6. **Turn off public Realtime channels.** In **Realtime → Settings**, switch
   off **Allow public access to channels**. Dais only uses a private committee
   channel, checked against the policies in
   `20270101000002_private_committee_channel.sql`; with public access on,
   anyone holding your publishable key can open public channels on your
   project.

### 3. Create a Google OAuth client

Dais uses Google OAuth twice, for two different purposes. You can reuse one
OAuth client for both, or create two:

- **Sign-in ("Google Sign-In")**: configured inside Supabase, under
  **Authentication → Providers → Google**. Create an OAuth 2.0 Client ID in
  the [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
  (type: Web application), add the redirect URI Supabase's Google provider
  page shows you, and paste the client ID/secret into that Supabase provider
  screen.
- **Document storage (Drive)**: a separate OAuth consent flow the app itself
  runs when a chair connects their Drive, requesting the narrow `drive.file`
  scope so it can only see files it creates. This uses the
  `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` /
  `GOOGLE_OAUTH_REDIRECT_URI` env vars below, and you only need it if chairs
  will keep committee documents in Drive.

### 4. Configure environment variables

```
cp apps/web/.env.example apps/web/.env.local
```

Fill in the Supabase values from step 2: the publishable key goes in
`NEXT_PUBLIC_SUPABASE_ANON_KEY` and the secret key in
`SUPABASE_SERVICE_ROLE_KEY` (the names predate the new keys; the secret key
is only read on the server). The Google Drive and encryption key variables
are only needed for Drive documents.

### 5. Install and run

```
pnpm install
pnpm dev
```

Visit `http://localhost:3000`. You'll be redirected to sign in, then to an
empty admin dashboard where you can create your organization.

`pnpm dev` listens on `127.0.0.1` only, so nobody else on your Wi-Fi can
reach your dev server. To try the delegate screens on a real phone, run
`pnpm --filter web exec next dev -H 0.0.0.0` on a network you trust, and
stop it afterwards.

### 6. Local database and tests (optional)

The end-to-end tests and the database tests run against a local Supabase
stack in Docker, configured by `supabase/config.jsonc`:

```
pnpm db:start     # local Supabase, published on 127.0.0.1 only
pnpm db:test      # pgTAP tests in supabase/tests
pnpm db:stop
```

By default the Supabase CLI publishes the local database, API and mail
catcher on every network interface, with well-known passwords.
`pnpm db:start` runs it on a Docker network created with
`com.docker.network.bridge.host_binding_ipv4=127.0.0.1`, as the Supabase
local development guide recommends, so they stay on your machine. Check
with `lsof -nP -iTCP -sTCP:LISTEN`: every Supabase port should show
`127.0.0.1`. This holds on Colima and Linux Docker. Docker Desktop has been
reported to ignore the option (supabase/cli#1397), so check there too.

## Licence

MIT. See [LICENSE](LICENSE).
