import assert from "node:assert/strict"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { buildPages, cardTypes, validate } from "../../scripts/pages.js"

const NOW = Date.parse("2026-12-22T11:17:00Z")
const DAY = 86_400_000
const quiet = { warn() {} }

// Simulated provider responses: nothing here touches the network.
const github = (days = 372) =>
  Array.from({ length: days }, (_, i) => {
    const date = new Date(NOW - (days - 1 - i) * DAY).toISOString().slice(0, 10)
    return `<td data-date="${date}" id="d${i}"></td><tool-tip for="d${i}">${i % 4} contributions</tool-tip>`
  }).join("")
const codeberg = JSON.stringify([{ timestamp: NOW / 1000 - 3600, contributions: 3 }])

const reply =
  (responses = {}) =>
  async (url) => {
    const host = new URL(url).hostname
    const response = responses[host] ?? (host === "github.com" ? github() : codeberg)
    if (response instanceof Error) throw response
    if (typeof response === "number") return new Response("", { status: response })
    return new Response(response)
  }

const accounts = [
  { type: "github", username: "example", label: "GitHub" },
  { type: "codeberg", username: "example", label: "Codeberg" },
]

async function setUp(t, config = { accounts }) {
  const folder = await mkdtemp(join(tmpdir(), "forgemap-pages-"))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const configPath = join(folder, "config.json")
  await writeFile(configPath, JSON.stringify(config))
  const outDir = join(folder, "_site")
  return { folder, configPath, outDir, now: NOW, log: quiet, sleep: async () => {} }
}

test("builds activity.json and all seven cards from one collection", async (t) => {
  const options = await setUp(t)
  const files = await buildPages({ ...options, fetch: reply() })
  assert.equal(files.length, 8)
  assert.deepEqual((await readdir(options.outDir)).sort(), ["activity.json", "widgets"])
  assert.equal((await readdir(join(options.outDir, "widgets"))).length, 7)
  const data = JSON.parse(await readFile(join(options.outDir, "activity.json"), "utf8"))
  assert.equal(data.generatedAt, "2026-12-22T11:17:00.000Z")
})

test("applies the card settings from the configuration", async (t) => {
  const options = await setUp(t, { accounts, cards: { border: "#e2ddd4", radius: 8 } })
  await buildPages({ ...options, fetch: reply() })
  const svg = await readFile(join(options.outDir, "widgets", "stats.svg"), "utf8")
  assert.match(svg, /#e2ddd4/)
})

test("leaves out the pair card when there is one account", async (t) => {
  const options = await setUp(t, { accounts: [accounts[0]] })
  const files = await buildPages({ ...options, fetch: reply() })
  assert.equal(files.length, 7)
  assert.ok(!files.includes("widgets/overlap.svg"))
})

const offline = Object.assign(TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } })
for (const [name, responses] of [
  ["GitHub is unreachable", { "github.com": offline }],
  ["Codeberg is unreachable", { "codeberg.org": offline }],
  ["GitHub returns nothing", { "github.com": "" }],
  ["GitHub is rate limiting", { "github.com": 429 }],
  ["Codeberg returns an error", { "codeberg.org": 500 }],
  ["GitHub's page has changed", { "github.com": "<html><body>Sign in</body></html>" }],
  ["GitHub's calendar is incomplete", { "github.com": github(200) }],
  ["GitHub's counts are unreadable", { "github.com": github().replaceAll("contributions", "x") }],
  ["Codeberg returns broken JSON", { "codeberg.org": '[{"timestamp":' }],
  ["Codeberg returns the wrong shape", { "codeberg.org": '{"message":"no"}' }],
  ["a Codeberg entry is incomplete", { "codeberg.org": '[{"timestamp":1}]' }],
]) {
  test(`publishes nothing when ${name}`, async (t) => {
    const options = await setUp(t)
    await buildPages({ ...options, fetch: reply() })
    const before = await readFile(join(options.outDir, "activity.json"), "utf8")
    await assert.rejects(buildPages({ ...options, now: NOW + 60_000, fetch: reply(responses) }))
    assert.equal(await readFile(join(options.outDir, "activity.json"), "utf8"), before)
    assert.deepEqual((await readdir(options.folder)).sort(), ["_site", "config.json"])
  })
}

test("publishes nothing when a card cannot be drawn", async (t) => {
  const options = await setUp(t, { accounts, cards: { border: "red" } })
  await assert.rejects(buildPages({ ...options, fetch: reply() }))
  assert.deepEqual(await readdir(options.folder), ["config.json"])
})

test("refuses an unknown card setting", async (t) => {
  const options = await setUp(t, { accounts, cards: { output: "elsewhere.svg" } })
  await assert.rejects(buildPages({ ...options, fetch: reply() }), /Unknown card setting/)
})

test("validation catches a missing, truncated or stale file", async (t) => {
  const options = await setUp(t)
  await buildPages({ ...options, fetch: reply() })
  await assert.rejects(validate(options.outDir, NOW + 1), /not from this run/)
  const card = join(options.outDir, "widgets", "stats.svg")
  const svg = await readFile(card, "utf8")
  await writeFile(card, svg.slice(0, 100))
  await assert.rejects(validate(options.outDir, NOW), /not a complete SVG/)
  await rm(card)
  await assert.rejects(validate(options.outDir, NOW), /Expected the cards/)
})

test("there are seven card types", () => {
  assert.equal(cardTypes(2).length, 7)
})
