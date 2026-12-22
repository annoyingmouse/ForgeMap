// The statistical cards as browsers show them.
import AxeBuilder from "@axe-core/playwright"
import { renderWidget } from "../../renderers/calendar.js"
import { CARD_TYPES, PAIR_TYPES } from "../../renderers/options.js"
import { THEMES } from "../../renderers/themes.js"
import { CASES, dataset, sample } from "../../scripts/datasets.js"
import { textContent } from "../helpers/svg.js"
import { expect, mount, serveData, test } from "./fixtures.js"

const available = (data) =>
  CARD_TYPES.filter((type) => data.labels.length > 1 || !PAIR_TYPES.includes(type))

/** Text that leaves the card, runs into other text, or sits on a shape. */
const faults = (page, svg) =>
  page.evaluate((svg) => {
    const main = document.querySelector("main")
    main.innerHTML = svg
    const root = main.querySelector("svg")
    const { width, height } = root.viewBox.baseVal
    const texts = [...root.querySelectorAll("text")].map((t) => ({
      text: t.textContent,
      box: t.getBBox(),
    }))
    const shapes = [...root.querySelectorAll("rect")].slice(1).map((r) => r.getBBox())
    // Text boxes include leading, so allow a little vertical contact.
    const meet = (a, b) =>
      Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 &&
      Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 4
    return [
      ...texts
        .filter(
          ({ box }) =>
            box.x < 8 ||
            box.y < 0 ||
            box.x + box.width > width - 8 ||
            box.y + box.height > height - 6,
        )
        .map((t) => `outside: ${t.text}`),
      ...texts.flatMap((a, i) =>
        texts
          .slice(i + 1)
          .filter((b) => meet(a.box, b.box))
          .map((b) => `overlap: ${a.text} / ${b.text}`),
      ),
      ...texts
        .filter(({ box }) => shapes.some((s) => meet(box, s)))
        .map((t) => `on a shape: ${t.text}`),
    ]
  }, svg)

for (const [name, data] of Object.entries(CASES)) {
  test(`cards are laid out without clipping or collision: ${name}`, async ({ page }) => {
    await page.goto("/blank")
    for (const type of available(data)) {
      expect(await faults(page, renderWidget(data, { type })), type).toEqual([])
    }
  })
}

test("a long custom title stays inside every card", async ({ page }) => {
  await page.goto("/blank")
  for (const type of CARD_TYPES) {
    const svg = renderWidget(sample, { type, title: "W".repeat(100) })
    expect(await faults(page, svg), type).toEqual([])
  }
})

test("cards load as images in every theme", async ({ page }) => {
  await page.goto("/blank")
  const sources = Object.keys(THEMES).flatMap((theme) =>
    CARD_TYPES.map((type) => renderWidget(sample, { type, theme })),
  )
  const widths = await page.evaluate(
    (sources) =>
      Promise.all(
        sources.map(async (svg) => {
          const image = new Image()
          image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
          await image.decode()
          return image.naturalWidth
        }),
      ),
    sources,
  )
  expect(new Set(widths)).toEqual(new Set([400]))
})

/** The README arrangement: a calendar, then cards that wrap. */
async function readme(page, width) {
  await page.setViewportSize({ width, height: 800 })
  await page.goto("/blank")
  const images = [{ type: "diagonal" }, ...CARD_TYPES.map((type) => ({ type }))].map((options) =>
    renderWidget(sample, { ...options, theme: "radical" }),
  )
  return page.evaluate(async (images) => {
    const main = document.querySelector("main")
    main.style.cssText = "max-width:846px;display:flex;flex-wrap:wrap;gap:8px;align-items:start"
    document.body.style.margin = "0"
    main.innerHTML = images
      .map((svg) => {
        const size = svg.match(/width="(\d+)"/)[1]
        return `<img alt="" width="${size}" style="max-width:100%;height:auto" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}">`
      })
      .join("")
    await Promise.all([...main.querySelectorAll("img")].map((image) => image.decode()))
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      boxes: [...main.querySelectorAll("img")].map((image) => {
        const { x, y, width } = image.getBoundingClientRect()
        return { x, y, width, scale: width / image.naturalWidth }
      }),
    }
  }, images)
}

test("cards sit two abreast beneath the calendar", async ({ page }) => {
  const { overflow, boxes } = await readme(page, 900)
  expect(overflow).toBe(0)
  const [calendar, first, second] = boxes
  expect(first.y).toBeGreaterThan(calendar.y)
  expect(second.y).toBe(first.y)
  expect(boxes.slice(1).every((b) => b.scale === 1)).toBe(true)
})

for (const width of [320, 360]) {
  test(`cards stack and stay legible at ${width}px`, async ({ page }) => {
    const { overflow, boxes } = await readme(page, width)
    expect(overflow).toBe(0)
    for (const box of boxes.slice(1)) {
      expect(box.x).toBe(0)
      // The smallest text is 12 units, so this keeps it at 9.5 CSS pixels or more.
      expect(box.scale * 12).toBeGreaterThanOrEqual(9.5)
    }
  })
}

test("each card is named and described", async ({ page }) => {
  await page.goto("/blank")
  for (const type of CARD_TYPES) {
    const svg = renderWidget(sample, { type })
    await page.evaluate((svg) => {
      document.querySelector("main").innerHTML = `<h1>Test</h1>${svg}`
    }, svg)
    const card = page.locator("main svg")
    await expect(card).toHaveRole("img")
    await expect(card).toHaveAccessibleName(svg.match(/<title [^>]+>(.*?)</)[1])
    await expect(card).toHaveAccessibleDescription(/^GitHub and Codeberg, 23 December 2025 to/)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(
      violations.map((v) => v.id),
      type,
    ).toEqual([])
  }
})

test("the statistics card agrees with the web component", async ({ page }) => {
  await serveData(page, "a", sample)
  const map = await mount(page, { src: "/a.json" })
  await expect(map).toHaveAttribute("data-state", "ready")
  const lines = textContent(renderWidget(sample, { type: "stats" }))
  const [total] = lines.find((l) => l.endsWith("contributions")).match(/^[\d,]+/)
  const active = lines[lines.indexOf("Active days") + 1]
  await expect(map.locator("strong")).toHaveText(`${total} contributions`)
  await expect(map.locator(".summary")).toContainText(`${active} active days`)
})

test("the largest safe total still fits every card", async ({ page }) => {
  await page.goto("/blank")
  const data = dataset(["GitHub", "Codeberg"], () => [Number.MAX_SAFE_INTEGER - 1, 1], {
    length: 1,
  })
  for (const type of CARD_TYPES) {
    expect(await faults(page, renderWidget(data, { type })), type).toEqual([])
  }
})
