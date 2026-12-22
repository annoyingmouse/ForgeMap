// Draws a contribution calendar as a standalone SVG document. Pure: it reads
// nothing but its arguments, so a command line or a server function can call it.
import {
  dayShades,
  formatDate,
  formatNumber,
  LEVELS,
  layoutCalendar,
  parseActivity,
  plural,
  shade,
  summarise,
} from "../public/forge-map-core.js"
import { resolveOptions } from "./options.js"
import { escapeXml, FONT, fit, hash, tag, textWidth } from "./svg.js"

/** Sizes in SVG units. */
export const GEOMETRY = { padding: 20, gutter: 30, cell: 11, pitch: 14, radius: 2, weeks: 53 }
const LABEL_WIDTH = 210
const SCALE_LABELS = ["0", "1–2", "3–5", "6–10", "11+"]

const text = (x, y, content, attributes = {}) => tag("text", { x, y, ...attributes }, content)

/**
 * Fills, gathered by colour so that each colour is written once.
 * A split square is one shape with a hard-edged fill running from the bottom left
 * to the top right. Layering a triangle over a square leaves a fringe instead.
 */
function painter() {
  const gradients = new Map()
  const shapes = new Map()
  const split = (upper, lower) => {
    const id = `fm-${upper.slice(1)}-${lower.slice(1)}`
    if (!gradients.has(id)) {
      const stop = (offset, colour) => tag("stop", { offset, "stop-color": colour })
      gradients.set(
        id,
        tag(
          "linearGradient",
          { id, x1: 0, y1: 0, x2: 1, y2: 1 },
          stop(0.48, upper) + stop(0.52, lower),
        ),
      )
    }
    return `url(#${id})`
  }
  const { cell, radius } = GEOMETRY
  return {
    split,
    square(x, y, fill) {
      if (!shapes.has(fill)) shapes.set(fill, [])
      shapes.get(fill).push(tag("rect", { x, y, width: cell, height: cell, rx: radius }))
    },
    definitions: () => (gradients.size ? tag("defs", {}, [...gradients.values()].join("")) : ""),
    squares: () => [...shapes].map(([fill, rects]) => tag("g", { fill }, rects.join(""))).join(""),
  }
}

/** Places items left to right, starting a new row when one would not fit. */
function flow(items, width, gap = 16) {
  let x = 0
  let row = 0
  const placed = items.map((item) => {
    if (x && x + item.width > width) {
      x = 0
      row++
    }
    const place = { ...item, x, row }
    x += item.width + gap
    return place
  })
  return { placed, rows: items.length ? row + 1 : 0, end: x ? x - gap : 0 }
}

/** The account legend and totals: one entry for each account in view. */
function accountItems(labels, totals, options, paint) {
  const { type, selected, colours, theme, showLegend, showTotals } = options
  if (!showLegend && !showTotals) return []
  const items = selected.map((account, side) => {
    const corner = type === "diagonal" ? ["upper left", "lower right"][side] : undefined
    const suffix = `${corner && showLegend ? ` (${corner})` : ""}${
      showTotals ? `: ${formatNumber(totals[account])}` : ""
    }`
    const name = fit(labels[account], LABEL_WIDTH, 12)
    let swatch
    if (showLegend) {
      const colour = colours[account]
      if (!corner) swatch = colour
      else swatch = side ? paint.split(theme.neutral, colour) : paint.split(colour, theme.neutral)
    }
    return { label: `${name}${suffix}`, swatch }
  })
  if (showLegend && type === "combined" && selected.length > 1) {
    items.push({ label: "Multiple accounts", swatch: theme.multiple })
  }
  return items.map((item) => ({
    ...item,
    width: (item.swatch ? GEOMETRY.cell + 6 : 0) + textWidth(item.label, 12),
  }))
}

function scaleItems({ type, selected, colours, theme }) {
  const colour = type === "individual" ? colours[selected[0]] : theme.scale
  return LEVELS.map((_, atLevel) => ({
    label: SCALE_LABELS[atLevel],
    swatch: shade(colour, atLevel, theme),
    width: GEOMETRY.cell + 4 + textWidth(SCALE_LABELS[atLevel], 11),
  }))
}

function describe(labels, days, summary, options) {
  const { type, selected } = options
  const view = { combined: "Combined", individual: "Single account", diagonal: "Diagonal" }[type]
  const long = (date) => formatDate(date, { dateStyle: "long" })
  const accounts = selected.map((account, side) => {
    const corner = type === "diagonal" ? ` (${["upper left", "lower right"][side]})` : ""
    return `${labels[account]}${corner}: ${formatNumber(summary.accountTotals[account])}`
  })
  return (
    `${view} view. ${plural(summary.total, "contribution")} on ` +
    `${plural(summary.activeDays, "active day")} from ${long(days[0].date)} to ` +
    `${long(days.at(-1).date)}. ${accounts.join("; ")}.`
  )
}

