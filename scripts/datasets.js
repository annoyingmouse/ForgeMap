// Deterministic, invented activity for the gallery and the tests.
import { sampleActivity } from "../public/forge-map-core.js"

export const DEMO_TIME = Date.parse("2026-12-22T12:00:00Z")
const DAY = 86_400_000

/** `length` consecutive UTC dates ending on `end`, with counts from a function. */
export function dataset(labels, counts, { length = 365, end = "2026-12-22" } = {}) {
  return {
    labels,
    days: Array.from({ length }, (_, i) => {
      const date = new Date(Date.parse(end) - (length - 1 - i) * DAY).toISOString().slice(0, 10)
      return { date, counts: counts(i, date) }
    }),
  }
}

const two = ["GitHub", "Codeberg"]
export const sample = sampleActivity(false, DEMO_TIME)
export const sampleThree = sampleActivity(true, DEMO_TIME)

export const CASES = {
  "Single account": dataset(["GitHub"], (i) => [sample.days[i].counts[0]]),
  "Two accounts": sample,
  "Three accounts": sampleThree,
  "Five accounts": dataset(["GitHub", "Codeberg", "Work", "Forge four", "Forge five"], (i) =>
    [1, 2, 3, 4, 5].map((n) => (i % (n + 1) ? 0 : n)),
  ),
  "Twelve accounts": dataset(
    Array.from({ length: 12 }, (_, n) => `Account ${n + 1}`),
    (i) => Array.from({ length: 12 }, (_, n) => (i % (n + 2) ? 0 : 1)),
  ),
  "Long labels": {
    ...sampleThree,
    labels: [
      "Personal projects and experiments on GitHub dot com",
      "Codeberg — community work & <volunteering>",
      "A very long employer name: WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    ],
  },
  "Zero activity": dataset(two, () => [0, 0]),
  "Highly unequal": dataset(two, (i) => [900 + (i % 7), i === 100 ? 1 : 0]),
  "Identical activity dates": dataset(two, (i) => (i % 3 ? [0, 0] : [4, 2])),
  "Completely disjoint dates": dataset(two, (i) =>
    i % 5 === 0 ? [3, 0] : [0, i % 5 === 1 ? 2 : 0],
  ),
  "Alternating daily": dataset(two, (i) => (i % 2 ? [0, 1] : [1, 0])),
  "Continuous streak": dataset(two, (i) => [1 + (i % 4), i % 2]),
  "Partial months": dataset(two, (i) => [i % 6, i % 4], { length: 75, end: "2026-03-10" }),
  "Leap year": dataset(two, (_, date) => (date.endsWith("02-29") ? [50, 20] : [1, 0]), {
    end: "2028-03-15",
  }),
  "Large numbers": dataset(two, () => [98_765_432, 12_345_678]),
}
