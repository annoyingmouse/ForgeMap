import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "./fixtures.js"

const isDaySquare = (node) => /^<button\b[^>]*\bclass="day"/.test(node.html)

/**
 * Every axe violation, plus anything axe could not decide about target size.
 * Day squares are the one accepted case: they are under 24px, and the date field
 * is their equivalent control (WCAG 2.5.8; see docs/accessibility.md).
 */
async function audit(page) {
  const { violations, incomplete } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze()
  const targetSize = [...violations, ...incomplete].filter((r) => r.id === "target-size")
  const results = [
    ...violations.filter((r) => r.id !== "target-size"),
    ...targetSize.map((r) => ({ ...r, nodes: r.nodes.filter((node) => !isDaySquare(node)) })),
  ]
  return results.flatMap((r) => r.nodes.map((node) => `${r.id}: ${node.target}`))
}

for (const width of [1280, 768, 375, 320]) {
  test(`lays out at ${width}px with square days`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.goto("/")
    const map = page.locator("forge-map")
    await expect(map.locator(".day")).toHaveCount(365)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const uneven = await map
      .locator(".day")
      .evaluateAll(
        (days) =>
          days.filter(
            (d) => d.offsetWidth !== days[0].offsetWidth || d.offsetHeight !== d.offsetWidth,
          ).length,
      )
    expect(uneven).toBe(0)
    if (width === 1280) {
      expect(await map.locator(".scroll").evaluate((s) => s.scrollWidth <= s.clientWidth)).toBe(
        true,
      )
    }
  })
}

test("has no automatically detectable accessibility violations", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator(".day")).toHaveCount(365)
  expect(await audit(page)).toEqual([])
  await page.getByLabel("Try a third sample account").check()
  await page.getByText("Show activity as a table").click()
  expect(await audit(page)).toEqual([])
})

test("the day square exemption does not hide other small targets", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator(".day")).toHaveCount(365)
  await page.evaluate(() => {
    const small = (id) =>
      `<button id="${id}" style="width:12px;height:12px;padding:0;border:0" aria-label="${id}"></button>`
    // Two crowded buttons outside the component, and two inside its shadow root.
    document.querySelector("main").insertAdjacentHTML("beforeend", small("a") + small("b"))
    const root = document.querySelector("forge-map").shadowRoot
    root
      .querySelector("footer")
      .insertAdjacentHTML("beforeend", `<div>${small("c") + small("d")}</div>`)
  })
  const found = (await audit(page)).filter((v) => v.startsWith("target-size"))
  for (const id of ["#a", "#c"]) expect(found.join()).toContain(id)
})

test("passes the audit on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto("/")
  await expect(page.locator(".day")).toHaveCount(365)
  expect(await audit(page)).toEqual([])
})

test("keeps squares, halves and pressed states in forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" })
  await page.goto("/")
  const busy = page.locator('.day[data-upper="4"][data-lower="0"]').first()
  const idle = page.locator('.day[data-upper="0"]').first()
  await expect(busy).toHaveCSS("border-top-style", "solid")
  const style = (locator, name) => locator.evaluate((d, name) => getComputedStyle(d)[name], name)
  expect(await style(busy, "backgroundImage")).toContain("linear-gradient")
  expect(await style(idle, "backgroundImage")).toBe("none")
  const colour = (locator) => style(locator, "backgroundColor")
  const pressed = page.locator('forge-map nav [aria-pressed="true"]')
  const other = page.locator('forge-map nav [aria-pressed="false"]').first()
  expect(await colour(pressed)).not.toBe(await colour(other))
})
