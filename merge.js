// Works only with normalised days: [{ date: "YYYY-MM-DD", count: 0 }].

const DAY = 86_400_000

export const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10)

/** The rolling 365 UTC dates that end on the day containing `now`. */
export const dateWindow = (now) =>
  Array.from({ length: 365 }, (_, i) => isoDate(now - (364 - i) * DAY))

function countsByDate(days, label) {
  if (!Array.isArray(days)) throw Error(`Invalid calendar for ${label}`)
  const counts = new Map()
  for (const day of days) {
    const { date, count } = day ?? {}
    const validDate =
      typeof date === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(date) &&
      !Number.isNaN(Date.parse(date)) &&
      isoDate(Date.parse(date)) === date
    if (!validDate || !Number.isSafeInteger(count) || count < 0) {
      throw Error(`Invalid entry for ${label}`)
    }
    if (counts.has(date)) throw Error(`Duplicate date ${date} for ${label}`)
    counts.set(date, count)
  }
  return counts
}

/**
 * @param {{label: string, colour: string, colourSource?: string}[]} accounts
 * @param {{date: string, count: number}[][]} series One calendar per account, in the same order.
 * @param {number} now
 */
export function combine(accounts, series, now) {
  if (accounts.length !== series.length) throw Error("Every account needs a calendar")
  const calendars = series.map((days, i) => countsByDate(days, accounts[i].label))
  return {
    generatedAt: new Date(now).toISOString(),
    labels: accounts.map((account) => account.label),
    colours: accounts.map((account) => account.colour),
    colourSources: accounts.map((account) => account.colourSource ?? "default"),
    days: dateWindow(now).map((date) => ({
      date,
      counts: calendars.map((calendar) => calendar.get(date) ?? 0),
    })),
  }
}
