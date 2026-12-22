// The statistical cards. All figures come from statistics.js; this file only
// lays them out. Names may be shortened to fit, but numbers are never cut: they
// are drawn smaller instead.
import { formatDate, formatNumber, plural } from "../public/forge-map-core.js"
import { svgDocument } from "./frame.js"
import { accountBreakdown, apportion, overlap, statistics, WEEKDAYS } from "./statistics.js"
import { escapeXml, fit, flow, hash, tag, textWidth } from "./svg.js"

const WIDTH = 400
const PADDING = 20
const INNER = WIDTH - PADDING * 2
const RIGHT = PADDING + INNER
const COLUMN = (INNER - 16) / 2
const SWATCH = 11

const date = (value) => formatDate(value, { dateStyle: "medium" })
const month = (value) => formatDate(`${value}-01`, { month: "short", year: "numeric" })

/** A share from 0 to 1. Never shows a non-zero share as 0%, or an incomplete one as 100%. */
export function percentage(share, tenths = share === null ? null : Math.round(share * 1000)) {
  if (share === null) return "–"
  if (share > 0 && tenths === 0) return "<0.1%"
  if (share < 1 && tenths === 1000) return ">99.9%"
  return `${(tenths / 10).toLocaleString("en-GB")}%`
}

export function average(value) {
  if (value === null) return "–"
  if (value > 0 && value < 0.05) return "<0.1"
  return value.toLocaleString("en-GB", { maximumFractionDigits: 1 })
}

/** Collects the shapes and text of one card. */
function sheet(theme) {
  const parts = []
  return {
    parts,
    /**
     * `cut` shortens words to a width; `shrink` scales figures down to one. A
     * `unit` follows the figure in small type, placed by the browser rather than by
     * the estimated width.
     */
    text(x, y, content, { size = 12, fill = theme.text, bold, end, cut, shrink, unit } = {}) {
      let shown = String(content)
      let points = size
      if (cut !== undefined) shown = fit(shown, cut, size, bold)
      if (shrink !== undefined) {
        const needed = textWidth(shown, size, bold)
        if (needed > shrink) points = Math.floor((size * shrink * 100) / needed) / 100
      }
      parts.push(
        tag(
          "text",
          {
            x,
            y,
            fill,
            "font-size": points,
            "font-weight": bold ? 700 : undefined,
            "text-anchor": end ? "end" : undefined,
          },
          escapeXml(shown) +
            (unit
              ? tag("tspan", { dx: 7, "font-size": 13, "font-weight": 400 }, escapeXml(unit))
              : ""),
        ),
      )
      return Math.min(textWidth(shown, points, bold), shrink ?? Number.POSITIVE_INFINITY)
    },
    rect(x, y, width, height, fill, radius) {
      const round = (n) => Math.round(n * 1000) / 1000
      parts.push(
        tag("rect", {
          x: round(x),
          y: round(y),
          width: round(width),
          height,
          rx: radius,
          fill,
        }),
      )
    },
    /** Segments side by side, each exactly its value's share of `scale`. */
    stack(x, y, width, height, segments, scale) {
      let before = 0
      for (const { value, fill } of segments) {
        if (value) this.rect(x + (width * before) / scale, y, (width * value) / scale, height, fill)
        before += value
      }
    },
  }
}

/** Which accounts the figures cover, each with its colour. Returns the new y. */
function accountKey(card, y, { labels, selected, colours }) {
  const items = selected.map((account) => {
    const label = fit(labels[account], INNER - SWATCH - 6, 12)
    return { label, fill: colours[account], width: SWATCH + 6 + textWidth(label, 12) }
  })
  const { placed, rows } = flow(items, INNER, 14)
  for (const { label, fill, x, row } of placed) {
    card.rect(PADDING + x, y + row * 18, SWATCH, SWATCH, fill, 2)
    card.text(PADDING + x + SWATCH + 6, y + row * 18 + 10, label)
  }
  return y + rows * 18
}

