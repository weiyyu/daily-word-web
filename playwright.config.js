import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "ui.spec.js",
  workers: 1,
  use: {
    viewport: { width: 390, height: 844 },
    launchOptions: {
      executablePath:
        process.env.LOCALAPPDATA +
        "/ms-playwright/chromium-1259/chrome-win64/chrome.exe",
    },
  },
  reporter: "list",
});
