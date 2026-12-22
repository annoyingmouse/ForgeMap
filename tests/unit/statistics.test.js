import assert from "node:assert/strict"
import test from "node:test"
import { parseActivity } from "../../public/forge-map-core.js"
import { average, percentage } from "../../renderers/cards.js"
import { accountBreakdown, apportion, overlap, statistics } from "../../renderers/statistics.js"

/** Consecutive days starting on `start`, one row of counts each. */
function rows(start, counts) {
  return counts.map((c, i) => ({
    date: new Date(Date.parse(start) + i * 86_400_000).toISOString().slice(0, 10),
    counts: c,
  }))
}

// Worked out by hand. 27 December 2026 is a Sunday.
const days = rows("2026-12-27", [
  [0, 0], // Sun 27
  [3, 0], // Mon 28
  [0, 2], // Tue 29
  [1, 1], // Wed 30
  [0, 0], // Thu 31
  [5, 0], // Fri 1
  [0, 5], // Sat 2
  [2, 3], // Sun 3
  [4, 0], // Mon 4
  [0, 0], // Tue 5
])

test("totals, active days and averages", () => {
  const s = statistics(days, [0, 1])
  assert.equal(s.total, 26)
  assert.deepEqual(s.accountTotals, [15, 11])
  assert.deepEqual([s.observedDays, s.activeDays, s.inactiveDays], [10, 7, 3])
  assert.equal(s.activeShare, 0.7)
  assert.equal(s.averagePerDay, 2.6)
  assert.equal(s.averagePerActiveDay, 26 / 7)
  assert.deepEqual([s.start, s.end], ["2026-12-27", "2027-01-05"])
})

test("the busiest day is the most recent of those tied", () => {
  assert.deepEqual(statistics(days, [0, 1]).busiest, { date: "2027-01-03", count: 5, tied: 3 })
  assert.deepEqual(statistics(days, [0]).busiest, { date: "2027-01-01", count: 5, tied: 1 })
})

test("streaks: interrupted, ended by an inactive final day, and per account", () => {
  const both = statistics(days, [0, 1])
  assert.deepEqual(both.longest, { length: 4, start: "2027-01-01", end: "2027-01-04" })
  assert.deepEqual(both.current, { length: 0, start: null, end: null })
  assert.equal(both.lastActive, "2027-01-04")
  const first = statistics(days, [0])
  assert.deepEqual(first.longest, { length: 2, start: "2027-01-03", end: "2027-01-04" })
})

test("a streak runs across accounts, months and years", () => {
  const alternating = rows("2026-12-29", [
    [1, 0],
    [0, 1],
    [1, 0],
    [0, 1],
    [1, 0],
  ])
  const run = { length: 5, start: "2026-12-29", end: "2027-01-02" }
  assert.deepEqual(statistics(alternating, [0, 1]).longest, run)
  assert.deepEqual(statistics(alternating, [0, 1]).current, run)
  assert.equal(statistics(alternating, [0]).longest.length, 1)
})

test("the most recent of equally long streaks is reported", () => {
  const tied = rows("2026-01-01", [[1], [1], [0], [1], [1], [0]])
  assert.deepEqual(statistics(tied, [0]).longest, {
    length: 2,
    start: "2026-01-04",
    end: "2026-01-05",
  })
})

test("weekdays, with how often each was observed", () => {
  const { weekdays, busiestWeekdays } = statistics(days, [0, 1])
  assert.deepEqual(
    weekdays.map((w) => [w.name.slice(0, 3), w.total, w.occurrences, w.average]),
    [
      ["Mon", 7, 2, 3.5],
      ["Tue", 2, 2, 1],
      ["Wed", 2, 1, 2],
      ["Thu", 0, 1, 0],
      ["Fri", 5, 1, 5],
      ["Sat", 5, 1, 5],
      ["Sun", 5, 2, 2.5],
    ],
  )
  assert.deepEqual(busiestWeekdays, ["Monday"])
  assert.deepEqual(weekdays[6].byAccount, [2, 3])
})

test("a weekday never observed has no average", () => {
  const { weekdays } = statistics(rows("2026-12-28", [[4]]), [0])
  assert.deepEqual([weekdays[1].occurrences, weekdays[1].average], [0, null])
})

test("months keep partial ones and say how much was observed", () => {
  assert.deepEqual(statistics(days, [0, 1]).months, [
    {
      month: "2026-12",
      total: 7,
      observedDays: 5,
      byAccount: [4, 3],
      calendarDays: 31,
      partial: true,
    },
    {
      month: "2027-01",
      total: 19,
      observedDays: 5,
      byAccount: [11, 8],
      calendarDays: 31,
      partial: true,
    },
  ])
})

test("whole months, leap days and February's length", () => {
  const january = rows("2026-01-01", Array(31).fill([1]))
  assert.equal(statistics(january, [0]).months[0].partial, false)
  const leap = statistics(rows("2028-02-01", [...Array(28).fill([0]), [9], [1]]), [0])
  assert.deepEqual(
    leap.months.map((m) => [m.month, m.observedDays, m.calendarDays, m.partial, m.total]),
    [
      ["2028-02", 29, 29, false, 9],
      ["2028-03", 1, 31, true, 1],
    ],
  )
  assert.equal(leap.busiest.date, "2028-02-29")
  assert.equal(statistics(rows("2027-02-01", Array(28).fill([0])), [0]).months[0].partial, false)
})

