import { readFile } from "node:fs/promises"
import { test as base, expect } from "@playwright/test"

const source = (name) => readFile(new URL(`../../public/${name}`, import.meta.url), "utf8")

/** Ten consecutive weeks of data with the same counts every day. */
export function activity(labels = ["One", "Two", "Three"], counts = [2, 3, 7], length = 70) {
  const end = Date.parse("2026-12-22")
  return {
    labels,
    days: Array.from({ length }, (_, i) => ({
      date: new Date(end - (length - 1 - i) * 86_400_000).toISOString().slice(0, 10),
      counts: [...counts],
    })),
  }
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.route("**/*", async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path === "/") {
        return route.fulfill({ contentType: "text/html", body: await source("index.html") })
      }
      if (path === "/themed.html") {
        return route.fulfill({ contentType: "text/html", body: await source("themed.html") })
      }
      if (path === "/forge-map.js" || path === "/forge-map-core.js") {
        return route.fulfill({ contentType: "text/javascript", body: await source(path.slice(1)) })
      }
      if (path === "/blank") {
        return route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><html lang="en-GB"><title>Test</title><main><h1>Test</h1></main><script type="module" src="/forge-map.js"></script>',
        })
      }
      return route.fulfill({ status: 404 })
    })
    await use(page)
    expect(errors).toEqual([])
  },
})

/** Adds a <forge-map> with these attributes to an otherwise empty page. */
export async function mount(page, attributes) {
  await page.goto("/blank")
  await page.evaluate(async (attributes) => {
    await customElements.whenDefined("forge-map")
    const map = document.createElement("forge-map")
    for (const [name, value] of Object.entries(attributes)) map.setAttribute(name, value)
    document.querySelector("main").append(map)
  }, attributes)
  return page.locator("forge-map")
}

/** Serves activity JSON at /name.json and counts the requests. */
export async function serveData(page, name, data) {
  const requests = { count: 0 }
  await page.route(`**/${name}.json`, (route) => {
    requests.count++
    const body = typeof data === "string" ? data : JSON.stringify(data)
    return route.fulfill({ contentType: "application/json", body })
  })
  return requests
}

export { expect }
