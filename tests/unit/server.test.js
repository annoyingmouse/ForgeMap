import assert from "node:assert/strict"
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
