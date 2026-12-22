// WCAG 2.2 SC 2.5.8: day squares are under 24px, so the "Show a day" field has to
// be an equivalent control. See docs/accessibility.md.
import { activity, expect, mount, serveData, test } from "./fixtures.js"

/** Counts differ from day to day, so that showing the wrong day cannot pass. */
function varied() {
  const data = activity()
  data.days.forEach((day, i) => {
    day.counts = [i % 5, i % 7, i % 11]
  })
  return data
}

async function open(page) {
  await serveData(page, "a", varied())
  const map = await mount(page, { src: "/a.json" })
  await expect(map).toHaveAttribute("data-state", "ready")
  return map
}

const views = [
  { name: "Combined" },
  { name: "One" },
  { name: "Two" },
  { name: "Three" },
  { name: "Diagonal" },
  { name: "Diagonal", pair: ["Three", "Two"] },
]

for (const { name, pair } of views) {
  const title = pair ? `${name} with ${pair.join(" and ")}` : name
  test(`the date field does what selecting a day does: ${title}`, async ({ page }) => {
    const map = await open(page)
    await map.locator("nav").getByRole("button", { name, exact: true }).click()
    if (pair) {
      await map.getByLabel("Upper left").selectOption({ label: pair[0] })
      await map.getByLabel("Lower right").selectOption({ label: pair[1] })
    }
    const field = map.getByLabel("Show a day")
    const detail = map.locator(".detail")
    const current = map.locator('.day[tabindex="0"]')

    // First day, a day with nothing for some accounts, a middle day and the last.
    for (const index of [0, 35, 44, 69]) {
      const cell = map.locator(".day").nth(index)
      const date = await cell.getAttribute("data-date")
      await cell.click()
      const bySquare = await detail.textContent()
      expect(bySquare).toBe(await cell.getAttribute("aria-label"))
      await expect(field).toHaveValue(date)

      await map
        .locator(".day")
        .nth((index + 1) % 70)
        .click()
      await field.fill(date)
      await expect(detail).toHaveText(bySquare)
      await expect(current).toHaveAttribute("data-date", date)
      await expect(map.locator(".announcement")).toHaveText(bySquare)
    }
  })
}

test("a chosen day survives a change of view, however it was chosen", async ({ page }) => {
  const map = await open(page)
  const view = (name) => map.locator("nav").getByRole("button", { name, exact: true })
  // Safari does not focus a button when it is clicked, so click without focusing.
  await map.locator(".day").nth(20).dispatchEvent("click")
  await view("Two").click()
  await expect(map.locator('.day[tabindex="0"]')).toHaveAttribute("data-date", "2026-11-03")
  await expect(map.locator(".detail")).toContainText("3 November 2026 · Two 6 · Total 6")
})

test("every control other than a day square is at least 24px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const map = await open(page)
  await map.locator("nav").getByRole("button", { name: "Diagonal" }).click()
  const controls = map.locator("button:not(.day), select, input, summary")
  await expect(controls).toHaveCount(9) // Five views, two lists, the date field and the table.
  for (const control of await controls.all()) {
    const { width, height } = await control.boundingBox()
    expect(
      Math.min(width, height),
      await control.evaluate((c) => c.outerHTML),
    ).toBeGreaterThanOrEqual(24)
  }
})
