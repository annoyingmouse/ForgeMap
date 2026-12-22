import assert from "node:assert/strict"
import test from "node:test"
import {
  dayShades,
  layoutCalendar,
  NEUTRAL,
  PALETTE,
  parseActivity,
  sampleActivity,
  shade,
  summarise,
} from "../../public/forge-map-core.js"
import { GEOMETRY, renderWidget } from "../../renderers/calendar.js"
import { CALENDAR_TYPES, OptionError } from "../../renderers/options.js"
import { fit, textWidth } from "../../renderers/svg.js"
import { THEMES } from "../../renderers/themes.js"
import { assertWellFormed, days, textContent } from "../helpers/svg.js"

const NOW = Date.parse("2026-12-22T12:00:00Z")
const two = sampleActivity(false, NOW)
const three = sampleActivity(true, NOW)

/** `length` consecutive days ending on `end`, all with the same counts. */
function flat(counts, { end = "2026-12-22", length = 365, ...extra } = {}) {
  return {
    labels: counts.map((_, i) => `Account ${i + 1}`),
    days: Array.from({ length }, (_, i) => ({
      date: new Date(Date.parse(end) - (length - 1 - i) * 86_400_000).toISOString().slice(0, 10),
      counts,
    })),
    ...extra,
  }
}
const fills = (svg, count) => days(svg, count).map((s) => s.fill)

