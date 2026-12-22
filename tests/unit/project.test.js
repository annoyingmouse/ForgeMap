import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"

const root = new URL("../../", import.meta.url)
const read = (path) => readFile(new URL(path, root), "utf8")

test("there are no runtime dependencies", async () => {
  const manifest = JSON.parse(await read("package.json"))
  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    assert.equal(manifest[field], undefined, field)
  }
  const folders = ["providers", "public", "renderers"]
  const sources = ["collect.js", "config.js", "merge.js", "render.js", "server.js"]
  for (const folder of folders) {
    const names = await readdir(new URL(folder, root))
    sources.push(...names.filter((n) => n.endsWith(".js")).map((n) => `${folder}/${n}`))
  }
  for (const source of sources) {
    for (const [, from] of (await read(source)).matchAll(/(?:\bfrom|\bimport\()\s*"([^"]+)"/g)) {
      assert.match(from, /^(node:|\.)/, `${source} imports ${from}`)
    }
  }
})

test("the renderers can run anywhere, including a server function", async () => {
  for (const name of await readdir(new URL("renderers", root))) {
    const source = await read(`renderers/${name}`)
    assert.doesNotMatch(
      source,
      /from "node:|\bprocess\.|\bfetch\(|\bdocument\.[a-z]|Date\.now/,
      name,
    )
  }
})
