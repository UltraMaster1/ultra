import { defineConfig } from "@playwright/test";
import { TEST_PREVIEW_SECRET } from "./tests/support/secrets";

const PORT = Number(process.env.E2E_PORT ?? 3301);
const hookSecret = `v1,whsec_${Buffer.alloc(32, 7).toString("base64")}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Uses the installed Google Chrome when present; CI installs Playwright's own Chromium.
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    { name: "phone", use: { viewport: { width: 375, height: 812 } } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    env: {
      NODE_ENV: "production",
      ROOT_DOMAIN: "getultra.com",
      APPS_DOMAIN: "ultraapps.com",
      SUPABASE_URL: "https://e2e.supabase.co",
      SUPABASE_ANON_KEY: "anon-key-e2e-0123456789",
      SUPABASE_SERVICE_ROLE_KEY: "service-key-e2e-0123456789",
      SEND_EMAIL_HOOK_SECRET: hookSecret,
      RESEND_API_KEY: "re_e2e",
      PREVIEW_SIGNING_SECRET: TEST_PREVIEW_SECRET,
      ALLOW_LOCALHOST_APPS: "1",
      ULTRA_FIXTURES: "1",
      ULTRA_TEST_MODE: "1",
    },
  },
});