for (const theme of Object.keys(THEMES)) {
  for (const type of CALENDAR_TYPES) {
    test(`a well-formed, self-contained document: ${type}, ${theme}`, () => {
      const options = { type, theme, ...(type === "individual" && { account: 1 }) }
      const svg = renderWidget(two, options)
      assertWellFormed(svg)
      const [, width, height] = svg.match(
        /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="(\d+)" height="(\d+)"/,
      )
      assert.ok(svg.includes(`viewBox="0 0 ${width} ${height}"`))
      assert.match(svg, /<title id="[^"]+">Contribution activity<\/title><desc id=/)
      assert.doesNotMatch(svg, /<script|<foreignObject|<image|<style| on\w+=|href=|@import/)
      assert.deepEqual([...svg.matchAll(/url\((?!#fm-)/g)], [])
      assert.ok(Buffer.byteLength(svg) < 40_000)
    })
  }
}

test("the same input gives the same output, whatever the time", (t) => {
  const first = renderWidget(two, { type: "diagonal" })
  t.mock.timers.enable({ apis: ["Date"], now: 0 })
  assert.equal(renderWidget(structuredClone(two), { type: "diagonal" }), first)
})

test("a new collection time alone does not change the widget", () => {
  const at = (generatedAt) => renderWidget({ ...two, generatedAt })
  assert.equal(at("2026-12-22T04:17:00Z"), at("2026-12-23T04:17:00Z"))
})

test("each day sits in the week and weekday the core gives it", () => {
  const drawn = days(renderWidget(two))
  const { cells } = layoutCalendar(parseActivity(two).days)
  const origin = { x: Math.min(...drawn.map((s) => s.x)), y: Math.min(...drawn.map((s) => s.y)) }
  assert.equal(drawn.length, 365)
  assert.deepEqual(
    drawn.map((s) => [(s.x - origin.x) / GEOMETRY.pitch, (s.y - origin.y) / GEOMETRY.pitch]),
    cells.map((c) => [c.week, c.weekday]),
  )
})

test("places a window that includes a leap day", () => {
  const data = flat([0], { end: "2028-03-01", length: 365 })
  data.days.find((d) => d.date === "2028-02-29").counts = [20]
  const drawn = days(renderWidget(data))
  const busy = drawn.filter((s) => s.fill === PALETTE[0])
  assert.equal(busy.length, 1)
  // 29 February 2028 is a Tuesday: the second row.
  assert.equal(busy[0].y, Math.min(...drawn.map((s) => s.y)) + GEOMETRY.pitch)
  assert.match(renderWidget(data), />3 Mar 2027 – 1 Mar 2028</)
})

test("keeps one width for ordinary windows and widens for a 54th week", () => {
  const widthOf = (data) => Number(renderWidget(data).match(/width="(\d+)"/)[1])
  assert.equal(widthOf(two), widthOf(flat([1], { length: 30 })))
  // 371 days starting on a Sunday touch 54 weeks.
  assert.equal(
    widthOf(flat([1], { end: "2026-12-26", length: 371 })),
    widthOf(two) + GEOMETRY.pitch,
  )
  assert.throws(() => renderWidget(flat([1], { length: 372 })), /at most 371 days/)
})

for (const [type, extra] of [
  ["combined", {}],
  ["individual", { account: 2 }],
  ["diagonal", { pair: [2, 0] }],
]) {
  test(`fills and totals match the shared core: ${type}`, () => {
    const svg = renderWidget(three, { type, ...extra })
    const { days: rows, colours } = parseActivity(three)
    const selected = type === "combined" ? [0, 1, 2] : (extra.pair ?? [extra.account])
    assert.deepEqual(
      fills(svg),
      rows.map(({ counts }) => {
        const { upper, lower } = dayShades(counts, colours, selected, type === "diagonal")
        return lower ? [upper.fill, lower.fill] : upper.fill
      }),
    )
    const { total, activeDays, accountTotals } = summarise(rows, selected)
    const lines = textContent(svg)
    const number = (n) => n.toLocaleString("en-GB")
    assert.ok(lines.includes(`${number(total)} contributions · ${activeDays} active days`))
    for (const i of selected) {
      assert.ok(
        lines.some((l) => l.startsWith(three.labels[i]) && l.endsWith(number(accountTotals[i]))),
      )
    }
    for (const i of [0, 1, 2].filter((i) => !selected.includes(i))) {
      assert.ok(!lines.some((l) => l.startsWith(`${three.labels[i]}`)))
    }
  })
}

test("a split square runs from bottom left to top right, upper colour first", () => {
  const svg = renderWidget(flat([20, 4]), { type: "diagonal" })
  assert.match(svg, /x1="0" y1="0" x2="1" y2="1"><stop offset="0.48"/)
  assert.deepEqual(fills(svg)[0], [PALETTE[0], shade(PALETTE[1], 2)])
  assert.match(svg, />Account 1 \(upper left\): 7,300</)
  assert.match(svg, />Account 2 \(lower right\): 1,460</)
})

test("an inactive half is neutral, and an inactive day is one plain square", () => {
  assert.deepEqual(fills(renderWidget(flat([20, 0]), { type: "diagonal" }))[0], [
    PALETTE[0],
    NEUTRAL,
  ])
  assert.deepEqual(fills(renderWidget(flat([0, 20]), { type: "diagonal" }))[0], [
    NEUTRAL,
    PALETTE[1],
  ])
  const empty = renderWidget(flat([0, 0]), { type: "diagonal", showLegend: false })
  assert.doesNotMatch(empty, /linearGradient/)
  assert.ok(fills(empty).every((fill) => fill === NEUTRAL))
})

test("accounts can be chosen by number or label", () => {
  const byNumber = renderWidget(three, { type: "individual", account: 2 })
  for (const account of ["2", "Work", "work"]) {
    assert.deepEqual(fills(renderWidget(three, { type: "individual", account })), fills(byNumber))
  }
  assert.deepEqual(
    fills(renderWidget(three, { type: "diagonal", pair: ["Work", "GitHub"] })),
    fills(renderWidget(three, { type: "diagonal", pair: [2, 0] })),
  )
})

test("refuses an identifier that could mean two accounts", () => {
  const data = flat([1, 1], { labels: ["1", "1st"] })
  assert.throws(() => renderWidget(data, { type: "individual", account: "1" }), /more than one/)
  const repeated = flat([1, 1], { labels: ["Me", "me"] })
  assert.throws(
    () => renderWidget(repeated, { type: "individual", account: "me" }),
    /more than one/,
  )
})

for (const [name, options, data = three] of [
  ["an unknown type", { type: "heatmap" }],
  ["an unknown theme", { theme: "solarised" }],
  ["an inherited theme name", { theme: "toString" }],
  ["an unknown option", { width: 400 }],
  ["no account for individual", { type: "individual" }],
  ["an account out of range", { type: "individual", account: 3 }],
  ["a negative account", { type: "individual", account: -1 }],
  ["an unknown label", { type: "individual", account: "GitLab" }],
  ["an account for combined", { account: 0 }],
  ["a pair for combined", { pair: [0, 1] }],
  ["identical accounts", { type: "diagonal", pair: [1, "Codeberg"] }],
  ["one account in a pair", { type: "diagonal", pair: [1] }],
  ["diagonal with one account", { type: "diagonal" }, flat([1])],
  ["an empty title", { title: " " }],
  ["a long title", { title: "x".repeat(101) }],
  ["a numeric title", { title: 5 }],
  ["a short colour", { background: "#fff" }],
  ["a named colour", { border: "red" }],
  ["a colour in a list", { background: ["#000000"] }],
  ["markup as a colour", { border: '#000000"/><script>' }],
  ["a bad account colour", { accountColours: { 0: "url(x)" } }],
  ["a colour for no account", { accountColours: { 7: "#000000" } }],
  ["a negative radius", { radius: -1 }],
  ["a huge radius", { radius: 25 }],
  ["a radius as text", { radius: "6" }],
  ["a radius that is not a number", { radius: Number.NaN }],
  ["a flag as text", { showTitle: "false" }],
]) {
  test(`rejects ${name}`, () => assert.throws(() => renderWidget(data, options), OptionError))
}

for (const [name, data] of [
  ["nothing", undefined],
  ["no days", { days: [] }],
  ["a gap in the dates", { ...two, days: two.days.toSpliced(3, 1) }],
  ["a negative count", flat([-1])],
  ["a colour that is not text", flat([1], { colours: [["#000000"]] })],
]) {
  test(`rejects activity data with ${name}`, () => {
    assert.throws(() => renderWidget(data), /Invalid activity data/)
  })
}

test("escapes labels and titles wherever they appear", () => {
  const hostile = `"/><script>alert(1)</script>&amp;'`
  const svg = renderWidget(flat([1, 1], { labels: [hostile, "</desc><foreignObject>"] }), {
    title: "</title><script>&",
    type: "diagonal",
  })
  assertWellFormed(svg)
  assert.doesNotMatch(svg, /<script|<foreignObject/)
  assert.match(svg, /&lt;\/title&gt;&lt;script&gt;&amp;/)
})

test("removes characters XML cannot hold and ones that reorder text", () => {
  const label = "a\u0000b\u0008c\u202Ed\uD800e\uFFFEf\n\tg"
  const svg = renderWidget(flat([1], { labels: [label] }))
  assertWellFormed(svg)
  assert.match(svg, />abcdef g: 365</)
})

test("cuts long text without splitting a character", () => {
  const family = "👨‍👩‍👧‍👦"
  const short = fit(family.repeat(40), 100, 12)
  assert.match(short, /…$/)
  assert.ok(textWidth(short, 12) <= 100)
  assert.equal(short.replaceAll(family, ""), "…")
  assert.equal(fit("Short", 100, 12), "Short")
})

test("parts can be hidden", () => {
  const svg = renderWidget(two, { showTitle: false, showLegend: false, showTotals: false })
  const lines = textContent(svg)
  assert.ok(!lines.includes("Contribution activity"))
  assert.ok(!lines.some((l) => /GitHub|Multiple|11\+/.test(l)))
  assert.match(svg, /<title [^>]+>Contribution activity</) // Still named for assistive technology.
  assert.doesNotMatch(renderWidget(two, { showBorder: false }), /stroke=/)
  assert.ok(textContent(renderWidget(two, { showLegend: false })).includes("GitHub: 1,881"))
  assert.ok(textContent(renderWidget(two, { showTotals: false })).includes("GitHub"))
})

test("overrides the frame colours and radius", () => {
  const svg = renderWidget(two, { background: "#010203", border: "#040506", radius: 0 })
  assert.match(svg, /rx="0" fill="#010203" stroke="#040506"/)
})

test("theme colours replace default account colours", () => {
  const data = { ...two, colours: PALETTE.slice(0, 2) }
  const svg = renderWidget(data, { type: "individual", account: 0, theme: "radical" })
  assert.ok(fills(svg).includes(THEMES.radical.palette[0]))
  assert.ok(!svg.includes(PALETTE[0]))
})

test("configured account colours survive every theme, and an override beats them", () => {
  const data = flat([20, 20], { colours: ["#ABCDEF", PALETTE[1]] })
  for (const theme of Object.keys(THEMES)) {
    const options = { type: "diagonal", theme }
    assert.deepEqual(fills(renderWidget(data, options))[0], ["#abcdef", THEMES[theme].palette[1]])
    const overridden = renderWidget(data, {
      ...options,
      accountColours: { "Account 1": "#123456" },
    })
    assert.equal(fills(overridden)[0][0], "#123456")
  }
})

test("a default colour configured out of position counts as intentional", () => {
  const data = flat([20], { colours: [PALETTE[1]] })
  assert.ok(renderWidget(data, { theme: "radical" }).includes(PALETTE[1]))
})

const distance = (a, b) =>
  Math.hypot(
    ...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)),
  )

for (const [name, theme] of Object.entries(THEMES)) {
  test(`every level can be told apart from the one below: ${name}`, () => {
    for (const colour of [...theme.palette, theme.multiple]) {
      const steps = [0, 1, 2, 3, 4].map((n) => shade(colour, n, theme))
      for (let n = 1; n < steps.length; n++) {
        const gap = distance(steps[n - 1], steps[n])
        assert.ok(gap >= 24, `${name} ${colour} level ${n}: ${gap.toFixed(0)}`)
      }
    }
  })

  test(`text stands out from the background: ${name}`, () => {
    const luminance = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    for (const key of ["heading", "text", "muted"]) {
      const [low, high] = [luminance(theme[key]), luminance(theme.background)].sort((a, b) => a - b)
      const ratio = (high + 0.05) / (low + 0.05)
      assert.ok(ratio >= 4.5, `${name} ${key}: ${ratio.toFixed(2)}`)
    }
  })
}

const radical = THEMES.radical.palette
const split = (extra, options) =>
  fills(renderWidget(flat([20, 20], extra), { type: "diagonal", theme: "radical", ...options }))[0]

test("a configured colour that matches the default palette survives a theme", () => {
  const extra = { colours: [PALETTE[0], PALETTE[1]], colourSources: ["configured", "default"] }
  assert.deepEqual(split(extra), [PALETTE[0], radical[1]])
  assert.deepEqual(split(extra, { accountColours: { 0: "#123456" } }), ["#123456", radical[1]])
})

test("provenance decides, not the colour itself", () => {
  const extra = { colours: ["#abcdef", PALETTE[1]], colourSources: ["default", "default"] }
  assert.deepEqual(split(extra), [radical[0], radical[1]])
})

test("without provenance, only the default for a position is replaced", () => {
  assert.deepEqual(split({ colours: [PALETTE[0], "#abcdef"] }), [radical[0], "#abcdef"])
  assert.deepEqual(split({}), [radical[0], radical[1]])
})

for (const [name, colourSources, colours = [PALETTE[0], PALETTE[1]]] of [
  ["a string", "default"],
  ["null", null],
  ["too short", ["default"]],
  ["too long", ["default", "default", "default"]],
  ["an unknown value", ["default", "chosen"]],
  ["a nested list", [["default"], "default"]],
  // biome-ignore lint/suspicious/noSparseArray: the hole is the case under test
  ["a hole", [, "default"]],
  ["no colours to describe", ["default", "default"], null],
]) {
  test(`rejects colourSources with ${name}`, () => {
    const data = flat([1, 1], { colourSources, ...(colours && { colours }) })
    assert.throws(() => renderWidget(data), /Invalid activity data/)
  })
}

// Values that JavaScript would quietly convert to something acceptable.
const bare = Object.create(null)
for (const [option, values, extra] of [
  ["theme", [["radical"], { toString: () => "radical" }, new String("radical"), null, 0, bare]],
  ["type", [["combined"], null, bare, Symbol("combined")]],
  ["account", [null, [0], ["GitHub"], true, 0.5, Number.NaN], { type: "individual" }],
  [
    "pair",
    // biome-ignore lint/suspicious/noSparseArray: a hole is one of the cases
    [null, "0,1", [, 1], [[0], 1], [null, 1], { 0: 0, 1: 1, length: 2 }],
    { type: "diagonal" },
  ],
  ["title", [["Title"], null, {}]],
  ["radius", [null, [6], true]],
  ["showTitle", [null, 0, "", []]],
  ["background", [null, "", {}]],
  ["border", [null, false]],
  ["accountColours", [null, ["#000000"], new Map([["GitHub", "#000000"]]), "#000000", 1]],
]) {
  test(`rejects values of the wrong type for ${option}`, () => {
    for (const [i, value] of values.entries()) {
      const options = { ...extra, [option]: value }
      assert.throws(() => renderWidget(two, options), OptionError, `${option} ${i}`)
    }
  })
}

test("rejects options that are not an object", () => {
  for (const options of [null, 5, "radical", [], new Map()]) {
    assert.throws(() => renderWidget(two, options), OptionError)
  }
})

test("an option left undefined takes its default", () => {
  const unset = { theme: undefined, type: undefined, background: undefined, account: undefined }
  assert.doesNotThrow(() => renderWidget(two, unset))
})
