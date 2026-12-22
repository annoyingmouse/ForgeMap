import assert from "node:assert/strict"
import test from "node:test"
import {
  choosePair,
  dayShades,
  describeDay,
  layoutCalendar,
  level,
  MULTIPLE,
  NEUTRAL,
  PALETTE,
  parseActivity,
  sampleActivity,
  selectAccounts,
  shade,
  summarise,
} from "../../public/forge-map-core.js"

// These run in plain Node, which also shows that the calculations need no DOM.
const legacy = { days: [{ date: "2026-12-21", github: 1, codeberg: 2 }] }
const current = { labels: ["x"], days: [{ date: "2026-12-21", counts: [4] }] }
const colours = ["#000000", "#ff0000"]

test("shading thresholds", () => {
  assert.deepEqual([0, 1, 2, 3, 5, 6, 10, 11, 500].map(level), [0, 1, 1, 2, 2, 3, 3, 4, 4])
})

test("mixes a colour with white by level", () => {
  assert.equal(shade("#000000", 0), NEUTRAL)
  assert.equal(shade("#000000", 1), "#a6a6a6")
  assert.equal(shade("#128345", 4), "#128345")
})

test("combined days use the account's colour, or the shared one", () => {
  assert.equal(dayShades([0, 20], colours, [0, 1], false).upper.fill, "#ff0000")
  assert.equal(dayShades([20, 20], colours, [0, 1], false).upper.fill, MULTIPLE)
  assert.equal(dayShades([0, 0], colours, [0, 1], false).upper.fill, NEUTRAL)
})

test("split days shade each half on its own", () => {
  const one = dayShades([20, 0], colours, [0, 1], true)
  assert.deepEqual([one.upper.level, one.lower.level, one.lower.fill], [4, 0, NEUTRAL])
  assert.equal(dayShades([0, 0], colours, [0, 1], true).lower, undefined)
})

test("selects accounts for each view, swapping a repeated choice", () => {
  assert.deepEqual(selectAccounts("combined", [0, 1], 3), [0, 1, 2])
  assert.deepEqual(selectAccounts("diagonal", [2, 0], 3), [2, 0])
  assert.deepEqual(selectAccounts(1, [0, 1], 3), [1])
  assert.deepEqual(choosePair([0, 1], 0, 1), [1, 0])
  assert.deepEqual(choosePair([0, 1], 1, 2), [0, 2])
})

test("totals the accounts in view and every account", () => {
  const days = [{ counts: [1, 2, 4] }, { counts: [0, 0, 8] }]
  assert.deepEqual(summarise(days, [0, 1]), {
    dayTotals: [3, 0],
    total: 3,
    activeDays: 1,
    accountTotals: [1, 2, 12],
  })
})

test("lays days out in weeks starting on Monday", () => {
  const { days } = sampleActivity(false, Date.parse("2026-12-22T12:00:00Z"))
  const { weeks, cells, months } = layoutCalendar(days)
  assert.deepEqual(cells.at(-1), { date: "2026-12-22", week: weeks - 1, weekday: 1 })
  assert.equal(cells[0].week, 0)
  assert.equal(months.length, 12)
})

test("describes a day in words", () => {
  const day = { date: "2026-12-21", counts: [1, 2] }
  assert.equal(describeDay(["A", "B"], day, [1]), "Monday, 21 December 2026 · B 2 · Total 2")
})

test("reads the oldest format", () => {
  const data = parseActivity(legacy)
  assert.deepEqual(data.labels, ["GitHub", "Codeberg"])
  assert.deepEqual(data.days[0].counts, [1, 2])
  assert.deepEqual(data.colours, PALETTE.slice(0, 2))
})

test("reads labelled data without colours, and with them", () => {
  assert.deepEqual(parseActivity(current).colours, [PALETTE[0]])
  assert.deepEqual(parseActivity({ ...current, colours: ["#112233"] }).colours, ["#112233"])
})

