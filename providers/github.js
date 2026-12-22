// Reads the public contributions fragment shown on a GitHub profile.
// A colour level is never a count: counts come only from the tooltip or label text.

function attribute(tag, name) {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1]
}

function tooltipsById(html) {
  const tooltips = new Map()
  for (const [, tag, body] of html.matchAll(/(<tool-tip\b[^>]*>)([\s\S]*?)<\/tool-tip>/gi)) {
    const id = attribute(tag, "for")
    const text = body
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;|&#160;/g, " ")
      .trim()
    if (!id) continue
    if (tooltips.has(id)) throw Error(`Repeated GitHub tooltip for ${id}`)
    tooltips.set(id, text)
  }
  return tooltips
}

/**
 * @param {string} html
 * @returns {{date: string, count: number}[]}
 */
export function parse(html) {
  const tooltips = tooltipsById(html)
  const days = []
  for (const [tag] of html.matchAll(/<(?:td|rect)\b[^>]*>/gi)) {
    const date = attribute(tag, "data-date")
    if (!date) continue
    const label = tooltips.get(attribute(tag, "id")) ?? attribute(tag, "aria-label") ?? ""
    const match = label.match(/^(No|\d{1,3}(?:,\d{3})+|\d+)\s+contributions?\b/i)
    if (!match) throw Error(`Unrecognised GitHub count for ${date}`)
    const count = /^no$/i.test(match[1]) ? 0 : Number(match[1].replaceAll(",", ""))
    days.push({ date, count })
  }
  if (!days.length) throw Error("No public GitHub calendar found")
  return days
}

export default {
  async fetchDays(username, { request, dates }) {
    const response = await request(`https://github.com/users/${username}/contributions`)
    const days = parse(await response.text())
    // GitHub publishes every day, so a gap means a partial or changed response.
    const found = new Set(days.map((day) => day.date))
    const missing = dates.find((date) => !found.has(date))
    if (missing) throw Error(`Incomplete GitHub calendar: ${missing} is missing`)
    return days
  },
}