test("overlap between two accounts", () => {
  assert.deepEqual(overlap(days, 0, 1), {
    onlyA: 3,
    onlyB: 2,
    both: 2,
    neither: 3,
    observedDays: 10,
    activeA: 5,
    activeB: 4,
    either: 7,
    shareA: 5 / 7,
    shareB: 4 / 7,
    addedByB: 2,
    addedByA: 3,
  })
})

for (const [name, counts, expected] of [
  ["neither active", [[0, 0]], { either: 0, shareA: null, shareB: null, neither: 1 }],
  ["one active", [[2, 0]], { either: 1, shareA: 1, shareB: 0, addedByB: 0, addedByA: 1 }],
  ["identical dates", [[1, 9]], { both: 1, onlyA: 0, onlyB: 0, addedByB: 0 }],
  [
    "disjoint dates",
    [
      [1, 0],
      [0, 1],
    ],
    { both: 0, either: 2, shareA: 0.5 },
  ],
]) {
  test(`overlap with ${name}`, () => {
    const result = overlap(rows("2026-01-01", counts), 0, 1)
    for (const [key, value] of Object.entries(expected)) assert.equal(result[key], value, key)
  })
}

test("no activity gives nulls, never NaN", () => {
  const s = statistics(rows("2026-01-01", [[0], [0]]), [0])
  assert.deepEqual(
    [s.busiest, s.longest, s.lastActive, s.averagePerActiveDay, s.busiestWeekdays],
    [null, null, null, null, []],
  )
  assert.deepEqual([s.activeShare, s.averagePerDay, s.current.length], [0, 0, 0])
})

test("account breakdown follows the order asked for", () => {
  assert.deepEqual(accountBreakdown(days, [1, 0]), {
    total: 26,
    activeDays: 7,
    accounts: [
      { account: 1, total: 11, activeDays: 4, share: 11 / 26 },
      { account: 0, total: 15, activeDays: 5, share: 15 / 26 },
    ],
  })
})

test("percentages are split into tenths that add up", () => {
  assert.deepEqual(apportion([1, 1, 1]), [334, 333, 333])
  assert.deepEqual(apportion([1881, 465]), [802, 198])
  assert.deepEqual(apportion([329_592, 1]), [1000, 0])
  assert.deepEqual(apportion([0, 0]), [null, null])
  assert.deepEqual(apportion([Number.MAX_SAFE_INTEGER - 1, 1]), [1000, 0])
})

test("rounding never claims none or all when that is not so", () => {
  assert.equal(percentage(1 / 329_593, 0), "<0.1%")
  assert.equal(percentage(329_592 / 329_593, 1000), ">99.9%")
  assert.equal(percentage(0), "0%")
  assert.equal(percentage(1), "100%")
  assert.equal(percentage(null), "–")
  assert.equal(average(1 / 365), "<0.1")
  assert.equal(average(0), "0")
  assert.equal(average(2346 / 365), "6.4")
  assert.equal(average(null), "–")
})

test("the data is not changed", () => {
  const freeze = (value) => {
    for (const child of Object.values(value)) if (typeof child === "object") freeze(child)
    return Object.freeze(value)
  }
  const data = freeze(parseActivity({ labels: ["A", "B"], days: structuredClone(days) }))
  statistics(data.days, freeze([0, 1]))
  accountBreakdown(data.days, [0, 1])
  overlap(data.days, 0, 1)
})

test("identities hold for many generated datasets", () => {
  let seed = 11
  const random = (n) => {
    seed = (seed * 16807) % 2147483647
    return seed % n
  }
  const sum = (values) => values.reduce((a, b) => a + b, 0)
  for (let run = 0; run < 300; run++) {
    const accounts = 2 + random(4)
    const quiet = 1 + random(4)
    const start = new Date(Date.UTC(2023 + random(6), random(12), 1 + random(28)))
    const data = rows(
      start.toISOString().slice(0, 10),
      Array.from({ length: 1 + random(400) }, () =>
        Array.from({ length: accounts }, () => (random(quiet) ? 0 : random(20))),
      ),
    )
    const selected = Array.from({ length: accounts }, (_, i) => i)
    const s = statistics(data, selected)
    const totals = data.map((d) => sum(d.counts))
    const activity = totals.map((n) => (n ? "1" : "0")).join("")

    assert.equal(s.total, sum(totals))
    assert.equal(s.activeDays + s.inactiveDays, data.length)
    assert.equal(sum(s.months.map((m) => m.total)), s.total)
    assert.equal(sum(s.months.map((m) => m.observedDays)), data.length)
    assert.equal(sum(s.weekdays.map((w) => w.total)), s.total)
    assert.equal(sum(s.weekdays.map((w) => w.occurrences)), data.length)
    assert.equal(s.longest?.length ?? 0, Math.max(...activity.split("0").map((r) => r.length)))
    assert.equal(s.current.length, activity.split("0").at(-1).length)

    const breakdown = accountBreakdown(data, selected)
    assert.equal(sum(breakdown.accounts.map((a) => a.total)), s.total)
    if (s.total) assert.equal(sum(apportion(breakdown.accounts.map((a) => a.total))), 1000)

    const o = overlap(data, 0, 1)
    assert.equal(o.onlyA + o.onlyB + o.both + o.neither, data.length)
    assert.equal(o.either, o.activeA + o.activeB - o.both)
    assert.equal(o.either, statistics(data, [0, 1]).activeDays)
    assert.equal(o.addedByB, o.either - statistics(data, [0]).activeDays)
    assert.equal(o.addedByA, o.either - statistics(data, [1]).activeDays)
  }
})
