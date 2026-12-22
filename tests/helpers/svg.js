// Reads back what the renderer drew, for both the unit and browser tests.
import { GEOMETRY } from "../../renderers/calendar.js"

/** Every square as { x, y, fill }, where fill is a colour or [upper, lower]. */
export function squares(svg) {
  const gradients = new Map()
  for (const [, id, body] of svg.matchAll(
    /<linearGradient id="([^"]+)"[^>]*>(.*?)<\/linearGradient>/g,
  )) {
    gradients.set(
      `url(#${id})`,
      [...body.matchAll(/stop-color="([^"]+)"/g)].map((m) => m[1]),
    )
  }
  return [...svg.matchAll(/<g fill="([^"]+)">(.*?)<\/g>/g)].flatMap(([, fill, rects]) =>
    [...rects.matchAll(/<rect x="([\d.]+)" y="([\d.]+)"/g)].map(([, x, y]) => ({
      x: Number(x),
      y: Number(y),
      fill: gradients.get(fill) ?? fill,
    })),
  )
}

/** The calendar's squares, in date order. Legend squares lie below them. */
export function days(svg, count = 365) {
  const all = squares(svg)
  const top = Math.min(...all.map((s) => s.y))
  return all
    .filter((s) => s.y < top + 7 * GEOMETRY.pitch)
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .slice(0, count)
}

export const textContent = (svg) =>
  [...svg.matchAll(/<text [^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""))

/** A small strictness check: balanced tags, quoted attributes, no stray ampersands. */
export function assertWellFormed(svg) {
  const stack = []
  const token = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>|([^<]+)/gy
  let end = 0
  for (let match = token.exec(svg); match; match = token.exec(svg)) {
    end = token.lastIndex
    const [, closing, name, attributes, selfClosing, text] = match
    const content = text ?? attributes ?? ""
    if (/&(?!(amp|lt|gt|quot|#39);)/.test(content)) throw Error(`Stray ampersand: ${content}`)
    if (text !== undefined) continue
    if (closing) {
      if (stack.pop() !== name) throw Error(`Unexpected </${name}>`)
    } else if (!selfClosing) stack.push(name)
  }
  if (end !== svg.length) throw Error(`Not well formed at: ${svg.slice(end, end + 80)}`)
  if (stack.length) throw Error(`Unclosed: ${stack}`)
}