test("sample data is valid, with two or three accounts", () => {
  assert.equal(parseActivity(sampleActivity()).labels.length, 2)
  assert.equal(parseActivity(sampleActivity(true)).labels.length, 3)
  assert.equal(parseActivity(sampleActivity()).days.length, 365)
})

for (const [name, data] of [
  ["nothing", null],
  ["no days", { days: [] }],
  ["a missing day", { days: [legacy.days[0], { date: "2026-12-23", github: 0, codeberg: 0 }] }],
  ["a repeated day", { days: [legacy.days[0], legacy.days[0]] }],
  ["an impossible date", { days: [{ date: "2026-02-30", github: 0, codeberg: 0 }] }],
  ["a negative count", { ...current, days: [{ date: "2026-12-21", counts: [-1] }] }],
  ["too few counts", { ...current, labels: ["x", "y"] }],
  ["no labels", { ...current, labels: [] }],
  ["a CSS value as a colour", { ...current, colours: ["url(https://example.com)"] }],
  ["the wrong number of colours", { ...current, colours: [] }],
  ["a bad update time", { ...current, generatedAt: "yesterday" }],
]) {
  test(`rejects ${name}`, () => assert.throws(() => parseActivity(data), /Invalid activity/))
}

test("shades towards another base without changing the defaults", () => {
  assert.equal(shade("#ff0000", 1, {}), shade("#ff0000", 1))
  const scheme = { base: "#000000", neutral: "#111111", mixes: [0, 50, 60, 70, 100] }
  assert.equal(shade("#ff0000", 0, scheme), "#111111")
  assert.equal(shade("#ff0000", 1, scheme), "#800000")
  assert.equal(dayShades([1, 1], colours, [0, 1], false, { multiple: "#abcdef" }).upper.mix, 35)
  assert.equal(dayShades([1, 1], colours, [0, 1], false, scheme).upper.mix, 50)
})

const withTimestamp = (generatedAt) => ({
  generatedAt,
  labels: ["A"],
  days: [{ date: "2026-12-22", counts: [1] }],
})

test("accepts a timestamp as text, or none", () => {
  for (const value of ["2026-12-22T10:24:22.811Z", "2026-12-22T11:24:22+01:00", "2026-12-22"]) {
    assert.equal(parseActivity(withTimestamp(value)).generatedAt, value)
  }
  assert.equal(parseActivity(withTimestamp(undefined)).generatedAt, undefined)
})

for (const [name, value] of [
  ["null", null],
  ["a number", 2026],
  ["zero", 0],
  ["a boolean", true],
  ["a list holding a timestamp", ["2026-12-22T10:24:22Z"]],
  ["an object that converts to a timestamp", { toString: () => "2026-12-22T10:24:22Z" }],
  ["a String object", new String("2026-12-22T10:24:22Z")],
  ["a Date", new Date(0)],
  ["a plain object", {}],
  ["empty text", ""],
  ["text that is not a time", "yesterday"],
]) {
  test(`rejects ${name} as generatedAt`, () => {
    assert.throws(() => parseActivity(withTimestamp(value)), /Invalid activity data/)
  })
}

const MOST = Number.MAX_SAFE_INTEGER
const totalling = (...days) => ({
  labels: ["A", "B"],
  days: days.map((counts, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, counts })),
})

test("accepts counts that total exactly the largest safe integer", () => {
  for (const data of [totalling([MOST, 0]), totalling([MOST - 2, 1], [0, 1])]) {
    const { days } = parseActivity(data)
    assert.equal(summarise(days, [0, 1]).total, MOST)
  }
})

for (const [name, data] of [
  ["across accounts on one day", totalling([MOST, 2])],
  ["by one", totalling([MOST, 1])],
  ["across several days", totalling([MOST, 0], [2, 0])],
  ["across days and accounts", totalling([MOST - 1, 0], [0, 1], [0, 1])],
  ["by far", totalling(...Array(31).fill([MOST, MOST]))],
]) {
  test(`rejects a total beyond the safe range ${name}`, () => {
    assert.throws(() => parseActivity(data), /Invalid activity data/)
  })
}
