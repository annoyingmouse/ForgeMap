import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import codeberg, { parse as parseCodeberg } from "../../providers/codeberg.js"
import github, { parse as parseGitHub } from "../../providers/github.js"

const fixture = (name) => readFile(new URL(`../fixtures/${name}`, import.meta.url), "utf8")
const respond = (body) => async () => new Response(body)

test("GitHub: reads counts across markup variations", async () => {
  assert.deepEqual(parseGitHub(await fixture("github-calendar.html")), [
    { date: "2026-12-17", count: 0 },
    { date: "2026-12-18", count: 1 },
    { date: "2026-12-19", count: 1020 },
    { date: "2026-12-20", count: 7 },
  ])
})

test("GitHub: accepts an SVG calendar labelled with aria-label", () => {
  const html = '<rect data-date="2026-12-01" aria-label="3 contributions on December 1st"/>'
  assert.deepEqual(parseGitHub(html), [{ date: "2026-12-01", count: 3 }])
})

test("GitHub: never guesses a count from the colour level", () => {
  assert.throws(() => parseGitHub('<td data-date="2026-12-01" id="a" data-level="3">'), /count/)
})

test("GitHub: rejects a sign-in or error page", () => {
  assert.throws(() => parseGitHub("<html>Sign in</html>"), /No public GitHub calendar/)
})

test("GitHub: rejects a calendar with a day missing", async () => {
  const request = respond(await fixture("github-calendar.html"))
  await assert.rejects(
    github.fetchDays("name", { request, dates: ["2026-12-20", "2026-12-21"] }),
    /Incomplete GitHub calendar: 2026-12-21/,
  )
})

// Regression: Codeberg sends a block per quarter of an hour. ForgeMap 0.2.1 took the
// second block of a day for a duplicate date, and collection failed.
test("Codeberg: adds up the 15-minute blocks of each UTC day", async () => {
  const blocks = JSON.parse(await fixture("codeberg-heatmap.json"))
  assert.equal(
    blocks.every((block) => block.timestamp % 900 === 0),
    true,
  )
  assert.deepEqual(parseCodeberg(blocks), [
    { date: "2026-12-18", count: 10 },
    { date: "2026-12-19", count: 6 },
  ])
})

for (const [name, before, after] of [
  ["an ordinary midnight", "2026-12-18", "2026-12-19"],
  ["the new year", "2026-12-31", "2027-01-01"],
  ["a leap day", "2028-02-28", "2028-02-29"],
]) {
  test(`Codeberg: splits blocks either side of ${name} UTC`, () => {
    const midnight = Date.parse(`${after}T00:00:00Z`) / 1000
    const blocks = [
      { timestamp: midnight - 900, contributions: 2 },
      { timestamp: midnight - 1, contributions: 3 },
      { timestamp: midnight, contributions: 7 },
    ]
    assert.deepEqual(parseCodeberg(blocks), [
      { date: before, count: 5 },
      { date: after, count: 7 },
    ])
  })
}

test("Codeberg: rejects a repeated time even if the counts differ", () => {
  const timestamp = 1797588000
  const blocks = [1, 2].map((contributions) => ({ timestamp, contributions }))
  assert.throws(() => parseCodeberg(blocks), /repeated time/)
})

test("GitHub: rejects two tooltips for one day", () => {
  const tip = (n) => `<tool-tip for="a">${n} contributions</tool-tip>`
  const cell = '<td data-date="2026-12-01" id="a">'
  assert.throws(() => parseGitHub(cell + tip(1) + tip(9)), /Repeated GitHub tooltip/)
})

test("Codeberg: an empty list is a calendar with no activity", () => {
  assert.deepEqual(parseCodeberg([]), [])
})

for (const [name, body] of [
  ["an error object", { message: "not found" }],
  ["a null entry", [null]],
  ["milliseconds", [{ timestamp: 1797552000000, contributions: 1 }]],
  ["a text time", [{ timestamp: "1797552000", contributions: 1 }]],
  ["a negative count", [{ timestamp: 1797552000, contributions: -1 }]],
  ["a fractional count", [{ timestamp: 1797552000, contributions: 1.5 }]],
  ["a repeated bucket", Array(2).fill({ timestamp: 1797552000, contributions: 1 })],
]) {
  test(`Codeberg: rejects ${name}`, () => assert.throws(() => parseCodeberg(body)))
}

test("Codeberg: a body that is not JSON fails rather than counting as zero", async () => {
  await assert.rejects(codeberg.fetchDays("name", { request: respond("<html>Busy</html>") }))
})
