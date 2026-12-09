import { defineConfig, devices } from "@playwright/test";
import { E2E_DATABASE_DIRECTORY, E2E_SETUP_TOKEN } from "./e2e/accounts";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
/** A second app without any account, for the first-run setup. Its database lives in memory. */
const EMPTY_PORT = 3101;
const EMPTY_BASE_URL = `http://localhost:${EMPTY_PORT}`;
const FIRST_OWNER = /first-owner\.spec\.ts/;
/** A third app with e-mail verification on, also empty and in memory. */
const VERIFY_PORT = 3102;
const VERIFY_BASE_URL = `http://localhost:${VERIFY_PORT}`;
const VERIFICATION = /verification\.spec\.ts/;
const NEXT_START = "node node_modules/next/dist/bin/next start --port";

const APP_ENV: Record<string, string> = {
  DB_DRIVER: "pglite",
  DB_PGLITE_DIR: E2E_DATABASE_DIRECTORY,
  DATABASE_URL: "",
  STORAGE_PROVIDER: "local",
  // Local uploads are served under /assets/uploads (see src/app/assets/uploads).
  STORAGE_LOCAL_DIR: "public/assets/uploads",
  STORAGE_PUBLIC_URL_PREFIX: "",
  SUPABASE_URL: "",
  SUPABASE_SECRET_KEY: "",
  MAIL_PROVIDER: "console",
  // `next start` runs as production: console mail is refused there unless this is set (mails stay in the log).
  MAIL_ALLOW_DEV_PROVIDER: "true",
  BREVO_API_KEY: "",
  BETTER_AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else-0123456789",
  BETTER_AUTH_URL: BASE_URL,
  AUTH_REQUIRE_EMAIL_VERIFICATION: "false",
  // Required by auth in production; e2e/test.ts sends this header.
  HTTP_CLIENT_IP_HEADER: "x-real-ip",
  FEATURE_LEGACY_SYNTHS: "true",
  FEATURE_AUDIO: "false",
  DEVELOPMENT: "false",
};

/**
 * Browser tests against the production build (`pnpm build` first; the pre-push hook does both).
 * The app runs on its own throw-away PGlite database with local file storage and mails in the log. Every setting
 * that could reach real data is set here explicitly: these values win over the .env files Next.js loads.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    locale: "en-US",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"], testIgnore: [FIRST_OWNER, VERIFICATION] },
    // Safari's engine: same tests, run after Chromium on the same database.
    { name: "webkit", use: { ...devices["Desktop Safari"] }, dependencies: ["setup"], testIgnore: [FIRST_OWNER, VERIFICATION] },
    // Only once: the setup closes for good with the first account.
    { name: "first-owner", testMatch: FIRST_OWNER, use: { ...devices["Desktop Chrome"], baseURL: EMPTY_BASE_URL } },
    // Once as well: it needs the setup of its own instance first.
    { name: "verification", testMatch: VERIFICATION, use: { ...devices["Desktop Chrome"], baseURL: VERIFY_BASE_URL } },
  ],
  webServer: [
    {
      command: `node node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.json scripts/e2e-prepare.mts && ${NEXT_START} ${PORT}`,
      url: BASE_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
      env: APP_ENV,
    },
    {
      command: `${NEXT_START} ${EMPTY_PORT}`,
      url: EMPTY_BASE_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
      env: { ...APP_ENV, DB_PGLITE_DIR: "memory://", BETTER_AUTH_URL: EMPTY_BASE_URL, SETUP_TOKEN: E2E_SETUP_TOKEN },
    },
    {
      command: `${NEXT_START} ${VERIFY_PORT}`,
      url: VERIFY_BASE_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        ...APP_ENV,
        DB_PGLITE_DIR: "memory://",
        BETTER_AUTH_URL: VERIFY_BASE_URL,
        SETUP_TOKEN: E2E_SETUP_TOKEN,
        AUTH_REQUIRE_EMAIL_VERIFICATION: "true",
      },
    },
  ],
});