/** A row of a key: swatch, name, and a figure at the right. */
function keyRow(card, y, { swatch, name, value, strong }) {
  const offset = swatch ? SWATCH + 6 : 0
  const used = card.text(RIGHT, y + 10, value, { end: true, bold: strong, shrink: INNER / 2 })
  if (swatch) card.rect(PADDING, y, SWATCH, SWATCH, swatch, 2)
  card.text(PADDING + offset, y + 10, name, { cut: INNER - offset - used - 10 })
}

const scope = (labels, selected) => selected.map((i) => labels[i]).join(" and ")

function drawStats(card, y, context) {
  const { theme, figures } = context
  const muted = { fill: theme.muted }
  const count = formatNumber(figures.total)
  card.text(PADDING, y + 36, count, {
    size: 40,
    bold: true,
    shrink: INNER - 110,
    unit: figures.total === 1 ? "contribution" : "contributions",
  })
  y += 54

  const cell = (column, label, value, ...notes) => {
    const x = PADDING + column * (COLUMN + 16)
    card.text(x, y + 11, label, muted)
    card.text(x, y + 35, value, { size: 22, bold: true, shrink: COLUMN })
    notes.forEach((note, i) => {
      card.text(x, y + 52 + i * 15, note, { ...muted, shrink: COLUMN })
    })
  }
  const { busiest, activeDays, observedDays } = figures
  cell(
    0,
    "Active days",
    formatNumber(activeDays),
    `${percentage(figures.activeShare)} of ${plural(observedDays, "day")}`,
  )
  const tied = busiest?.tied > 1 ? [`Latest of ${formatNumber(busiest.tied)} tied days`] : []
  cell(
    1,
    "Busiest day",
    busiest ? formatNumber(busiest.count) : "–",
    busiest ? date(busiest.date) : "No active days",
    ...tied,
  )
  y += tied.length ? 80 : 66
  cell(0, "Average per day", average(figures.averagePerDay), "over every day shown")
  cell(
    1,
    "Average per active day",
    average(figures.averagePerActiveDay),
    activeDays ? "over active days" : "No active days",
  )
  y += 54

  const busiestText = busiest
    ? `busiest day ${date(busiest.date)} with ${formatNumber(busiest.count)}` +
      (busiest.tied > 1 ? `, the latest of ${busiest.tied} tied days` : "")
    : "no active days"
  return {
    y,
    description:
      `${plural(figures.total, "contribution")}; active on ${formatNumber(activeDays)} of ` +
      `${plural(observedDays, "day")} (${percentage(figures.activeShare)}); average ` +
      `${average(figures.averagePerDay)} per day` +
      (activeDays ? ` and ${average(figures.averagePerActiveDay)} per active day` : "") +
      `; ${busiestText}.`,
  }
}

function drawStreak(card, y, context) {
  const { theme, figures } = context
  const muted = { fill: theme.muted }
  const { current, longest, lastActive, end } = figures
  const panel = (column, accent, label, length, lines) => {
    const x = PADDING + column * (COLUMN + 16)
    card.rect(x, y, COLUMN, 3, accent, 1.5)
    card.text(x, y + 20, label, muted)
    card.text(x, y + 56, formatNumber(length), {
      size: 34,
      bold: true,
      shrink: COLUMN - 40,
      unit: length === 1 ? "day" : "days",
    })
    lines.forEach((line, i) => {
      card.text(x, y + 76 + i * 16, line, muted)
    })
  }
  panel(
    0,
    theme.heading,
    "Current recorded streak",
    current.length,
    current.length
      ? [date(current.start), `to ${date(current.end)}`]
      : ["No activity on", date(end)],
  )
  panel(
    1,
    theme.muted,
    "Longest recorded streak",
    longest?.length ?? 0,
    longest ? [date(longest.start), `to ${date(longest.end)}`] : ["No active days"],
  )
  y += 108
  const recent = lastActive
    ? `Most recent active date: ${date(lastActive)}`
    : "No active date in this period"
  card.text(PADDING, y + 11, recent)
  card.text(PADDING, y + 29, "Consecutive UTC days, within the dates shown.", muted)
  y += 33

  const described = (streak) =>
    streak?.length
      ? `${plural(streak.length, "day")}, ${date(streak.start)} to ${date(streak.end)}`
      : "0 days"
  return {
    y,
    description:
      `Current recorded streak: ${described(current)}. ` +
      `Longest recorded streak: ${described(longest)}. ${recent}.`,
  }
}