/**
 * @param {unknown} activity The contents of activity.json.
 * @param {Record<string, unknown>} [options] See renderers/options.js.
 * @returns {string} A complete SVG document.
 */
export function renderWidget(activity, options = {}) {
  const data = parseActivity(activity)
  const { labels, days } = data
  const resolved = resolveOptions(data, options)
  const { type, theme, selected, colours } = resolved
  const { padding, gutter, cell, pitch } = GEOMETRY
  const layout = layoutCalendar(days)
  const summary = summarise(days, selected)
  const paint = painter()

  const inner = gutter + Math.max(GEOMETRY.weeks, layout.weeks) * pitch - (pitch - cell)
  const width = inner + padding * 2
  const parts = []
  let y = padding

  if (resolved.showTitle) {
    const heading = fit(resolved.title, inner, 17, true)
    parts.push(
      text(padding, y + 15, escapeXml(heading), {
        fill: theme.heading,
        "font-size": 17,
        "font-weight": 700,
      }),
    )
    y += 28
  }

  const figure = (value) => tag("tspan", { "font-weight": 700 }, formatNumber(value))
  const counted = (value, word) => `${figure(value)} ${word}${value === 1 ? "" : "s"}`
  parts.push(
    text(
      padding,
      y + 12,
      `${counted(summary.total, "contribution")} · ${counted(summary.activeDays, "active day")}`,
      { fill: theme.text, "font-size": 13 },
    ),
  )
  const short = (date) => formatDate(date, { dateStyle: "medium" })
  parts.push(
    text(padding + inner, y + 12, `${short(days[0].date)} – ${short(days.at(-1).date)}`, {
      fill: theme.muted,
      "font-size": 11,
      "text-anchor": "end",
    }),
  )
  y += 26

  const left = padding + gutter
  const small = { fill: theme.muted, "font-size": 10 }
  for (const { name, week } of layout.months) {
    parts.push(text(left + week * pitch, y + 9, name, small))
  }
  y += 15
  for (const { name, weekday } of layout.weekdays) {
    parts.push(text(padding, y + weekday * pitch + 9, name, small))
  }
  for (const [i, { week, weekday }] of layout.cells.entries()) {
    const { upper, lower } = dayShades(
      days[i].counts,
      colours,
      selected,
      type === "diagonal",
      theme,
    )
    const fill = lower ? paint.split(upper.fill, lower.fill) : upper.fill
    paint.square(left + week * pitch, y + weekday * pitch, fill)
  }
  y += 7 * pitch - (pitch - cell)

  const accounts = flow(accountItems(labels, summary.accountTotals, resolved, paint), inner)
  const scale = flow(resolved.showLegend ? scaleItems(resolved) : [], inner, 8)
  if (accounts.rows || scale.rows) {
    y += 14
    const item = ({ label, swatch, x }, top, size, colour) => {
      const offset = swatch ? cell + (size === 11 ? 4 : 6) : 0
      if (swatch) paint.square(padding + x, top, swatch)
      parts.push(
        text(padding + x + offset, top + 10, escapeXml(label), {
          fill: colour,
          "font-size": size,
        }),
      )
    }
    for (const entry of accounts.placed) item(entry, y + entry.row * 19, 12, theme.text)
    let rows = accounts.rows
    // The scale sits at the right of the last row, or below it if there is no room.
    const shares = rows && scale.rows === 1 && accounts.end + 24 + scale.end <= inner
    if (scale.rows && !shares) rows++
    const scaleTop = y + (rows - 1) * 19
    for (const entry of scale.placed) {
      item({ ...entry, x: entry.x + inner - scale.end }, scaleTop, 11, theme.muted)
    }
    y += rows * 19 - 19 + cell
  }
  const height = y + padding

  const description = describe(labels, days, summary, resolved)
  // Made from what is drawn, so a new collection with the same counts changes nothing.
  const id = `forgemap-${hash(JSON.stringify([labels, days, resolved]))}`
  const frame = tag("rect", {
    x: 0.5,
    y: 0.5,
    width: width - 1,
    height: height - 1,
    rx: resolved.radius,
    fill: resolved.background,
    stroke: resolved.showBorder ? resolved.border : undefined,
  })
  return `${tag(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width,
      height,
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-labelledby": `${id}-title`,
      "aria-describedby": `${id}-desc`,
      "font-family": FONT,
    },
    [
      tag("title", { id: `${id}-title` }, escapeXml(resolved.title)),
      tag("desc", { id: `${id}-desc` }, escapeXml(description)),
      paint.definitions(),
      frame,
      paint.squares(),
      parts.join(""),
    ].join(""),
  )}\n`
}
