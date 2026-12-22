import assert from "node:assert/strict"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { CARD_TYPES } from "../../renderers/options.js"
import { CASES } from "../../scripts/datasets.js"
import { buildGallery } from "../../scripts/gallery.js"

const quiet = { log() {} }

async function build(t, data) {
  const folder = await mkdtemp(join(tmpdir(), "forgemap-gallery-"))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const activityPath = join(folder, "activity.json")
  const out = join(folder, "gallery")
  if (data) await writeFile(activityPath, JSON.stringify(data))
  await buildGallery({ activityPath, out, log: quiet })
  return out
}

/** The pictures on a page, as named by the files it points to. */
async function pictures(out, page) {
  const html = await readFile(join(out, page), "utf8")
  const sources = [...html.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1])
  const files = new Set(await readdir(out))
  for (const source of sources) assert.ok(files.has(source), `${page} is missing ${source}`)
  return sources
}

for (const [name, accounts] of [
  ["Single account", 1],
  ["Two accounts", 2],
  ["Three accounts", 3],
]) {
  test(`builds the gallery and profile layouts for ${accounts} of your accounts`, async (t) => {
    const out = await build(t, CASES[name])
    await pictures(out, "index.html")
    const calendar = accounts > 1 ? "diagonal" : "individual"
    const cards = CARD_TYPES.filter((type) => accounts > 1 || type !== "overlap")
    for (const theme of ["radical", "forgemap", "dark", "drmsite"]) {
      const page = `local-${theme}.html`
      assert.deepEqual(
        await pictures(out, page),
        [calendar, ...cards].map((type) => `local-${theme}-${type}.svg`),
      )
      // Pairs of cards share a row, and nothing leaves an empty one.
      const html = await readFile(join(out, page), "utf8")
      const rows = [...html.matchAll(/<p>(.*?)<\/p>/g)].map((m) => m[1].match(/<img /g)?.length)
      assert.deepEqual(rows, accounts > 1 ? [1, 2, 2, 2, 1] : [1, 2, 2, 2])
      // The sample layouts are unaffected by the accounts you have.
      assert.equal((await pictures(out, `profile-${theme}.html`)).length, 8)
    }
  })
}

test("builds without any activity, and links only to pages that exist", async (t) => {
  const out = await build(t)
  const index = await readFile(join(out, "index.html"), "utf8")
  assert.doesNotMatch(index, /local-/)
  const files = new Set(await readdir(out))
  for (const [, page] of index.matchAll(/href="([^"]+\.html)"/g)) assert.ok(files.has(page), page)
})
