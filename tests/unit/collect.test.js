import assert from "node:assert/strict"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { collect } from "../../collect.js"
import { combine, dateWindow } from "../../merge.js"
import { renderWidget } from "../../renderers/calendar.js"
import { THEMES } from "../../renderers/themes.js"

const now = Date.parse("2026-12-22T08:00:00Z")
const githubPage = dateWindow(now)
  .map((date) => `<td data-date="${date}" aria-label="1 contribution on a day">`)
  .join("")
const heatmap = JSON.stringify([
  { timestamp: now / 1000 - 900, contributions: 2 },
  { timestamp: now / 1000, contributions: 3 },
])
const working = async (url) => new Response(url.includes("github") ? githubPage : heatmap)
const quiet = { warn() {} }
const noWait = async () => {}

async function project(t, config = { github: "one", codeberg: "two" }) {
  const folder = await mkdtemp(join(tmpdir(), "forgemap-"))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const configPath = join(folder, "config.json")
  const outputPath = join(folder, "activity.json")
  await writeFile(configPath, JSON.stringify(config))
  await writeFile(outputPath, "previous")
  return { folder, configPath, outputPath, now, log: quiet, sleep: noWait }
}

test("writes combined data, requesting each account anonymously", async (t) => {
  const options = await project(t)
  const calls = []
  await collect({
    ...options,
    fetch: (url, init) => {
      calls.push([url, init])
      return working(url)
    },
  })
  const data = JSON.parse(await readFile(options.outputPath, "utf8"))
  assert.deepEqual(data.days.at(-1), { date: "2026-12-22", counts: [1, 5] })
  assert.deepEqual(data.labels, ["GitHub", "Codeberg"])
  assert.deepEqual(data.colours, ["#128345", "#285ed2"])
  assert.deepEqual(data.colourSources, ["default", "default"])
  assert.deepEqual(
    calls.map(([url]) => url),
    ["https://github.com/users/one/contributions", "https://codeberg.org/api/v1/users/two/heatmap"],
  )
  for (const [, init] of calls) {
    assert.equal(init.credentials, "omit")
    assert.equal(init.redirect, "error")
    assert.equal(init.headers.Authorization, undefined)
    assert.ok(init.signal instanceof AbortSignal)
  }
})

for (const [name, fetch, message] of [
  ["an HTTP error", async () => new Response("", { status: 429 }), /returned 429/],
  [
    "a network failure",
    async () => Promise.reject(new TypeError("fetch failed")),
    /Could not reach github\.com: fetch failed/,
  ],
  ["a changed GitHub page", async () => new Response("<html></html>"), /GitHub calendar/],
  [
    "a second account failing",
    async (url) => (url.includes("github") ? working(url) : new Response("{}")),
    /Codeberg/,
  ],
  [
    "a timeout",
    (_, { signal }) =>
      new Promise((_, reject) => {
        // Keeps the process alive: AbortSignal.timeout on its own does not.
        const timer = setTimeout(() => reject(Error("not aborted")), 5000)
        signal.addEventListener("abort", () => {
          clearTimeout(timer)
          reject(signal.reason)
        })
      }),
    /timeout/i,
  ],
]) {
  test(`keeps the previous file after ${name}`, async (t) => {
    const options = await project(t)
    await assert.rejects(collect({ ...options, fetch, timeout: 20 }), message)
    assert.equal(await readFile(options.outputPath, "utf8"), "previous")
    assert.deepEqual((await readdir(options.folder)).sort(), ["activity.json", "config.json"])
  })
}

test("makes no requests when the configuration is invalid", async (t) => {
  const options = await project(t, { gitlab: "one" })
  const fetch = () => assert.fail("should not fetch")
  await assert.rejects(collect({ ...options, fetch }), /Unknown provider/)
})

test("warns when an account shows no activity", async (t) => {
  const options = await project(t, { codeberg: "two" })
  const warnings = []
  await collect({
    ...options,
    fetch: async () => new Response("[]"),
    log: { warn: (message) => warnings.push(message) },
  })
  assert.match(warnings.at(-1), /Codeberg: no public activity/)
})

