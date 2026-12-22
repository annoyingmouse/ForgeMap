// The SVG widgets as browsers show them.
import AxeBuilder from "@axe-core/playwright"
import { sampleActivity } from "../../public/forge-map-core.js"
import { renderWidget } from "../../renderers/calendar.js"
import { CALENDAR_TYPES } from "../../renderers/options.js"
import { THEMES } from "../../renderers/themes.js"
import { days as drawnDays, textContent } from "../helpers/svg.js"
import { activity, expect, mount, serveData, test } from "./fixtures.js"

const NOW = Date.parse("2026-12-22T12:00:00Z")
const two = sampleActivity(false, NOW)
const three = sampleActivity(true, NOW)
const options = (type, extra) => ({ type, ...(type === "individual" && { account: 1 }), ...extra })

async function serveSvg(page, svg, path = "/widget.svg") {
  await page.route(`**${path}`, (route) =>
    route.fulfill({ contentType: "image/svg+xml; charset=utf-8", body: svg }),
  )
  return path
}

/** Draws the SVG as an image at this scale and returns the pixels at `points`. */
async function pixels(page, svg, scale, points) {
  await page.goto("/blank")
  return page.evaluate(
    async ({ svg, scale, points }) => {
      const image = new Image()
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
      await image.decode()
      // Ask for the size in the source, so that the vector art is drawn at this scale.
      const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale]
      const canvas = Object.assign(document.createElement("canvas"), { width, height })
      const context = canvas.getContext("2d")
      context.drawImage(image, 0, 0, width, height)
      return points.map(([x, y]) =>
        Array.from(context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data),
      )
    },
    { svg, scale, points },
  )
}

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
const near = (pixel, hex, tolerance = 4) =>
  rgb(hex).every((value, i) => Math.abs(pixel[i] - value) <= tolerance)

for (const type of CALENDAR_TYPES) {
  test(`loads as an ordinary image in every theme: ${type}`, async ({ page }) => {
    await page.goto("/blank")
    for (const theme of Object.keys(THEMES)) {
      const svg = renderWidget(two, options(type, { theme }))
      const path = await serveSvg(page, svg, `/${theme}.svg`)
      const size = await page.evaluate(async (path) => {
        const image = Object.assign(new Image(), { src: path })
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      }, path)
      expect(size).toEqual(
        svg
          .match(/width="(\d+)" height="(\d+)"/)
          .slice(1)
          .map(Number),
      )
    }
  })
}

for (const width of [320, 830, 1200]) {
  for (const scheme of ["light", "dark"]) {
    test(`scales within a ${width}px ${scheme} page`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 })
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto("/blank")
      await serveSvg(page, renderWidget(two, { type: "diagonal", theme: "radical" }))
      const box = await page.evaluate(
        async (background) => {
          document.body.style.background = background
          const image = Object.assign(new Image(), { src: "/widget.svg", alt: "Contributions" })
          image.style.cssText = "max-width:100%;height:auto;display:block"
          document.querySelector("main").append(image)
          await image.decode()
          const { width, height } = image.getBoundingClientRect()
          return { width, ratio: width / height, natural: image.naturalWidth / image.naturalHeight }
        },
        scheme === "dark" ? "#0d1117" : "#ffffff",
      )
      expect(box.width).toBeLessThanOrEqual(width)
      expect(Math.abs(box.ratio - box.natural)).toBeLessThan(0.05)
    })
  }
}

test("paints its own background, whatever is behind it", async ({ page }) => {
  for (const [name, theme] of Object.entries(THEMES)) {
    const [padding] = await pixels(page, renderWidget(two, { theme: name }), 1, [[5, 40]])
    expect(near(padding, theme.background), name).toBe(true)
    expect(padding[3]).toBe(255)
  }
})

const LONG = "A remarkably long account label full of WWWW MMMM and more words besides"
for (const [name, data, extra] of [
  ["ordinary", two, {}],
  [
    "long labels and title",
    { ...three, labels: [LONG, `${LONG} two`, "W".repeat(80)] },
    { title: "W".repeat(100) },
  ],
  ["long labels, diagonal", { ...two, labels: [LONG, `${LONG} two`] }, { type: "diagonal" }],
  ["wide scripts", { ...two, labels: ["漢字".repeat(30), "👩‍💻".repeat(30)] }, {}],
  [
    "many accounts",
    {
      labels: Array.from({ length: 20 }, (_, i) => `Account number ${i + 1}`),
      days: two.days.map((d) => ({ date: d.date, counts: Array(20).fill(900) })),
    },
    {},
  ],
]) {
  test(`keeps text inside the widget and apart: ${name}`, async ({ page }) => {
    await page.goto(await serveSvg(page, renderWidget(data, extra)))
    const faults = await page.evaluate(() => {
      const svg = document.documentElement
      const { width, height } = svg.viewBox.baseVal
      const boxes = [...svg.querySelectorAll("text")].map((t) => ({
        text: t.textContent,
        box: t.getBBox(),
      }))
      const outside = boxes.filter(
        ({ box }) =>
          box.x < 0 || box.y < 0 || box.x + box.width > width - 4 || box.y + box.height > height,
      )
      // Glyph boxes include leading, so allow them to touch by a few units.
      const overlaps = boxes.flatMap((a, i) =>
        boxes
          .slice(i + 1)
          .filter(
            (b) =>
              Math.min(a.box.x + a.box.width, b.box.x + b.box.width) - Math.max(a.box.x, b.box.x) >
                1 &&
              Math.min(a.box.y + a.box.height, b.box.y + b.box.height) -
                Math.max(a.box.y, b.box.y) >
                4,
          )
          .map((b) => `${a.text} / ${b.text}`),
      )
      const squares = [...svg.querySelectorAll("g > rect")].map((r) => r.getBBox())
      const covered = boxes.filter(({ box }) =>
        squares.some(
          (s) =>
            Math.min(box.x + box.width, s.x + s.width) - Math.max(box.x, s.x) > 1 &&
            Math.min(box.y + box.height, s.y + s.height) - Math.max(box.y, s.y) > 4,
        ),
      )
      return { outside: outside.map((b) => b.text), overlaps, covered: covered.map((b) => b.text) }
    })
    expect(faults).toEqual({ outside: [], overlaps: [], covered: [] })
  })
}

