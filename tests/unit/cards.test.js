import assert from "node:assert/strict"
import test from "node:test"
import { PALETTE } from "../../public/forge-map-core.js"
import { renderWidget } from "../../renderers/calendar.js"
import { CARD_TYPES, OptionError, PAIR_TYPES } from "../../renderers/options.js"
import { THEMES } from "../../renderers/themes.js"
import { CASES, dataset, sample, sampleThree } from "../../scripts/datasets.js"
import { assertWellFormed, textContent } from "../helpers/svg.js"

const available = (data) =>
  CARD_TYPES.filter((type) => data.labels.length > 1 || !PAIR_TYPES.includes(type))
const description = (svg) => svg.match(/<desc [^>]+>(.*?)<\/desc>/)[1]

for (const theme of Object.keys(THEMES)) {
  test(`every card is a well-formed, self-contained document: ${theme}`, () => {
    for (const type of CARD_TYPES) {
      const svg = renderWidget(sample, { type, theme })
      assertWellFormed(svg)
      assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="400" height="\d+"/)
      assert.match(svg, /role="img" aria-labelledby="[^"]+-title" aria-describedby="[^"]+-desc"/)
      assert.doesNotMatch(svg, /<script|<foreignObject|<image|<style| on\w+=|href=|url\(/)
      assert.ok(svg.includes(`fill="${THEMES[theme].background}"`))
      assert.ok(Buffer.byteLength(svg) < 12_000)
    }
  })
}

for (const [name, data] of Object.entries(CASES)) {
  test(`no invented or broken figures: ${name}`, () => {
    for (const type of available(data)) {
      const svg = renderWidget(data, { type })
      assertWellFormed(svg)
      assert.doesNotMatch(svg, /NaN|Infinity|undefined|>null<|="null"|-\d+ day/, type)
    }
  })
}

// The ten days worked out by hand in statistics.test.js.
const known = dataset(
  ["GitHub", "Codeberg"],
  (i) =>
    [
      [0, 0],
      [3, 0],
      [0, 2],
      [1, 1],
      [0, 0],
      [5, 0],
      [0, 5],
      [2, 3],
      [4, 0],
      [0, 0],
    ][i],
  { length: 10, end: "2027-01-05" },
)

for (const [type, expected] of [
  [
    "stats",
    ["26contributions", "70% of 10 days", "3 Jan 2027", "Latest of 3 tied days", "2.6", "3.7"],
  ],
  ["streak", ["0days", "4days", "1 Jan 2027", "Most recent active date: 4 Jan 2027"]],
  [
    "comparison",
    [
      "5 active days · 57.7% of contributions",
      "4 active days · 42.3% of contributions",
      "Combined: 26 contributions · 7 active days",
    ],
  ],
  ["distribution", ["26 contributions", "57.7%", "42.3%"]],
  ["weekdays", ["Busiest weekday: Monday", "7"]],
  ["monthly", ["Dec 2026 (part)", "Jan 2027 (part)", "7", "19"]],
  [
    "overlap",
    [
      "7 active days on at least one account",
      "3 days",
      "2 days",
      "5 days · 71.4%",
      "4 days · 57.1%",
      "+2 days",
      "+3 days",
    ],
  ],
]) {
  test(`shows the expected figures: ${type}`, () => {
    const lines = textContent(renderWidget(known, { type }))
    for (const value of expected) assert.ok(lines.includes(value), `${value} in ${lines}`)
  })
}

test("descriptions carry the figures in words", () => {
  const describe = (type) => description(renderWidget(known, { type }))
  assert.equal(
    describe("stats"),
    "GitHub and Codeberg, 27 December 2026 to 5 January 2027. 26 contributions; active on 7 of " +
      "10 days (70%); average 2.6 per day and 3.7 per active day; busiest day 3 Jan 2027 with 5, " +
      "the latest of 3 tied days.",
  )
  assert.match(describe("weekdays"), /Monday 7 \(GitHub 7, Codeberg 0\)/)
  assert.match(describe("monthly"), /Dec 2026, 5 days of 31: 7 .*Total 26\./)
  assert.match(describe("overlap"), /3 active on GitHub only, 2 on both, 2 on Codeberg only/)
  assert.match(describe("overlap"), /Including Codeberg adds 2 active days to GitHub/)
})

test("one account can be shown on its own", () => {
  const svg = renderWidget(known, { type: "stats", account: "Codeberg" })
  assert.ok(textContent(svg).includes("11contributions"))
  assert.ok(!textContent(svg).includes("GitHub"))
  assert.deepEqual(svg, renderWidget(known, { type: "stats", account: 1 }))
})

test("comparison and distribution keep configured order unless told otherwise", () => {
  const names = (options) =>
    textContent(renderWidget(sampleThree, options)).filter((l) => sampleThree.labels.includes(l))
  for (const type of ["comparison", "distribution"]) {
    assert.deepEqual(names({ type }), ["GitHub", "Codeberg", "Work"])
    assert.deepEqual(names({ type, accounts: ["Work", 0] }), ["Work", "GitHub"])
  }
})

test("overlap takes a chosen pair", () => {
  const svg = renderWidget(sampleThree, { type: "overlap", pair: ["Work", "GitHub"] })
  assert.ok(textContent(svg).includes("Only Work"))
  assert.ok(!textContent(svg).some((l) => l.includes("Codeberg")))
})

/** The segments of the distribution bar, which is the only thing 22 high. */
const segments = (svg) =>
  [...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="22" fill="(#\w+)"\/>/g)]
    .slice(1) // The neutral track.
    .map(([, x, width, fill]) => ({ x: Number(x), width: Number(width), fill }))