function drawComparison(card, y, context) {
  const { theme, labels, colours, breakdown } = context
  const muted = { fill: theme.muted }
  const tenths = apportion(breakdown.accounts.map((row) => row.total))
  const lines = breakdown.accounts.map((row, i) => {
    const { account, total, activeDays, share } = row
    const used = card.text(RIGHT, y + 11, formatNumber(total), {
      size: 14,
      bold: true,
      end: true,
      shrink: INNER / 2,
    })
    card.rect(PADDING, y + 1, SWATCH, SWATCH, colours[account], 2)
    card.text(PADDING + SWATCH + 6, y + 11, labels[account], {
      size: 13,
      cut: INNER - SWATCH - used - 16,
    })
    card.rect(PADDING, y + 18, INNER, 8, theme.neutral)
    if (share) card.rect(PADDING, y + 18, INNER * share, 8, colours[account])
    const part = share === null ? "" : ` · ${percentage(share, tenths[i])} of contributions`
    const detail = `${plural(activeDays, "active day")}${part}`
    card.text(PADDING, y + 40, detail, { ...muted, shrink: INNER })
    y += 54
    const inWords = share === null ? "" : `, ${percentage(share, tenths[i])}`
    return `${labels[account]}: ${plural(total, "contribution")}${inWords}, ${plural(activeDays, "active day")}`
  })
  card.rect(PADDING, y - 2, INNER, 1, theme.neutral)
  const combined = `Combined: ${plural(breakdown.total, "contribution")} · ${plural(breakdown.activeDays, "active day")}`
  card.text(PADDING, y + 17, combined, { bold: true, shrink: INNER })
  y += 21
  return { y, description: `${lines.join("; ")}. ${combined}.` }
}

function drawDistribution(card, y, context) {
  const { theme, labels, colours, breakdown } = context
  const { total, accounts } = breakdown
  const tenths = apportion(accounts.map((row) => row.total))
  const headline = plural(total, "contribution")
  card.text(PADDING, y + 18, headline, { size: 20, bold: true, shrink: INNER })
  y += 30
  card.rect(PADDING, y, INNER, 22, theme.neutral)
  const segments = accounts.map((row) => ({ value: row.total, fill: colours[row.account] }))
  if (total) card.stack(PADDING, y, INNER, 22, segments, total)
  y += 34
  if (!total) {
    card.text(PADDING, y + 10, "No contributions in these dates.", { fill: theme.muted })
    y += 22
  }
  const lines = accounts.map((row, i) => {
    const share = percentage(row.share, tenths[i])
    const used = card.text(RIGHT, y + 10, share, { end: true, bold: true })
    const figure = card.text(RIGHT - Math.max(used, 46) - 12, y + 10, formatNumber(row.total), {
      end: true,
      shrink: INNER / 3,
    })
    card.rect(PADDING, y, SWATCH, SWATCH, colours[row.account], 2)
    card.text(PADDING + SWATCH + 6, y + 10, labels[row.account], {
      cut: INNER - SWATCH - Math.max(used, 46) - figure - 30,
    })
    y += 20
    return `${labels[row.account]}: ${formatNumber(row.total)} (${share})`
  })
  return { y: y - 9, description: `${headline}. ${lines.join("; ")}.` }
}

