import { readFile, rename, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { resolveAccounts } from "./config.js"
import { combine, dateWindow } from "./merge.js"
import codeberg from "./providers/codeberg.js"
import github from "./providers/github.js"
import { parseActivity } from "./public/forge-map-core.js"

// To add a provider, write a module in providers/ and register it here.
const providers = { github, codeberg }

// Resolved from this file so that cron and Task Scheduler can run it from anywhere.
const fromProject = (path) => fileURLToPath(new URL(path, import.meta.url))

export async function collect({
  configPath = fromProject("./forgemap.config.json"),
  outputPath = fromProject("./public/activity.json"),
  fetch = globalThis.fetch,
  now = Date.now(),
  timeout = 20_000,
  log = console,
  build = combine,
} = {}) {
  const config = JSON.parse(await readFile(configPath, "utf8"))
  const accounts = resolveAccounts(config, Object.keys(providers))

  async function request(url) {
    const { hostname } = new URL(url)
    let response
    try {
      response = await fetch(url, {
        credentials: "omit",
        headers: { "Accept-Language": "en-US" },
        redirect: "error",
        signal: AbortSignal.timeout(timeout),
      })
    } catch (error) {
      // fetch says only "fetch failed"; the reason is in its cause.
      const reason = error.cause?.code ?? error.cause?.message ?? error.message
      throw Error(`Could not reach ${hostname}: ${reason}`, { cause: error })
    }
    if (!response.ok) throw Error(`${hostname} returned ${response.status}`)
    return response
  }

  const dates = dateWindow(now)
  const series = []
  for (const { type, username, label } of accounts) {
    const days = await providers[type].fetchDays(username, { request, dates })
    if (!days.some((day) => day.count && dates.includes(day.date))) {
      log.warn(`${label}: no public activity found. Check the profile if you expected some.`)
    }
    series.push(days)
  }

  // Check exactly what will be written, using the same rules as the component.
  const report = JSON.stringify(build(accounts, series, now))
  parseActivity(JSON.parse(report))

  // Nothing is written until every account has succeeded and the report is valid.
  const temporaryPath = `${outputPath}.${process.pid}.tmp`
  try {
    await writeFile(temporaryPath, report)
    await rename(temporaryPath, outputPath)
  } finally {
    await rm(temporaryPath, { force: true })
  }
  return outputPath
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    console.log("Updated", await collect())
  } catch (error) {
    console.error(`Collection failed; the previous data is unchanged. ${error.message}`)
    process.exitCode = 1
  }
}