test("untrusted text stays text in a parsed document", async ({ page }) => {
  const hostile = `"/><script>window.ran=1</script><a href="https://example.com">`
  const data = { ...two, labels: [hostile, "a\u0000\u202Eb & </svg>"] }
  await page.goto(await serveSvg(page, renderWidget(data, { title: hostile })))
  const found = await page.evaluate(() => ({
    root: document.documentElement.localName,
    errors: document.getElementsByTagName("parsererror").length,
    active: document.querySelectorAll("script, a, foreignObject, image, use").length,
    ran: window.ran ?? 0,
  }))
  expect(found).toEqual({ root: "svg", errors: 0, active: 0, ran: 0 })
})

for (const scale of [0.75, 1, 1.25, 1.5, 2, 3]) {
  test(`splits days the right way without seams or bleeding at ${scale}x`, async ({ page }) => {
    for (const [counts, upper, lower] of [
      [[20, 0], "#128345", "#e7edea"],
      [[0, 20], "#e7edea", "#285ed2"],
    ]) {
      const svg = renderWidget(activity(["A", "B"], counts, 365), { type: "diagonal" })
      const squares = drawnDays(svg).slice(7, 70)
      // Within each 11-unit square: the two corners away from the dividing line, a
      // point either side of it, and just inside the right and bottom edges.
      const offsets = [
        [2, 2],
        [8.5, 8.5],
        [6, 3],
        [5, 8],
        [10.2, 6],
        [6, 10.2],
      ]
      const points = squares.flatMap(({ x, y }) => offsets.map(([dx, dy]) => [x + dx, y + dy]))
      const found = await pixels(page, svg, scale, points)
      const expected = [upper, lower, upper, lower, lower, lower]
      const wrong = found.filter((pixel, i) => {
        const corner = i % offsets.length < 2
        // Edge pixels may be partly the widget's white background at odd scales.
        const edge = i % offsets.length > 3
        if (corner) return !near(pixel, expected[i % offsets.length])
        if (edge) {
          const target = rgb(expected[i % offsets.length])
          return pixel.slice(0, 3).some((v, c) => v < target[c] - 8 || v > 255)
        }
        return false
      })
      expect(wrong.length, `${counts} at ${scale}x`).toBe(0)
      if (scale >= 2) {
        const sides = found.filter((_, i) => i % offsets.length === 2 || i % offsets.length === 3)
        expect(sides.filter((pixel, i) => !near(pixel, i % 2 ? lower : upper, 12)).length).toBe(0)
      }
    }
  })
}

test("is named and described for assistive technology", async ({ page }) => {
  await page.goto("/blank")
  const svg = renderWidget(two, { type: "diagonal", title: "My year" })
  await page.evaluate(
    (svg) => document.querySelector("main").insertAdjacentHTML("beforeend", svg),
    svg,
  )
  const widget = page.locator("main svg")
  await expect(widget).toHaveRole("img")
  await expect(widget).toHaveAccessibleName("My year")
  await expect(widget).toHaveAccessibleDescription(
    /^Diagonal view\. 2,346 contributions on 245 active days .*GitHub \(upper left\): 1,881; Codeberg \(lower right\): 465\.$/,
  )
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})

for (const [name, attributes, extra] of [
  ["combined", {}, {}],
  ["the first account", {}, { type: "individual", account: 0 }],
  ["the third account", {}, { type: "individual", account: 2 }],
  ["diagonal", { diagonal: "" }, { type: "diagonal" }],
  ["a swapped pair", { diagonal: "" }, { type: "diagonal", pair: [2, 1] }],
]) {
  test(`agrees with the web component: ${name}`, async ({ page }) => {
    await serveData(page, "a", three)
    const map = await mount(page, { src: "/a.json", ...attributes })
    await expect(map).toHaveAttribute("data-state", "ready")
    if (extra.type === "individual") {
      await map.locator("nav").getByRole("button", { name: three.labels[extra.account] }).click()
    }
    if (extra.pair) {
      await map.getByLabel("Upper left").selectOption(String(extra.pair[0]))
      await map.getByLabel("Lower right").selectOption(String(extra.pair[1]))
    }
    const component = await map.locator(".day").evaluateAll((cells) =>
      cells.map((c) => {
        const value = (name) => getComputedStyle(c).getPropertyValue(name).trim()
        const upper = value("--upper")
        return c.dataset.lower === undefined ? upper : [upper, value("--lower")]
      }),
    )
    const svg = renderWidget(three, extra)
    expect(drawnDays(svg).map((s) => s.fill)).toEqual(component)

    const [total, active] = textContent(svg)[1].match(/[\d,]+/g)
    await expect(map.locator("strong")).toHaveText(`${total} contributions`)
    await expect(map.locator(".summary")).toContainText(`${active} active days`)
    const shown = await map.locator(".totals li").allTextContents()
    for (const line of textContent(svg).filter((l) => /: [\d,]+$/.test(l))) {
      const [, label, value] = line.match(/^(.*?)(?: \([a-z ]+\))?: ([\d,]+)$/)
      expect(shown).toContain(`${label}: ${value}`)
    }
  })
}