/** Collects once successfully, then checks a failing run leaves those bytes alone. */
async function keepsValidData(t, fetch, message) {
  const options = await project(t)
  await collect({ ...options, fetch: working })
  const valid = await readFile(options.outputPath, "utf8")
  assert.equal(JSON.parse(valid).days.length, 365)
  await assert.rejects(collect({ ...options, fetch }), message)
  assert.equal(await readFile(options.outputPath, "utf8"), valid)
  assert.deepEqual((await readdir(options.folder)).sort(), ["activity.json", "config.json"])
}

const codebergReturns = (body) => async (url) =>
  url.includes("github") ? working(url) : new Response(body)

test("a repeated Codeberg block fails and keeps the last valid data", async (t) => {
  const block = { timestamp: now / 1000, contributions: 3 }
  await keepsValidData(t, codebergReturns(JSON.stringify([block, block])), /repeated time/)
})

test("a repeated GitHub day fails and keeps the last valid data", async (t) => {
  const again = `<td data-date="2026-12-22" aria-label="50 contributions on a day">`
  const fetch = async (url) =>
    url.includes("github") ? new Response(githubPage + again) : working(url)
  await keepsValidData(t, fetch, /Duplicate date 2026-12-22/)
})

test("a truncated response keeps the last valid data", async (t) => {
  await keepsValidData(t, codebergReturns(heatmap.slice(0, 20)), SyntaxError)
})

test("a colour given as a list fails before any request and keeps the last data", async (t) => {
  const options = await project(t)
  await collect({ ...options, fetch: working })
  const valid = await readFile(options.outputPath, "utf8")
  const account = { type: "github", username: "one", colour: ["#128345"] }
  await writeFile(options.configPath, JSON.stringify({ accounts: [account] }))
  const fetch = () => assert.fail("should not fetch")
  await assert.rejects(collect({ ...options, fetch }), /Invalid colour/)
  assert.equal(await readFile(options.outputPath, "utf8"), valid)
})

for (const [name, spoil] of [
  ["a colour that is not text", (report) => ({ ...report, colours: [["#128345"], "#285ed2"] })],
  ["a missing day", (report) => ({ ...report, days: report.days.toSpliced(5, 1) })],
  ["too few counts", (report) => ({ ...report, labels: [...report.labels, "Extra"] })],
  [
    "a count lost in JSON",
    (report) => {
      report.days[0].counts[0] = Number.NaN
      return report
    },
  ],
]) {
  test(`does not write a report with ${name}`, async (t) => {
    const options = await project(t)
    await collect({ ...options, fetch: working })
    const valid = await readFile(options.outputPath, "utf8")
    const build = (...args) => spoil(combine(...args))
    await assert.rejects(collect({ ...options, fetch: working, build }), /Invalid activity data/)
    assert.equal(await readFile(options.outputPath, "utf8"), valid)
    assert.deepEqual((await readdir(options.folder)).sort(), ["activity.json", "config.json"])
  })
}

test("carries configured colours and their provenance through to a widget", async (t) => {
  const colour = "#128345" // The default for this position, chosen on purpose.
  const options = await project(t, {
    accounts: [
      { type: "github", username: "one", label: "A", colour },
      { type: "codeberg", username: "two", label: "B" },
    ],
  })
  await collect({ ...options, fetch: working })
  const data = JSON.parse(await readFile(options.outputPath, "utf8"))
  assert.deepEqual(data.colourSources, ["configured", "default"])
  const svg = renderWidget(data, { type: "diagonal", theme: "radical" })
  assert.ok(svg.includes(colour))
  assert.ok(svg.includes(THEMES.radical.palette[1]))
  // The same colour is radical's heading, so look only at the day gradients.
  assert.ok(!svg.includes(`stop-color="${THEMES.radical.palette[0]}"`))
})

test("a total too large to add up exactly keeps the last valid data", async (t) => {
  const blocks = [{ timestamp: now / 1000, contributions: Number.MAX_SAFE_INTEGER }]
  // GitHub's page adds one a day, which takes the total past the safe range.
  await keepsValidData(t, codebergReturns(JSON.stringify(blocks)), /Invalid activity data/)
})
