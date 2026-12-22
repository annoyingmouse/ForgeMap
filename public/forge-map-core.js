// ForgeMap calculations: data, selection, layout, shading and totals.
// Nothing here uses the DOM, so Node can use it too (for example, a future renderer).

export const PALETTE = ["#128345", "#285ed2", "#9842ba", "#c15710", "#a12855"]
/** A day in the combined view that more than one account contributed to. */
export const MULTIPLE = "#00818a"
/** A day, or half of one, with no contributions. */
export const NEUTRAL = "#e7edea"
/** Intensity bands. `mix` is the percentage of the account colour, mixed with white. */
export const LEVELS = [
  { min: 0, label: "None", mix: 0 },
  { min: 1, label: "1–2", mix: 35 },
  { min: 3, label: "3–5", mix: 55 },
  { min: 6, label: "6–10", mix: 78 },
  { min: 11, label: "11 or more", mix: 100 },
]

const LEGACY_LABELS = ["GitHub", "Codeberg"]
const DAY = 86_400_000

const isCount = (n) => Number.isSafeInteger(n) && n >= 0
export const isDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  !Number.isNaN(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s

export const formatDate = (date, options) =>
  new Date(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" })
/**
 * When the data was collected, always in UTC: "22 December 2026 at 11:04 UTC".
 * Takes an ISO 8601 date and time, reading one with no zone as UTC. Anything else
 * gives an empty string, because its meaning would depend on where it was read.
 */
export function formatTimestamp(value) {
  const parts = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)(Z|[+-]\d\d:?\d\d)?$/i.exec(
    value,
  )
  if (!parts) return ""
  const [, day, time, zone = "Z"] = parts
  const instant = new Date(`${day}T${time}${zone}`)
  if (Number.isNaN(instant.getTime())) return ""
  const date = formatDate(instant, { day: "numeric", month: "long", year: "numeric" })
  return `${date} at ${instant.toISOString().slice(11, 16)} UTC`
}
export const formatNumber = (n) => n.toLocaleString("en-GB")
export const plural = (n, word) => `${formatNumber(n)} ${word}${n === 1 ? "" : "s"}`

/**
 * Checks activity JSON, current or older, and returns it in one shape.
 * @returns {{labels: string[], colours: string[], colourSources?: ("default" | "configured")[],
 *   generatedAt?: string,
 *   days: {date: string, counts: number[]}[]}}
 */
export function parseActivity(data) {
  const fail = () => {
    throw Error("Invalid activity data")
  }
  const { days, generatedAt, labels = LEGACY_LABELS, colours, colourSources } = data ?? {}
  if (!Array.isArray(labels) || !labels.length) fail()
  if (!labels.every((label) => typeof label === "string" && label)) fail()
  if (colours !== undefined) {
    if (!Array.isArray(colours) || colours.length !== labels.length) fail()
    if (!colours.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c))) fail()
  }
  // Optional: whether each colour was configured or assigned automatically.
  if (colourSources !== undefined) {
    if (!colours || !Array.isArray(colourSources) || colourSources.length !== labels.length) fail()
    // Array.from visits holes, which every would skip.
    const known = (source) => source === "default" || source === "configured"
    if (!Array.from(colourSources).every(known)) fail()
  }
  // Date.parse would convert numbers and lists to text, so check the type first.
  if (generatedAt !== undefined) {
    if (typeof generatedAt !== "string" || Number.isNaN(Date.parse(generatedAt))) fail()
  }
  if (!Array.isArray(days) || !days.length || days.length > 1000) fail()

  let previous
  // Counts are never negative, so if the grand total is exact, so is every sum of
  // some of them: an account's, a day's, a month's and so on.
  let total = 0
  const rows = days.map((day) => {
    const { date, github, codeberg, counts = [github, codeberg] } = day ?? {}
    if (!isDate(date)) fail()
    // The calendar places days by position, so they must be consecutive.
    if (previous !== undefined && Date.parse(date) - previous !== DAY) fail()
    previous = Date.parse(date)
    if (!Array.isArray(counts) || counts.length !== labels.length || !counts.every(isCount)) fail()
    for (const count of counts) {
      total += count
      // Once past the safe range a sum cannot round back into it.
      if (!Number.isSafeInteger(total)) fail()
    }
    return { date, counts }
  })
  return {
    labels,
    colours: colours ?? labels.map((_, i) => PALETTE[i % PALETTE.length]),
    colourSources,
    generatedAt,
    days: rows,
  }
}

