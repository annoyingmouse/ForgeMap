// A local page for reviewing the widgets by eye: npm run gallery
// Writes to gallery/, which Git ignores. Your own activity is included if present.
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { sampleActivity } from "../public/forge-map-core.js"
import { DEMO_TIME } from "../render.js"
import { renderWidget } from "../renderers/calendar.js"
import { TYPES } from "../renderers/options.js"
import { escapeXml } from "../renderers/svg.js"
import { THEMES } from "../renderers/themes.js"

const project = (path) => new URL(`../${path}`, import.meta.url)

/** Deterministic variations on the sample data. */
function variation(change, extra = false) {
  const data = sampleActivity(extra, DEMO_TIME)
  return { ...data, days: data.days.map((d, i) => ({ date: d.date, counts: change(d.counts, i) })) }
}
const two = sampleActivity(false, DEMO_TIME)
const three = sampleActivity(true, DEMO_TIME)
const cases = [
  ["No activity", variation(() => [0, 0])],
  ["One account only active", variation(([a]) => [a, 0])],
  ["Heavy activity", variation(([a, b], i) => [a * 9 + (i % 3), b * 9 + 11])],
  ["Every day shared", variation((_, i) => [1 + (i % 14), 1 + ((i * 3) % 14)])],
  [
    "Long labels",
    {
      ...three,
      labels: [
        "Personal projects and experiments on GitHub dot com",
        "Codeberg — community work & <volunteering>",
        "A very long employer name: WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
      ],
    },
  ],
]

await mkdir(project("gallery/"), { recursive: true })
const sections = []
let count = 0

async function section(heading, widgets, width) {
  const figures = []
  for (const [caption, data, options] of widgets) {
    const file = `${++count}.svg`
    const svg = renderWidget(data, options)
    await writeFile(project(`gallery/${file}`), svg)
    const size = `${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB`
    figures.push(
      `<figure style="max-width:${width ?? 830}px"><figcaption>${escapeXml(caption)} · ${size}</figcaption>` +
        `<img src="${file}" alt="${escapeXml(caption)}"></figure>`,
    )
  }
  sections.push(`<section><h2>${escapeXml(heading)}</h2>${figures.join("")}</section>`)
}

const everyType = (data, theme) =>
  TYPES.map((type) => [
    `${type}, ${theme}`,
    data,
    { type, theme, ...(type === "individual" && { account: 0 }) },
  ])

try {
  const real = JSON.parse(await readFile(project("public/activity.json"), "utf8"))
  const themes = ["radical", "forgemap", "dark"]
  await section(
    "Your activity (local only)",
    themes.flatMap((t) => everyType(real, t)),
  )
} catch (error) {
  if (error.code !== "ENOENT") throw error
  console.log("No public/activity.json, so only sample data is shown.")
}
for (const theme of Object.keys(THEMES)) {
  await section(`Theme: ${theme}`, everyType(two, theme))
}
await section("Three accounts", [
  ["combined", three, { theme: "radical" }],
  ["diagonal, first and third", three, { type: "diagonal", pair: [0, 2], theme: "radical" }],
  ["individual, third", three, { type: "individual", account: "Work", theme: "radical" }],
])
for (const [name, data] of cases) {
  await section(name, [
    ...everyType(data, "radical"),
    ["diagonal, forgemap", data, { type: "diagonal" }],
  ])
}
await section("Options", [
  [
    "no title, border, legend or totals",
    two,
    { showTitle: false, showBorder: false, showLegend: false, showTotals: false },
  ],
  ["totals without a legend", two, { showLegend: false, theme: "dark" }],
  [
    "custom title and colours, square corners",
    two,
    {
      type: "diagonal",
      title: "Dominic’s code & <things>",
      radius: 0,
      accountColours: { 0: "#ffd166", 1: "#06d6a0" },
      theme: "dracula",
    },
  ],
])
for (const width of [360, 495]) {
  await section(
    `Narrow: ${width}px`,
    ["radical", "forgemap"].map((theme) => [theme, two, { type: "diagonal", theme }]),
    width,
  )
}
await section("Wide: 1200px", [["radical", two, { type: "diagonal", theme: "radical" }]], 1200)

const page = `<!doctype html>
<html lang="en-GB">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ForgeMap widget gallery</title>
<style>
  body { font: 15px system-ui; margin: 24px; background: #fff; color: #1f2328 }
  body.dark { background: #0d1117; color: #e6edf3 }
  figure { margin: 0 0 24px }
  img { width: 100%; height: auto; display: block }
</style>
<h1>ForgeMap widget gallery</h1>
<p><label><input type="checkbox" onchange="document.body.classList.toggle('dark', this.checked)"> Dark page background</label></p>
${sections.join("\n")}
</html>
`
await writeFile(project("gallery/index.html"), page)
console.log(`${count} widgets: ${fileURLToPath(project("gallery/index.html"))}`)
