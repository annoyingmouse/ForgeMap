// The outer document that every widget shares: size, name, description and frame.
import { escapeXml, FONT, tag } from "./svg.js"

/**
 * @param {{width: number, height: number, id: string, description: string,
 *   resolved: {title: string, radius: number, background: string, border: string,
 *   showBorder: boolean, theme: {rule?: string}}, definitions?: string, content: string}} parts
 *   `definitions` and `content` must already be safe markup.
 */
export function svgDocument({
  width,
  height,
  id,
  description,
  resolved,
  definitions = "",
  content,
}) {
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
      definitions,
      frame,
      // A theme's decorative bar, in the empty margin above the heading.
      resolved.theme.rule
        ? tag("rect", { x: 20, y: 8, width: 40, height: 3, rx: 1.5, fill: resolved.theme.rule })
        : "",
      content,
    ].join(""),
  )}\n`
}
