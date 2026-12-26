import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against a local Supabase stack (`supabase start`) and
// `next dev`. Set E2E_BASE_URL to point elsewhere. Every account is synthetic.
export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["**/debug/**"],
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:4420",
    actionTimeout: 15_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
