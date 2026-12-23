import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { collect } from "../../collect.js"
import { dateWindow } from "../../merge.js"
import { parseRetryAfter } from "../../retry.js"

// Mocked responses and an injected timer: nothing is fetched and nothing waits.
const now = Date.parse("2026-12-22T08:00:00Z")
const calendar = dateWindow(now)
  .map((date) => `<td data-date="${date}" aria-label="1 contribution on a day">`)
  .join("")
const heatmap = JSON.stringify([{ timestamp: now / 1000, contributions: 3 }])

const ok = (body) => () => new Response(body)
const status = (code, headers) => () => new Response("", { status: code, headers })
const failing = (code) => () => {
  throw Object.assign(TypeError("fetch failed"), { cause: { code } })
}

/**
 * Each provider answers from its own list, in order, repeating the last answer.
 * Returns what was asked, how long the collector waited and what it logged.
 */
async function run(t, { github = [ok(calendar)], codeberg = [ok(heatmap)], random = 1 } = {}) {
  const folder = await mkdtemp(join(tmpdir(), "forgemap-retry-"))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const configPath = join(folder, "config.json")
  const outputPath = join(folder, "activity.json")
  await writeFile(configPath, JSON.stringify({ github: "one", codeberg: "two" }))
  await writeFile(outputPath, "previous")

  const calls = { github: 0, codeberg: 0 }
  const answers = { github, codeberg }
  const signals = []
  const waits = []
  const warnings = []
  let error
  await collect({
    configPath,
    outputPath,
    now,
    random: () => random,
    sleep: async (ms) => waits.push(ms),
    log: { warn: (message) => warnings.push(message) },
    fetch: async (url, { signal }) => {
      const name = url.includes("github") ? "github" : "codeberg"
      signals.push(signal)
      return answers[name][Math.min(calls[name]++, answers[name].length - 1)]()
    },
  }).catch((caught) => {
    error = caught
  })
  const output = await readFile(outputPath, "utf8")
  return { calls, waits, warnings, signals, error, output }
}

for (const [name, failure] of [
  ["408", status(408)],
  ["429", status(429)],
  ["500", status(500)],
  ["502", status(502)],
  ["503", status(503)],
  ["504", status(504)],
  ["a reset connection", failing("ECONNRESET")],
  ["a DNS failure", failing("EAI_AGAIN")],
  [
    "a timeout",
    () => {
      throw new DOMException("The operation timed out", "TimeoutError")
    },
  ],
  [
    "a body cut off part way",
    () =>
      new Response(
        new ReadableStream({ start: (stream) => stream.error(TypeError("terminated")) }),
      ),
  ],
]) {
  test(`retries ${name} and then succeeds`, async (t) => {
    const result = await run(t, { codeberg: [failure, ok(heatmap)] })
    assert.equal(result.error, undefined)
    assert.deepEqual(result.calls, { github: 1, codeberg: 2 })
    assert.equal(result.waits.length, 1)
    assert.match(result.warnings[0], /Codeberg: attempt 1 of 3 failed .*retrying in 2\.0 s/)
  })
}

for (const [name, failure] of [
  ["400", status(400)],
  ["401", status(401)],
  ["403", status(403)],
  ["404", status(404)],
  ["501", status(501)],
  ["a redirect", failing("unexpected redirect")],
  ["an expired certificate", failing("CERT_HAS_EXPIRED")],
  ["broken JSON", ok('[{"timestamp":')],
  ["the wrong shape", ok('{"message":"no"}')],
]) {
  test(`does not retry ${name}`, async (t) => {
    const result = await run(t, { codeberg: [failure, ok(heatmap)] })
    assert.ok(result.error)
    assert.equal(result.calls.codeberg, 1)
    assert.deepEqual(result.waits, [])
    assert.equal(result.output, "previous")
  })
}