/** Horizontal bars, one per row, split into the accounts' colours. */
function barRows(card, y, context, rows, labelWidth) {
  const { theme, colours, selected } = context
  const most = Math.max(...rows.map((row) => row.total))
  const widest = Math.max(...rows.map((row) => textWidth(formatNumber(row.total), 12, row.strong)))
  const figure = Math.min(Math.max(widest, 34), 110)
  const width = INNER - labelWidth - figure - 10
  for (const row of rows) {
    const { label, total, byAccount, strong } = row
    card.text(PADDING, y + 11, label, { bold: strong, cut: labelWidth - 4 })
    const segments = byAccount.map((value, side) => ({ value, fill: colours[selected[side]] }))
    card.rect(PADDING + labelWidth, y + 1, width, 12, theme.neutral)
    if (most) card.stack(PADDING + labelWidth, y + 1, width, 12, segments, most)
    card.text(RIGHT, y + 11, formatNumber(total), { end: true, bold: strong, shrink: figure })
    y += 20
  }
  return y
}

/** "GitHub 12, Codeberg 3" for a row, when more than one account is in view. */
const split = ({ labels, selected }, byAccount) =>
  selected.length > 1
    ? ` (${selected.map((account, side) => `${labels[account]} ${formatNumber(byAccount[side])}`).join(", ")})`
    : ""

function drawWeekdays(card, y, context) {
  const { theme, figures } = context
  const busiest = figures.busiestWeekdays
  const rows = figures.weekdays.map((row) => ({
    ...row,
    label: row.name.slice(0, 3),
    strong: busiest.includes(row.name),
  }))
  y = barRows(card, y, context, rows, 42)
  const names = busiest.length > 2 ? busiest.map((name) => name.slice(0, 3)) : busiest
  const summary = !busiest.length
    ? "No contributions in these dates."
    : busiest.length === WEEKDAYS.length
      ? "All seven weekdays have the same total."
      : `Busiest ${busiest.length > 1 ? "weekdays" : "weekday"}: ${names.join(", ")}`
  card.text(PADDING, y + 15, summary, { bold: true, shrink: INNER })
  card.text(PADDING, y + 33, "Totals, not averages per occurrence. UTC.", { fill: theme.muted })
  return {
    y: y + 37,
    description: `${figures.weekdays
      .map((row) => `${row.name} ${formatNumber(row.total)}${split(context, row.byAccount)}`)
      .join("; ")}. ${summary.replace(/\.$/, "")}. Totals over the period.`,
  }
}

function drawMonthly(card, y, context) {
  const { theme, figures } = context
  const rows = figures.months.map((row) => ({
    ...row,
    label: `${month(row.month)}${row.partial ? " (part)" : ""}`,
  }))
  y = barRows(card, y, context, rows, 112)
  if (!figures.total) {
    card.text(PADDING, y + 15, "No contributions in these dates.", { bold: true })
    y += 19
  }
  const partial = rows.some((row) => row.partial)
  if (partial) {
    card.text(PADDING, y + 15, "(part): only some of the month is in these dates.", {
      fill: theme.muted,
    })
    y += 19
  }
  return {
    y,
    description: `${rows
      .map(
        (row) =>
          `${month(row.month)}${row.partial ? `, ${plural(row.observedDays, "day")} of ${row.calendarDays}` : ""}: ` +
          `${formatNumber(row.total)}${split(context, row.byAccount)}`,
      )
      .join("; ")}. Total ${formatNumber(figures.total)}.`,
  }
}

