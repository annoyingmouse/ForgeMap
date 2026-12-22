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
await browser.close()
server.close()
