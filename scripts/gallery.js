// A local page for reviewing the widgets by eye: npm run gallery
// Writes to gallery/, which Git ignores. Your own activity is included if present.
// An export, so that tests can build it elsewhere from invented activity.
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { sampleActivity } from "../public/forge-map-core.js"
import { DEMO_TIME } from "../render.js"
import { renderWidget } from "../renderers/calendar.js"
import { CALENDAR_TYPES, CARD_TYPES, PAIR_TYPES } from "../renderers/options.js"
import { escapeXml } from "../renderers/svg.js"
import { THEMES } from "../renderers/themes.js"
import { CASES } from "./datasets.js"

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

export async function buildGallery({
  activityPath = fileURLToPath(project("public/activity.json")),
  out = fileURLToPath(project("gallery")),
  log = console,
} = {}) {
  await mkdir(out, { recursive: true })
  const sections = []
  let count = 0

  async function section(heading, widgets, width) {
    const figures = []
    for (const [caption, data, options] of widgets) {
      const file = `${++count}.svg`
      const svg = renderWidget(data, options)
      await writeFile(join(out, file), svg)
      const size = `${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB`
      figures.push(
        `<figure style="max-width:${width ?? 830}px"><figcaption>${escapeXml(caption)} · ${size}</figcaption>` +
          `<img src="${file}" alt="${escapeXml(caption)}"></figure>`,
      )
    }
    sections.push(`<section><h2>${escapeXml(heading)}</h2>${figures.join("")}</section>`)
  }

  /** A diagonal calendar and an overlap card need a second account. */
  const available = (types, data) =>
    types.filter((type) => data.labels.length > 1 || !PAIR_TYPES.includes(type))

  const everyType = (data, theme) =>
    available(CALENDAR_TYPES, data).map((type) => [
      `${type}, ${theme}`,
      data,
      { type, theme, ...(type === "individual" && { account: 0 }) },
    ])

  const cards = (data, theme) =>
    available(CARD_TYPES, data).map((type) => [`${type}, ${theme}`, data, { type, theme }])

  // Which widgets share a row of a profile layout, by type so that omissions do no harm.
  const PROFILE_ROWS = [
    ["diagonal", "individual"],
    ["stats", "streak"],
    ["comparison", "distribution"],
    ["weekdays", "monthly"],
    ["overlap"],
  ]

  /** How the whole collection might sit in a profile README. */
  async function profile(data, theme, file, heading) {
    const images = new Map()
    const add = async (type, options, alt) => {
      const svg = renderWidget(data, { theme, type, ...options })
      await writeFile(join(out, `${file}-${type}.svg`), svg)
      const width = svg.match(/width="(\d+)"/)[1]
      images.set(type, `<img src="${file}-${type}.svg" width="${width}" alt="${alt}">`)
    }
    if (data.labels.length > 1) await add("diagonal", {}, "Contribution calendar")
    else await add("individual", { account: 0 }, "Contribution calendar")
    for (const type of available(CARD_TYPES, data)) await add(type, {}, `${type} widget`)
    const rows = PROFILE_ROWS.map((types) => types.map((type) => images.get(type)).join("")).filter(
      Boolean,
    )
    const dark = !["forgemap", "drmsite"].includes(theme)
    await writeFile(
      join(out, `${file}.html`),
      `<!doctype html><html lang="en-GB"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title>
<style>
  body { margin: 0; padding: 16px; font: 16px system-ui;
    background: ${dark ? "#0d1117" : "#ffffff"}; color: ${dark ? "#e6edf3" : "#1f2328"} }
  main { max-width: 846px; margin: 0 auto }
  p { display: flex; flex-wrap: wrap; gap: 9px; align-items: flex-start; margin: 0 0 9px }
  img { max-width: 100%; height: auto }
</style>
<main><h1>${heading}</h1>
${rows.map((row) => `<p>${row}</p>`).join("\n")}
</main></html>
`,
    )
  }

  let yours = ""
  try {
    const real = JSON.parse(await readFile(activityPath, "utf8"))
    const themes = ["radical", "forgemap", "dark", "drmsite"]
    await section(
      "Your activity (local only)",
      themes.flatMap((t) => [...everyType(real, t), ...cards(real, t)]),
    )
    for (const theme of themes) {
      await profile(real, theme, `local-${theme}`, `Your profile, ${theme}`)
    }
    const links = themes.map((theme) => `<a href="local-${theme}.html">${theme}</a>`)
    yours = `With your data: ${links.join(", ")}.`
  } catch (error) {
    if (error.code !== "ENOENT") throw error
    log.log("No activity data, so only sample data is shown.")
  }
  for (const theme of Object.keys(THEMES)) {
    await section(`Theme: ${theme}`, everyType(two, theme))
  }
  for (const theme of Object.keys(THEMES)) {
    await section(`Cards: ${theme}`, cards(two, theme), 400)
  }
  for (const [name, data] of Object.entries(CASES)) {
    await section(`Cards: ${name.toLowerCase()}`, cards(data, "radical"), 400)
  }
  for (const width of [320, 360]) {
    await section(`Cards narrow: ${width}px`, cards(two, "radical"), width)
  }
  for (const theme of ["radical", "forgemap", "dark", "drmsite"]) {
    await profile(two, theme, `profile-${theme}`, `Sample profile, ${theme}`)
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
  section { display: flex; flex-wrap: wrap; gap: 0 16px; align-items: flex-start }
  h2 { width: 100% }
  figure { width: 100% }
  img { width: 100%; height: auto; display: block }
</style>
<h1>ForgeMap widget gallery</h1>
<p>Profile layouts: <a href="profile-radical.html">radical</a>, <a href="profile-forgemap.html">forgemap</a>, <a href="profile-dark.html">dark</a>, <a href="profile-drmsite.html">drmsite</a>.
${yours}</p>
<p><label><input type="checkbox" onchange="document.body.classList.toggle('dark', this.checked)"> Dark page background</label></p>
${sections.join("\n")}
</html>
`
  await writeFile(join(out, "index.html"), page)
  log.log(`${count} widgets: ${join(out, "index.html")}`)
  return count
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await buildGallery()
}
