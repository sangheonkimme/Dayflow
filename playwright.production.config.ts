import { defineConfig } from "playwright/test";

const baseURL = "http://localhost:3211";

export default defineConfig({
  testDir: "./tests/production",
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, browserName: "chromium", locale: "ko-KR" },
  webServer: {
    command: "node node_modules/next/dist/bin/next start --hostname localhost --port 3211",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
