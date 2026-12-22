import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"
import { sampleActivity } from "../../public/forge-map-core.js"
import { DEMO_TIME } from "../../render.js"
import { renderWidget } from "../../renderers/calendar.js"

const folder = new URL("../../docs/widgets/", import.meta.url)

test("the committed examples are what the renderer draws from sample data", async () => {
  const names = await readdir(folder)
  assert.equal(names.length, 11)
  for (const name of names) {
    const [, type, account, theme] = name.match(/^([a-z]+?)(?:-(\d))?-([a-z]+)\.svg$/)
    const options = { type, theme, ...(account && { account: Number(account) }) }
    const expected = renderWidget(sampleActivity(false, DEMO_TIME), options)
    assert.equal(await readFile(new URL(name, folder), "utf8"), expected, name)
  }
})