test("distribution segments are exact shares, however small", () => {
  const data = dataset(["A", "B", "C"], (i) => [i ? 0 : 997, i ? 0 : 2, i ? 0 : 1])
  const drawn = segments(renderWidget(data, { type: "distribution" }))
  assert.deepEqual(
    drawn.map((s) => s.width),
    [358.92, 0.72, 0.36],
  )
  assert.equal(drawn[0].x, 20)
  assert.equal(drawn[2].x + drawn[2].width, 380)
})

test("no activity draws no segments and says so", () => {
  const svg = renderWidget(CASES["Zero activity"], { type: "distribution" })
  assert.deepEqual(segments(svg), [])
  assert.ok(textContent(svg).includes("No contributions in these dates."))
})

test("large figures are drawn smaller, never cut", () => {
  const data = CASES["Large numbers"]
  const total = (111_111_110 * 365).toLocaleString("en-GB")
  for (const type of ["stats", "comparison", "distribution"]) {
    const lines = textContent(renderWidget(data, { type }))
    assert.ok(
      lines.some((l) => l.includes(total)),
      type,
    )
    assert.ok(!lines.some((l) => /\d…/.test(l)))
  }
})

test("older datasets still work", () => {
  const legacy = {
    days: known.days.map(({ date, counts: [github, codeberg] }) => ({ date, github, codeberg })),
  }
  for (const type of CARD_TYPES) {
    assert.equal(renderWidget(legacy, { type }), renderWidget(known, { type }))
  }
})

test("output depends only on the data and options", (t) => {
  const draw = () => CARD_TYPES.map((type) => renderWidget(sample, { type }))
  const first = draw()
  t.mock.timers.enable({ apis: ["Date"], now: 0 })
  assert.deepEqual(draw(), first)
  const later = { ...sample, generatedAt: "2027-03-01T00:00:00Z" }
  assert.deepEqual(
    CARD_TYPES.map((type) => renderWidget(later, { type })),
    first,
  )
})

test("escapes labels and titles in every card", () => {
  const hostile = `"/><script>alert(1)</script>&'`
  const data = { ...sample, labels: [hostile, "</desc><foreignObject>\u0000\u202E"] }
  for (const type of CARD_TYPES) {
    const svg = renderWidget(data, { type, title: "</title><script>&" })
    assertWellFormed(svg)
    assert.doesNotMatch(svg, /<script|<foreignObject/)
    assert.ok(!svg.includes(String.fromCodePoint(0)) && !svg.includes(String.fromCodePoint(0x202e)))
  }
})

test("cards follow the colour precedence rules", () => {
  const data = {
    ...sample,
    colours: [PALETTE[0], PALETTE[1]],
    colourSources: ["configured", "default"],
  }
  for (const type of CARD_TYPES) {
    const svg = renderWidget(data, { type, theme: "radical" })
    assert.ok(svg.includes(`fill="${PALETTE[0]}"`), type)
    assert.ok(svg.includes(`fill="${THEMES.radical.palette[1]}"`), type)
    const overridden = renderWidget(data, { type, accountColours: { 0: "#123456" } })
    assert.ok(overridden.includes('fill="#123456"') && !overridden.includes(PALETTE[0]), type)
  }
})

test("shared frame options apply", () => {
  for (const type of CARD_TYPES) {
    const svg = renderWidget(sample, {
      type,
      showTitle: false,
      showBorder: false,
      radius: 0,
      background: "#010203",
      title: "Mine",
    })
    assert.match(svg, /rx="0" fill="#010203"\/>/)
    assert.ok(!textContent(svg).includes("Mine"))
    assert.match(svg, /<title [^>]+>Mine</)
  }
})

const one = CASES["Single account"]
for (const [name, options, data = sampleThree] of [
  ["overlap with one account", { type: "overlap" }, one],
  ["overlap with identical accounts", { type: "overlap", pair: [0, "GitHub"] }],
  ["overlap with one of a pair", { type: "overlap", pair: [0] }],
  ["a pair for stats", { type: "stats", pair: [0, 1] }],
  ["an account for comparison", { type: "comparison", account: 0 }],
  ["an account for overlap", { type: "overlap", account: 0 }],
  ["accounts for stats", { type: "stats", accounts: [0] }],
  ["accounts for a calendar", { accounts: [0] }],
  ["an empty account list", { type: "comparison", accounts: [] }],
  ["a repeated account", { type: "distribution", accounts: [1, "Codeberg"] }],
  ["accounts as text", { type: "distribution", accounts: "0,1" }],
  ["a hole in accounts", { type: "distribution", accounts: new Array(2) }],
  ["an unknown account", { type: "streak", account: "GitLab" }],
  ["a null account", { type: "streak", account: null }],
  ["showLegend for a card", { type: "distribution", showLegend: false }],
  ["showTotals for a card", { type: "comparison", showTotals: true }],
]) {
  test(`rejects ${name}`, () => assert.throws(() => renderWidget(data, options), OptionError))
}

test("shares stay honest at the largest safe total", () => {
  const data = dataset(["A", "B"], () => [Number.MAX_SAFE_INTEGER - 1, 1], { length: 1 })
  const lines = textContent(renderWidget(data, { type: "distribution" }))
  for (const value of ["&gt;99.9%", "&lt;0.1%", "9,007,199,254,740,991 contributions"]) {
    assert.ok(lines.includes(value), `${value} in ${lines}`)
  }
})
