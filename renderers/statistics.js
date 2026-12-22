// Statistics over validated activity data. No presentation, no rounding (apart
// from apportion), and no clock: only the dates in the data are used.
//
// Throughout, `days` is what parseActivity() returns and `selected` lists the
// accounts to include. A day is active when their counts add up to more than zero.
import { summarise } from "../public/forge-map-core.js"

const DAY = 86_400_000
export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]

const sum = (values) => values.reduce((total, n) => total + n, 0)
const ratio = (part, whole) => (whole ? part / whole : null)

/**
 * Runs of consecutive active dates. parseActivity() has already checked that the
 * rows are consecutive UTC dates, so neighbouring rows are neighbouring days.
 */
function streaks(days, totals) {
  let run = 0
  let longest = null
  let lastActive = null
  for (const [i, total] of totals.entries()) {
    run = total ? run + 1 : 0
    if (!run) continue
    lastActive = days[i].date
    // >= so that the most recent of equally long streaks is kept.
    if (!longest || run >= longest.length) {
      longest = { length: run, start: days[i - run + 1].date, end: days[i].date }
    }
  }
  // The current streak ends on the final date, so it is zero if that date is inactive.
  const current = run
    ? { length: run, start: days[days.length - run].date, end: days.at(-1).date }
    : { length: 0, start: null, end: null }
  return { current, longest, lastActive }
}

/** The day with the highest count: the most recent one, if several tie. */
function busiestDay(days, totals) {
  const count = totals.reduce((most, n) => Math.max(most, n), 0)
  if (!count) return null
  return {
    date: days[totals.lastIndexOf(count)].date,
    count,
    tied: totals.filter((n) => n === count).length,
  }
}

/** Totals by weekday, Monday first, with how often each weekday was observed. */
function byWeekday(days, totals, selected) {
  const rows = WEEKDAYS.map((name) => ({
    name,
    total: 0,
    occurrences: 0,
    byAccount: selected.map(() => 0),
  }))
  for (const [i, { date, counts }] of days.entries()) {
    const row = rows[(new Date(date).getUTCDay() + 6) % 7]
    row.occurrences++
    row.total += totals[i]
    for (const [side, account] of selected.entries()) row.byAccount[side] += counts[account]
  }
  return rows.map((row) => ({ ...row, average: ratio(row.total, row.occurrences) }))
}

const calendarDays = (month) => {
  const [year, number] = month.split("-").map(Number)
  return new Date(Date.UTC(year, number, 0)).getUTCDate()
}

/** Calendar months in date order. A month is partial if any of its days is missing. */
function byMonth(days, totals, selected) {
  const months = new Map()
  for (const [i, { date, counts }] of days.entries()) {
    const month = date.slice(0, 7)
    if (!months.has(month)) {
      months.set(month, { month, total: 0, observedDays: 0, byAccount: selected.map(() => 0) })
    }
    const row = months.get(month)
    row.observedDays++
    row.total += totals[i]
    for (const [side, account] of selected.entries()) row.byAccount[side] += counts[account]
  }
  return [...months.values()].map((row) => ({
    ...row,
    calendarDays: calendarDays(row.month),
    partial: row.observedDays < calendarDays(row.month),
  }))
}

/**
 * Everything the single-selection widgets show.
 * - observedDays: rows in the data; the denominator for activeShare and averagePerDay.
 * - averagePerActiveDay: total over activeDays.
 * - A ratio whose denominator is zero is null.
 */
export function statistics(days, selected) {
  const { dayTotals, total, activeDays, accountTotals } = summarise(days, selected)
  const observedDays = days.length
  const weekdays = byWeekday(days, dayTotals, selected)
  const most = Math.max(...weekdays.map((row) => row.total))
  return {
    start: days[0].date,
    end: days.at(-1).date,
    total,
    accountTotals,
    observedDays,
    activeDays,
    inactiveDays: observedDays - activeDays,
    activeShare: ratio(activeDays, observedDays),
    averagePerDay: ratio(total, observedDays),
    averagePerActiveDay: ratio(total, activeDays),
    busiest: busiestDay(days, dayTotals),
    ...streaks(days, dayTotals),
    weekdays,
    busiestWeekdays: most ? weekdays.filter((row) => row.total === most).map((r) => r.name) : [],
    months: byMonth(days, dayTotals, selected),
  }
}

/** Each selected account's contributions, active days and share of their total. */
export function accountBreakdown(days, selected) {
  const rows = selected.map((account) => {
    const { total, activeDays } = summarise(days, [account])
    return { account, total, activeDays }
  })
  const total = sum(rows.map((row) => row.total))
  return {
    total,
    activeDays: summarise(days, selected).activeDays,
    accounts: rows.map((row) => ({ ...row, share: ratio(row.total, total) })),
  }
}

/**
 * How two accounts' active days coincide. These count calendar days only: activity
 * on both on one day says nothing about whether the work was the same.
 * shareA and shareB are out of `either`, so together they can exceed 1.
 */
export function overlap(days, a, b) {
  const result = { onlyA: 0, onlyB: 0, both: 0, neither: 0 }
  for (const { counts } of days) {
    const key = counts[a] ? (counts[b] ? "both" : "onlyA") : counts[b] ? "onlyB" : "neither"
    result[key]++
  }
  const { onlyA, onlyB, both } = result
  const either = onlyA + onlyB + both
  return {
    ...result,
    observedDays: days.length,
    activeA: onlyA + both,
    activeB: onlyB + both,
    either,
    shareA: ratio(onlyA + both, either),
    shareB: ratio(onlyB + both, either),
    addedByB: onlyB,
    addedByA: onlyA,
  }
}

/**
 * Splits 100% into tenths of a percent that add up exactly (largest remainder;
 * ties go to the earlier value). Returns null for each value if all are zero.
 * @returns {(number | null)[]} Tenths of a percent, so 1000 is the whole.
 */
export function apportion(values) {
  const total = sum(values)
  if (!total) return values.map(() => null)
  // BigInt keeps the arithmetic exact for any safe integer counts.
  const whole = BigInt(total)
  const parts = values.map((value, index) => {
    const scaled = BigInt(value) * 1000n
    return { index, tenths: Number(scaled / whole), remainder: scaled % whole }
  })
  let spare = 1000 - sum(parts.map((part) => part.tenths))
  const largest = parts.toSorted((x, y) =>
    x.remainder === y.remainder ? x.index - y.index : x.remainder > y.remainder ? -1 : 1,
  )
  for (const part of largest) {
    if (spare-- <= 0) break
    part.tenths++
  }
  return parts.map((part) => part.tenths)
}

/** Whole days from `start` to `end`, inclusive. */
export const span = (start, end) => (Date.parse(end) - Date.parse(start)) / DAY + 1