/** Simulated activity, for demonstrations without any accounts. */
export function sampleActivity(extra = false, now = Date.now()) {
  let seed = 27
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const days = Array.from({ length: 365 }, (_, i) => {
    const day = new Date(now - (364 - i) * DAY)
    const active = random() < (day.getUTCDay() % 6 ? 0.86 : 0.42)
    const github = active && random() < 0.86 ? 1 + Math.floor(random() ** 2 * 22) : 0
    const codeberg = active && random() < 0.12 + i / 850 ? 1 + Math.floor(random() ** 2 * 13) : 0
    return { date: day.toISOString().slice(0, 10), counts: [github, codeberg] }
  })
  if (!extra) return { labels: LEGACY_LABELS, days }
  return {
    labels: [...LEGACY_LABELS, "Work"],
    days: days.map(({ date, counts }) => ({
      date,
      counts: [...counts, random() < 0.25 ? Math.ceil(random() * 12) : 0],
    })),
  }
}

/** The account numbers in view. `mode` is "combined", "diagonal" or an account number. */
export function selectAccounts(mode, pair, count) {
  if (mode === "diagonal") return pair
  if (mode === "combined") return Array.from({ length: count }, (_, i) => i)
  return [mode]
}

/** Puts account `next` on one side (0 or 1); choosing the other side's account swaps them. */
export function choosePair(pair, side, next) {
  const result = [...pair]
  if (next === pair[1 - side]) result[1 - side] = pair[side]
  result[side] = next
  return result
}

export const level = (n) => LEVELS.findLastIndex(({ min }) => n >= min)

/**
 * Colours a day is painted with. The defaults are the web component's; a renderer
 * with a dark background mixes towards its own `base` instead of white.
 * @typedef {{neutral?: string, multiple?: string, base?: string, mixes?: number[]}} Scheme
 */

const channelsOf = (colour) => [1, 3, 5].map((i) => Number.parseInt(colour.slice(i, i + 2), 16))
const mixAt = (atLevel, { mixes }) => (mixes ? mixes[atLevel] : LEVELS[atLevel].mix)

/** The colour, as hexadecimal, for a count at this level. */
export function shade(colour, atLevel, scheme = {}) {
  const { neutral = NEUTRAL, base = "#ffffff" } = scheme
  if (!atLevel) return neutral
  const share = mixAt(atLevel, scheme) / 100
  const under = channelsOf(base)
  const channels = channelsOf(colour).map((value, i) =>
    Math.round(value * share + under[i] * (1 - share)),
  )
  return `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`
}

const shading = (colour, count, scheme) => {
  const atLevel = level(count)
  return { level: atLevel, mix: mixAt(atLevel, scheme), fill: shade(colour, atLevel, scheme) }
}

/**
 * How to fill one day. `upper` is the whole square unless `lower` is present,
 * when they are the two triangles of a split square.
 * @param {Scheme} [scheme]
 */
export function dayShades(counts, colours, selected, split, scheme = {}) {
  const total = selected.reduce((sum, i) => sum + counts[i], 0)
  if (split) {
    const [first, second] = selected
    // An entirely inactive day stays one neutral square, with no seam.
    return {
      upper: shading(colours[first], counts[first], scheme),
      lower: total ? shading(colours[second], counts[second], scheme) : undefined,
    }
  }
  const used = selected.filter((i) => counts[i])
  const multiple = scheme.multiple ?? MULTIPLE
  const colour = used.length > 1 ? multiple : colours[used[0] ?? selected[0]]
  return { upper: shading(colour, total, scheme) }
}

/** Totals for the accounts in view, and for every account on its own. */
export function summarise(days, selected) {
  const dayTotals = days.map(({ counts }) => selected.reduce((sum, i) => sum + counts[i], 0))
  return {
    dayTotals,
    total: dayTotals.reduce((sum, n) => sum + n, 0),
    activeDays: dayTotals.filter(Boolean).length,
    accountTotals: days[0].counts.map((_, i) => days.reduce((sum, d) => sum + d.counts[i], 0)),
  }
}

/** Zero-based positions: a column per week and a row per weekday, Monday first. */
export function layoutCalendar(days) {
  const offset = (new Date(days[0].date).getUTCDay() + 6) % 7
  const cells = days.map(({ date }, i) => ({
    date,
    week: Math.floor((i + offset) / 7),
    weekday: (i + offset) % 7,
  }))
  // A month starting in the last fortnight has no room for its name.
  const months = cells
    .filter(({ date }, i) => date.endsWith("-01") && i < days.length - 14)
    .map(({ date, week }) => ({ name: formatDate(date, { month: "short" }), week }))
  const weekdays = ["Mon", "Wed", "Fri", "Sun"].map((name, i) => ({ name, weekday: i * 2 }))
  return { weeks: cells.at(-1).week + 1, cells, months, weekdays }
}

export function describeDay(labels, { date, counts }, selected) {
  const parts = selected.map((i) => `${labels[i]} ${formatNumber(counts[i])}`)
  const total = selected.reduce((sum, i) => sum + counts[i], 0)
  return `${formatDate(date, { dateStyle: "full" })} · ${parts.join(" · ")} · Total ${formatNumber(total)}`
}