function drawOverlap(card, y, context) {
  const { theme, labels, selected, colours, shared } = context
  const [a, b] = selected
  const muted = { fill: theme.muted }
  const headline = `${plural(shared.either, "active day")} on at least one account`
  card.text(PADDING, y + 18, headline, { size: 18, bold: true, shrink: INNER })
  y += 30
  const groups = [
    { name: `Only ${labels[a]}`, value: shared.onlyA, fill: colours[a] },
    { name: "Both accounts", value: shared.both, fill: theme.multiple },
    { name: `Only ${labels[b]}`, value: shared.onlyB, fill: colours[b] },
    { name: "Neither", value: shared.neither, fill: theme.neutral },
  ]
  card.stack(PADDING, y, INNER, 22, groups, shared.observedDays)
  y += 34
  for (const { name, value, fill } of groups) {
    keyRow(card, y, { swatch: fill, name, value: plural(value, "day"), strong: true })
    y += 20
  }

  const section = (title, rows) => {
    card.rect(PADDING, y + 4, INNER, 1, theme.neutral)
    card.text(PADDING, y + 24, title, { ...muted, shrink: INNER })
    y += 34
    for (const row of rows) {
      keyRow(card, y, row)
      y += 20
    }
  }
  const share = (active, part) =>
    part === null ? plural(active, "day") : `${plural(active, "day")} · ${percentage(part)}`
  const either = formatNumber(shared.either)
  section(shared.either ? `Active days, as a share of the ${either}` : "Active days", [
    { swatch: colours[a], name: labels[a], value: share(shared.activeA, shared.shareA) },
    { swatch: colours[b], name: labels[b], value: share(shared.activeB, shared.shareB) },
  ])
  section("Active days each account adds to the other", [
    { swatch: colours[b], name: labels[b], value: `+${plural(shared.addedByB, "day")}` },
    { swatch: colours[a], name: labels[a], value: `+${plural(shared.addedByA, "day")}` },
  ])
  card.text(PADDING, y + 12, "Calendar days, not separate pieces of work.", muted)
  y += 16

  return {
    y,
    description:
      `Of ${plural(shared.observedDays, "day")}: ${formatNumber(shared.onlyA)} active on ${labels[a]} only, ` +
      `${formatNumber(shared.both)} on both, ${formatNumber(shared.onlyB)} on ${labels[b]} only and ` +
      `${formatNumber(shared.neither)} on neither. ${headline}. ` +
      `${labels[a]} ${share(shared.activeA, shared.shareA)}; ${labels[b]} ${share(shared.activeB, shared.shareB)}. ` +
      `Including ${labels[b]} adds ${plural(shared.addedByB, "active day")} to ${labels[a]}; ` +
      `including ${labels[a]} adds ${plural(shared.addedByA, "active day")} to ${labels[b]}. ` +
      "These count calendar days, not separate pieces of work.",
  }
}

const CARDS = {
  stats: { draw: drawStats, key: true },
  streak: { draw: drawStreak, key: true },
  comparison: { draw: drawComparison },
  distribution: { draw: drawDistribution },
  weekdays: { draw: drawWeekdays, key: true },
  monthly: { draw: drawMonthly, key: true },
  overlap: { draw: drawOverlap },
}

/**
 * @param {ReturnType<typeof import("../public/forge-map-core.js").parseActivity>} data
 * @param {ReturnType<typeof import("./options.js").resolveOptions>} resolved
 * @returns {string} A complete SVG document.
 */
export function drawCard(data, resolved) {
  const { labels, days } = data
  const { type, theme, selected, colours } = resolved
  const { draw, key } = CARDS[type]
  const card = sheet(theme)
  let y = PADDING

  if (resolved.showTitle) {
    card.text(PADDING, y + 15, resolved.title, {
      size: 17,
      bold: true,
      fill: theme.heading,
      cut: INNER,
    })
    y += 28
  }
  const context = { labels, selected, colours, theme }
  if (key) y = accountKey(card, y, context) + 2
  const range = `${date(days[0].date)} – ${date(days.at(-1).date)}`
  card.text(PADDING, y + 10, range, { fill: theme.muted })
  y += 26

  if (type === "comparison" || type === "distribution") {
    context.breakdown = accountBreakdown(days, selected)
  } else if (type === "overlap") context.shared = overlap(days, ...selected)
  else context.figures = statistics(days, selected)

  const drawn = draw(card, y, context)
  const long = (value) => formatDate(value, { dateStyle: "long" })
  return svgDocument({
    width: WIDTH,
    height: Math.ceil(drawn.y + PADDING),
    resolved,
    id: `forgemap-${hash(JSON.stringify([labels, days, resolved]))}`,
    description:
      `${scope(labels, selected)}, ${long(days[0].date)} to ${long(days.at(-1).date)}. ` +
      drawn.description,
    content: card.parts.join(""),
  })
}
