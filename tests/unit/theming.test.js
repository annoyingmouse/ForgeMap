import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFile } from "node:fs/promises"
import test from "node:test"
import { formatTimestamp, NEUTRAL, shade } from "../../public/forge-map-core.js"
import { renderWidget } from "../../renderers/calendar.js"
import { OptionError, TYPES } from "../../renderers/options.js"
import { THEMES } from "../../renderers/themes.js"
import { sample } from "../../scripts/datasets.js"

test("formats a collection time in UTC", () => {
  for (const value of [
    "2026-12-22T11:04:59.999Z",
    "2026-12-22T11:04Z",
    "2026-12-22T11:04:00",
    "2026-12-22 11:04:00",
    "2026-12-22T12:04:00+01:00",
    "2026-12-22T06:04:00-0500",
  ]) {
    assert.equal(formatTimestamp(value), "22 December 2026 at 11:04 UTC", value)
  }
  assert.equal(formatTimestamp("2026-12-31T23:30:00-01:00"), "1 January 2027 at 00:30 UTC")
})

test("gives no time rather than guess one", () => {
  for (const value of [
    undefined,
    "",
    "2026-12-22",
    "December 22, 2026 11:04",
    "2026-13-01T00:00Z",
  ]) {
    assert.equal(formatTimestamp(value), "", String(value))
  }
})

test("formats the same in every time zone", () => {
  const script = `import { formatTimestamp } from "./public/forge-map-core.js"
    console.log(formatTimestamp("2026-12-22T23:45:00"))`
  for (const TZ of ["UTC", "Pacific/Kiritimati", "America/Los_Angeles", "Asia/Kolkata"]) {
    const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
      cwd: new URL("../..", import.meta.url),
      env: { ...process.env, TZ },
      encoding: "utf8",
    })
    assert.equal(output.trim(), "22 December 2026 at 23:45 UTC", TZ)
  }
})

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
const { drmsite } = THEMES

test("drmsite draws every type with its own colours and corners", () => {
  for (const type of TYPES) {
    const options = { type, theme: "drmsite", ...(type === "individual" && { account: 0 }) }
    const svg = renderWidget(sample, options)
    assert.match(svg, /rx="8" fill="#ffffff" stroke="#e2ddd4"/, type)
    assert.ok(svg.includes('fill="#c8a96a"'), type)
    assert.ok(!renderWidget(sample, { ...options, theme: "forgemap" }).includes("#c8a96a"), type)
  }
  assert.match(renderWidget(sample, { theme: "drmsite", radius: 0 }), /rx="0"/)
})

test("drmsite accounts stand out, and quiet days differ from empty ones", () => {
  for (const colour of [...drmsite.palette, drmsite.multiple]) {
    assert.ok(contrast(colour, drmsite.background) >= 4.5, colour)
    const steps = [0, 1, 2, 3, 4].map((n) => shade(colour, n, drmsite))
    assert.equal(steps[0], drmsite.neutral)
    for (let n = 1; n < steps.length; n++) {
      // Each step is visibly darker than the one below, not only a different hue.
      assert.ok(contrast(steps[n], steps[n - 1]) >= 1.2, `${colour} level ${n}`)
    }
  }
  assert.notEqual(drmsite.neutral, NEUTRAL)
})

test("text, heading and muted colours can be replaced", () => {
  for (const type of ["combined", "stats", "overlap"]) {
    const svg = renderWidget(sample, {
      type,
      theme: "drmsite",
      text: "#010101",
      heading: "#020202",
      muted: "#030303",
    })
    for (const colour of ["#010101", "#020202", "#030303"]) {
      assert.ok(svg.includes(`fill="${colour}"`), `${type} ${colour}`)
    }
  }
  assert.equal(THEMES.drmsite.text, "#1e2a38", "the theme itself is unchanged")
})

test("refuses colour overrides that are not six-digit hexadecimal", () => {
  for (const name of ["text", "heading", "muted"]) {
    for (const value of ["red", "#fff", "#12345g", 'x" onload="y', null, 5, ["#123456"]]) {
      assert.throws(() => renderWidget(sample, { [name]: value }), OptionError, `${name} ${value}`)
    }
  }
})

test("documents every property the component reads, and counts them", async () => {
  const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), "utf8")
  const [source, docs] = await Promise.all([read("public/forge-map.js"), read("docs/theming.md")])
  const names = (text) => [...new Set(text.match(/--forge-[a-z]+(-[a-z]+)*/g))].sort()
  const used = names(source).filter((name) => name !== "--forge-account")
  const table = docs.split("\n").filter((line) => line.startsWith("| `--forge-"))
  const listed = names(table.map((line) => line.split("|")[1]).join()).filter(
    (name) => name !== "--forge-account",
  )
  assert.deepEqual(listed, used)
  assert.ok(docs.includes(`There are ${used.length} named properties`), String(used.length))
})
