import { defineConfig } from "@playwright/test"

// Tests serve the project through request interception, so no server or network is needed.
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://forgemap.test", timezoneId: "UTC" },
  projects: ["chromium", "firefox", "webkit"].map((name) => ({
    name,
    use: { browserName: name },
  })),
})
