import { defineConfig, devices } from "@playwright/test";

process.env.GLAUX_EVIDENCE_RUN ??= Date.now().toString(36);

const pagesPort = process.env.GLAUX_PAGES_PORT ?? "8788";
const pagesBaseUrl = `http://127.0.0.1:${pagesPort}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  timeout: 90_000,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"]],
  use: {
    colorScheme: "light",
    baseURL: pagesBaseUrl,
    launchOptions: {
      args: ["--host-resolver-rules=MAP www.glauxagent.com 127.0.0.1"],
    },
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run preview:pages",
    url: pagesBaseUrl,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