test("does not retry a changed or incomplete GitHub calendar", async (t) => {
  for (const body of ["<html></html>", calendar.slice(0, calendar.length / 2)]) {
    const result = await run(t, { github: [ok(body)] })
    assert.ok(result.error)
    assert.equal(result.calls.github, 1)
    assert.equal(result.output, "previous")
  }
})

for (const provider of ["github", "codeberg"]) {
  test(`gives ${provider} three attempts, then keeps the previous file`, async (t) => {
    const result = await run(t, { [provider]: [status(503)] })
    assert.match(result.error.message, /returned 503/)
    assert.equal(result.calls[provider], 3)
    assert.deepEqual(result.waits, [2000, 4000])
    assert.match(result.warnings.at(-1), /attempt 3 of 3 failed .*no attempts left/)
    assert.equal(result.output, "previous")
  })
}

test("each attempt has its own time limit", async (t) => {
  const result = await run(t, { codeberg: [status(503), ok(heatmap)] })
  assert.equal(new Set(result.signals).size, result.signals.length)
})

test("jitter takes each delay down to as little as half", async (t) => {
  const result = await run(t, { codeberg: [status(503)], random: 0 })
  assert.deepEqual(result.waits, [1000, 2000])
})

test("waits as long as Retry-After asks", async (t) => {
  const busy = status(429, { "Retry-After": "30" })
  const result = await run(t, { codeberg: [busy, ok(heatmap)] })
  assert.deepEqual(result.waits, [30_000])
})

test("gives up rather than retry sooner than a long Retry-After allows", async (t) => {
  const result = await run(t, { codeberg: [status(503, { "Retry-After": "3600" })] })
  assert.equal(result.calls.codeberg, 1)
  assert.deepEqual(result.waits, [])
  assert.match(result.warnings[0], /asked to wait 3600 s/)
  assert.equal(result.output, "previous")
})

test("reads Retry-After as seconds or a date, and ignores anything else", () => {
  assert.equal(parseRetryAfter("5", now), 5000)
  assert.equal(parseRetryAfter("Tue, 22 Dec 2026 08:00:10 GMT", now), 10_000)
  assert.equal(parseRetryAfter("Tue, 22 Dec 2026 07:00:00 GMT", now), 0)
  assert.equal(parseRetryAfter("soon", now), undefined)
  assert.equal(parseRetryAfter(null, now), undefined)
})

test("accepts an empty Codeberg calendar that stays empty", async (t) => {
  const result = await run(t, { codeberg: [ok("[]")] })
  assert.equal(result.error, undefined)
  assert.equal(result.calls.codeberg, 3)
  assert.equal(result.calls.github, 1)
  assert.match(result.warnings.at(-1), /Codeberg: no public activity/)
  assert.equal(JSON.parse(result.output).days.at(-1).counts[1], 0)
})

test("prefers data that arrives after an empty answer", async (t) => {
  const result = await run(t, { codeberg: [ok("[]"), ok(heatmap)] })
  assert.equal(result.calls.codeberg, 2)
  assert.equal(JSON.parse(result.output).days.at(-1).counts[1], 3)
})

test("accepts an empty answer seen twice around a failure", async (t) => {
  const result = await run(t, { codeberg: [ok("[]"), status(503), ok("[]")] })
  assert.equal(result.error, undefined)
})

for (const [name, codeberg] of [
  ["failures follow an empty answer", [ok("[]"), status(503)]],
  ["the only empty answer is the last one", [status(503), status(503), ok("[]")]],
  ["a permanent error follows an empty answer", [ok("[]"), status(403)]],
]) {
  test(`keeps the previous file when ${name}`, async (t) => {
    const result = await run(t, { codeberg })
    assert.ok(result.error)
    assert.equal(result.output, "previous")
  })
}

test("does not ask an account again once it has answered", async (t) => {
  const result = await run(t, { codeberg: [status(503)] })
  assert.equal(result.calls.github, 1)
})
