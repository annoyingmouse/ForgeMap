import assert from "node:assert/strict"
import { mkdir, rm, writeFile } from "node:fs/promises"
import test from "node:test"
import { startServer } from "../../server.js"

test("serves only listed files, and moves on from a busy port", async (t) => {
  const first = await startServer(0)
  const { port } = first.address()
  const second = await startServer(port)
  t.after(() => {
    first.close()
    second.close()
  })
  assert.notEqual(second.address().port, port)
  const get = (path) => fetch(`http://127.0.0.1:${port}${path}`)
  assert.equal((await get("/")).status, 200)
  for (const path of ["/forge-map.js", "/forge-map-core.js"]) {
    assert.match((await get(path)).headers.get("content-type"), /javascript/)
  }
  for (const path of ["/package.json", "/..%2fpackage.json", "/server.js"]) {
    assert.equal((await get(path)).status, 404)
  }
})

test("serves rendered widgets as SVG that cannot run anything", async (t) => {
  const folder = new URL("../../public/widgets/", import.meta.url)
  const file = new URL("server-test.svg", folder)
  await mkdir(folder, { recursive: true })
  await writeFile(file, '<svg xmlns="http://www.w3.org/2000/svg"/>')
  const server = await startServer(0)
  t.after(async () => {
    server.close()
    await rm(file, { force: true })
  })
  const get = (path) => fetch(`http://127.0.0.1:${server.address().port}${path}`)
  const response = await get("/widgets/server-test.svg")
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("content-type"), "image/svg+xml; charset=utf-8")
  assert.match(response.headers.get("content-security-policy"), /default-src 'none'/)
  assert.equal(response.headers.get("x-content-type-options"), "nosniff")
  for (const path of [
    "/widgets/",
    "/widgets/missing.svg",
    "/widgets/..%2factivity.json",
    "/widgets/demo/..%2f..%2findex.html",
    "/widgets/other/server-test.svg",
    "/widgets/Server-Test.svg.tmp",
  ]) {
    assert.equal((await get(path)).status, 404, path)
  }
})
