import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

// Besides rendered widgets, only these files are ever served.
const files = new Map([
  ["index.html", "text/html"],
  ["themed.html", "text/html"],
  ["forge-map.js", "text/javascript"],
  ["forge-map-core.js", "text/javascript"],
  ["activity.json", "application/json"],
])

// Rendered widgets. The pattern allows no dots or separators that could leave the folder.
const widget = /^widgets\/(demo\/)?[a-z0-9-]+\.svg$/

// Stops a served SVG from running scripts or loading anything, whatever it contains.
const svgHeaders = {
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
  "X-Content-Type-Options": "nosniff",
}

async function serve(request, response) {
  const file = new URL(request.url, "http://localhost").pathname.slice(1) || "index.html"
  const isWidget = widget.test(file)
  const type = isWidget ? "image/svg+xml" : files.get(file)
  try {
    if (!type) throw Error("Not served")
    const body = await readFile(new URL(`./public/${file}`, import.meta.url))
    response
      .writeHead(200, { "Content-Type": `${type}; charset=utf-8`, ...(isWidget && svgHeaders) })
      .end(body)
  } catch {
    response.writeHead(404).end()
  }
}

/** Listens on the given port, or the next free one. */
export function startServer(port = 8080) {
  const server = createServer(serve)
  return new Promise((done, fail) => {
    server.on("error", (error) => {
      if (error.code !== "EADDRINUSE" || port >= 65_535) fail(error)
      else server.listen(++port, "127.0.0.1")
    })
    server.once("listening", () => done(server))
    server.listen(port, "127.0.0.1")
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const server = await startServer(Number(process.env.PORT ?? 8080))
  console.log(`http://127.0.0.1:${server.address().port}`)
}
