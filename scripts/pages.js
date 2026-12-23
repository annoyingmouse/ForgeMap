// Builds the folder that GitHub Pages publishes: activity.json and the statistical
// cards, all from one collection. Either the whole folder is replaced or none of it.
import { mkdir, readdir, readFile, rename, rm } from "node:fs/promises"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { collect } from "../collect.js"
import { dateWindow } from "../merge.js"
import { parseActivity } from "../public/forge-map-core.js"
import { render } from "../render.js"
import { CALENDAR_TYPES, PAIR_TYPES, TYPES } from "../renderers/options.js"

const fromProject = (path) => fileURLToPath(new URL(path, import.meta.url))
const CARD_SETTINGS = ["theme", "background", "border", "text", "heading", "muted", "radius"]
const MAX_BYTES = 500_000

/** Every statistical card. Those comparing a pair need at least two accounts. */
export const cardTypes = (accounts) =>
  TYPES.slice(CALENDAR_TYPES.length).filter((type) => accounts > 1 || !PAIR_TYPES.includes(type))

/** The optional "cards" block of the configuration, as renderer arguments. */
function cardArguments(cards = {}) {
  return Object.entries(cards).flatMap(([name, value]) => {
    if (!CARD_SETTINGS.includes(name)) throw Error(`Unknown card setting: ${name}`)
    return [`--${name}`, String(value)]
  })
}

/** Checks what is about to be published, as a last guard against a partial build. */
export async function validate(folder, now) {
  const data = JSON.parse(await readFile(join(folder, "activity.json"), "utf8"))
  const { labels, days, generatedAt } = parseActivity(data)
  const dates = dateWindow(now)
  if (generatedAt !== new Date(now).toISOString()) throw Error("activity.json is not from this run")
  if (days.length !== dates.length || days.some(({ date }, i) => date !== dates[i])) {
    throw Error("activity.json does not cover the 365 days ending today")
  }

  const expected = cardTypes(labels.length).map((type) => `${type}.svg`)
  const found = await readdir(join(folder, "widgets"))
  if (found.sort().join() !== [...expected].sort().join()) {
    throw Error(`Expected the cards ${expected.join(", ")}; found ${found.join(", ")}`)
  }
  for (const name of expected) {
    const svg = (await readFile(join(folder, "widgets", name), "utf8")).trim()
    const whole = svg.startsWith("<svg") && svg.endsWith("</svg>")
    if (!whole || !svg.includes("<title") || !svg.includes("<desc")) {
      throw Error(`${name} is not a complete SVG card`)
    }
    if (/="[^"]*(NaN|undefined|Infinity)/.test(svg)) throw Error(`${name} has a broken value`)
    if (Buffer.byteLength(svg) > MAX_BYTES) throw Error(`${name} is unexpectedly large`)
  }
  return ["activity.json", ...expected.map((name) => `widgets/${name}`)]
}

/** Collects, renders and validates in a temporary folder, then moves it into place. */
export async function buildPages({
  configPath = fromProject("../forgemap.config.json"),
  outDir = fromProject("../_site"),
  now = Date.now(),
  ...collectOptions
} = {}) {
  const config = JSON.parse(await readFile(configPath, "utf8"))
  const settings = cardArguments(config.cards)
  const temporary = `${outDir}.${process.pid}.tmp`
  const input = join(temporary, "activity.json")
  await rm(temporary, { recursive: true, force: true })
  try {
    await mkdir(temporary, { recursive: true })
    await collect({ ...collectOptions, configPath, outputPath: input, now })
    const { labels } = parseActivity(JSON.parse(await readFile(input, "utf8")))
    for (const type of cardTypes(labels.length)) {
      const output = join(temporary, "widgets", `${type}.svg`)
      await render([...settings, "--type", type, "--input", input, "--output", output])
    }
    const files = await validate(temporary, now)
    await rm(outDir, { recursive: true, force: true })
    await rename(temporary, outDir)
    return files
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    for (const file of await buildPages()) console.log("Built", file)
  } catch (error) {
    console.error(`Nothing was built, so nothing will be published. ${error.message}`)
    process.exitCode = 1
  }
}
