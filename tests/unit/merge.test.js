import assert from "node:assert/strict"
import test from "node:test"
import { combine, dateWindow, isoDate } from "../../merge.js"

const now = Date.parse("2024-03-01T12:00:00Z")
const accounts = ["a", "b", "c"].map((label) => ({ label, colour: "#000000" }))
const one = (days) => combine([accounts[0]], [days], now)

test("aligns accounts by date, across a leap day", () => {
  const data = combine(
    accounts,
    [[{ date: "2024-02-29", count: 2 }], [{ date: "2024-02-29", count: 5 }], []],
    now,
  )
  assert.deepEqual(data.days.at(-2), { date: "2024-02-29", counts: [2, 5, 0] })
  assert.deepEqual(data.labels, ["a", "b", "c"])
  assert.equal(data.colours.length, 3)
})

test("covers 365 days ending today in UTC", () => {
  const before = dateWindow(Date.parse("2026-12-31T23:59:59.999Z"))
  const after = dateWindow(Date.parse("2027-01-01T00:00:00.000Z"))
  assert.equal(before.length, 365)
  assert.equal(before.at(-1), "2026-12-31")
  assert.equal(after.at(-1), "2027-01-01")
  assert.equal(after[0], "2026-01-02")
})

test("treats dates a sparse calendar leaves out as zero", () => {
  assert.equal(
    one([]).days.every((day) => day.counts[0] === 0),
    true,
  )
})

test("ignores dates outside the window", () => {
  assert.equal(one([{ date: "2000-01-01", count: 9 }]).days.length, 365)
})

for (const [name, days] of [
  [
    "a duplicate date",
    [
      { date: "2024-02-01", count: 1 },
      { date: "2024-02-01", count: 1 },
    ],
  ],
  ["a date that does not exist", [{ date: "2023-02-29", count: 1 }]],
  ["a badly formed date", [{ date: "2024-2-1", count: 1 }]],
  ["a negative count", [{ date: isoDate(now), count: -1 }]],
  ["a text count", [{ date: isoDate(now), count: "1" }]],
  ["a missing calendar", undefined],
]) {
  test(`rejects ${name}`, () => assert.throws(() => one(days)))
}

test("rejects a series with no matching account", () => {
  assert.throws(() => combine(accounts, [[]], now))
})
