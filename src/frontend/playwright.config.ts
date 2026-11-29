import fs from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const localUvicorn = path.resolve(__dirname, "../../.venv/bin/uvicorn");
const uvicornCommand = fs.existsSync(localUvicorn) ? localUvicorn : "uvicorn";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    viewport: { width: 1280, height: 900 },
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      name: "Backend",
      command: `${uvicornCommand} main:app --app-dir ../backend --host 127.0.0.1 --port 8100`,
      url: "http://127.0.0.1:8100/api/health",
      timeout: 60_000,
      reuseExistingServer: !process.env.CI,
      env: {
        ALLOWED_ORIGINS: "http://127.0.0.1:3100,http://localhost:3100",
      },
    },
    {
      name: "Frontend",
      command: "npx next dev --hostname 127.0.0.1 --port 3100",
      url: "http://127.0.0.1:3100",
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: {
        NEXT_PUBLIC_API_URL: "http://127.0.0.1:8100",
        NEXT_DIST_DIR: ".next-e2e",
      },
    },
  ],
});
