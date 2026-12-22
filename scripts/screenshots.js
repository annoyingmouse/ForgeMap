// Regenerates the README screenshots from the demonstration page: npm run screenshots
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import { startServer } from "../server.js"

const output = (name) => fileURLToPath(new URL(`../docs/screenshots/${name}.png`, import.meta.url))
const server = await startServer(0)
const url = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch()

async function shoot(name, { width = 1100, combined = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 })
  // A fixed date keeps the pictures the same from one run to the next.
  await page.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"))
  await page.goto(url)
  if (combined) await page.getByRole("button", { name: "Combined" }).click()
  await page.locator("forge-map").screenshot({ path: output(name) })
  await page.close()
}

await shoot("diagonal")
await shoot("combined", { combined: true })
await shoot("mobile", { width: 375 })
// The whole themed page, on a desktop and a phone.
for (const [name, width] of [
  ["themed-desktop", 1100],
  ["themed-mobile", 375],
]) {
  const page = await browser.newPage({ viewport: { width, height: 600 }, deviceScaleFactor: 2 })
  await page.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"))
  await page.goto(`${url}/themed.html`)
  await page.locator('forge-map[data-state="ready"]').waitFor()
  await page.screenshot({ path: output(name), fullPage: true })
  await page.close()
}
await browser.close()
server.close()
