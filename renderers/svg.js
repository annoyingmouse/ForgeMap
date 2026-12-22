// Small helpers for writing SVG as text.

// Characters XML cannot hold, and controls that reorder the text around them.
const UNSAFE =
  /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]|[\u{202A}-\u{202E}\u{2066}-\u{2069}]/gu
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }

export const clean = (text) => String(text).replace(UNSAFE, "").replace(/\s+/g, " ")
export const escapeXml = (text) => clean(text).replace(/[&<>"']/g, (c) => ENTITIES[c])

/** An element with escaped attributes. `content` must already be safe markup. */
export function tag(name, attributes = {}, content) {
  const written = Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ` ${key}="${escapeXml(value)}"`)
    .join("")
  return content === undefined ? `<${name}${written}/>` : `<${name}${written}>${content}</${name}>`
}

// Widths in ems. There is no font to measure, so these err on the wide side for
// the system fonts in FONT, which differ from one machine to the next.
function emWidth(character) {
  if (/[ .,:;'|!ijlI·]/.test(character)) return 0.34
  if (/[frt()[\]/\\-]/.test(character)) return 0.45
  if (/[mwMW@%]/.test(character)) return 1
  if (/[A-Z]/.test(character)) return 0.76
  if (/[\u{20}-\u{7E}–]/u.test(character)) return 0.63
  return 1.1
}

export function textWidth(text, size, bold = false) {
  let ems = 0
  for (const character of clean(text)) ems += emWidth(character)
  return ems * size * (bold ? 1.08 : 1)
}

const segmenter = new Intl.Segmenter("en-GB")

/** The text, cut short with an ellipsis if it would be wider than `width`. */
export function fit(text, width, size, bold = false) {
  const whole = clean(text)
  if (textWidth(whole, size, bold) <= width) return whole
  let kept = ""
  for (const { segment } of segmenter.segment(whole)) {
    if (textWidth(`${kept}${segment}…`, size, bold) > width) break
    kept += segment
  }
  return `${kept.trimEnd()}…`
}

export const FONT = "system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"

/** A short, repeatable identifier, so that several inlined widgets do not clash. */
export function hash(text) {
  let value = 0x811c9dc5
  for (const character of text) {
    value = Math.imul(value ^ character.codePointAt(0), 0x01000193) >>> 0
  }
  return value.toString(36)
}

/** Places items left to right, starting a new row when one would not fit. */
export function flow(items, width, gap = 16) {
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
