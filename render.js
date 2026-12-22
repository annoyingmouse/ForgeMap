// Command line for the SVG widgets. All the drawing is in renderers/.
import { randomUUID } from "node:crypto"
import {
  constants,
  copyFile,
  lstat,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { parseActivity, sampleActivity } from "./public/forge-map-core.js"
import { renderWidget } from "./renderers/calendar.js"
import {
  CALENDAR_TYPES,
  OptionError,
  PAIR_TYPES,
  resolveOptions,
  TYPES,
} from "./renderers/options.js"
import { THEMES } from "./renderers/themes.js"

const fromProject = (path) => fileURLToPath(new URL(path, import.meta.url))
// Demonstration widgets always show the same dates, so that they never change.
export const DEMO_TIME = Date.parse("2026-12-22T12:00:00Z")

export const HELP = `Usage: npm run render -- [options]

  --type <name>           ${CALENDAR_TYPES.join(", ")},
                          ${TYPES.slice(CALENDAR_TYPES.length).join(", ")}
                          (default: combined)
  --theme <name>          ${Object.keys(THEMES).join(", ")} (default: forgemap)
  --account <n|label>     one account, numbered from 0: individual, stats, streak,
                          weekdays, monthly
  --pair <a,b>            two accounts for diagonal or overlap (default: 0,1)
  --accounts <a,b,...>    accounts for comparison or distribution (default: all)
  --all                   every type and theme, narrowed by --type and --theme
  --title <text>          heading
  --no-title --no-border
  --no-legend --no-totals      calendar widgets only
  --background <#rrggbb>  --border <#rrggbb>
  --text <#rrggbb>  --heading <#rrggbb>  --muted <#rrggbb>
  --colour <account=#rrggbb>   repeatable
  --radius <0-24>         corner radius
  --input <file>          default: public/activity.json
  --out <folder>          default: public/widgets
  --output <file.svg>     exact file for a single widget
  --demo                  sample data, written to public/widgets/demo
  --extra                 with --demo, a third sample account
  --help`

const FLAGS = ["all", "demo", "extra", "help", "no-title", "no-border", "no-legend", "no-totals"]
const VALUES = [
  "type",
  "theme",
  "account",
  "pair",
  "accounts",
  "title",
  "background",
  "border",
  "text",
  "heading",
  "muted",
  "radius",
]

function parse(args) {
  const options = Object.fromEntries([
    ...FLAGS.map((name) => [name, { type: "boolean" }]),
    ...[...VALUES, "input", "out", "output"].map((name) => [name, { type: "string" }]),
    ["colour", { type: "string", multiple: true }],
  ])
  return parseArgs({ args, options, allowPositionals: false }).values
}

/** Turns command-line text into renderer options. */
function widgetOptions(values) {
  const options = {}
  const plain = ["type", "theme", "account", "title", "background", "border"]
  for (const name of [...plain, "text", "heading", "muted"]) {
    if (values[name] !== undefined) options[name] = values[name]
  }
  for (const name of ["pair", "accounts"]) {
    if (values[name] !== undefined) options[name] = values[name].split(",").map((p) => p.trim())
  }
  if (values.radius !== undefined) {
    options.radius = values.radius.trim() ? Number(values.radius) : Number.NaN
  }
  for (const part of ["title", "border", "legend", "totals"]) {
    if (values[`no-${part}`]) options[`show${part[0].toUpperCase()}${part.slice(1)}`] = false
  }
  if (values.colour) {
    options.accountColours = Object.fromEntries(
      values.colour.map((entry) => {
        const at = entry.lastIndexOf("=")
        if (at < 1) throw new OptionError("--colour takes account=#rrggbb")
        return [entry.slice(0, at), entry.slice(at + 1)]
      }),
    )
  }
  return options
}

async function readActivity(path) {
  let text
  try {
    text = await readFile(path, "utf8")
  } catch (error) {
    if (error.code !== "ENOENT") throw error
    throw Error(`No activity data at ${path}. Run "npm run collect" first, or use --demo.`)
  }
  try {
    const data = JSON.parse(text)
    parseActivity(data)
    return data
  } catch {
    throw Error(`The activity data at ${path} is not valid. Run "npm run collect" again.`)
  }
}

/** Each widget to draw, as renderer options and a file name. */
function plan(activity, values) {
  const options = widgetOptions(values)
  const parsed = parseActivity(activity)
  const count = parsed.labels.length
  if (!values.all) {
    // Resolving first reports a bad option, and turns labels into numbers for the name.
    const { type, themeName, selected } = resolveOptions(parsed, options)
    const chosen =
      type === "individual" || values.account || values.pair !== undefined || values.accounts
    return [{ options, name: [type, ...(chosen ? selected : []), themeName].join("-") }]
  }
  if ([values.account, values.pair, values.accounts, values.output].some((v) => v !== undefined)) {
    throw new OptionError("--all cannot be combined with --account, --pair, --accounts or --output")
  }
  // One of each type, and one calendar per account; never every pair of accounts.
  const types = options.type
    ? [options.type]
    : TYPES.filter((type) => count > 1 || !PAIR_TYPES.includes(type))
  const themes = options.theme ? [options.theme] : Object.keys(THEMES)
  return types.flatMap((type) => {
    const accounts = type === "individual" ? parsed.labels.map((_, i) => i) : [undefined]
    // The legend switches apply to calendars; cards have no such parts to hide.
    const { showLegend, showTotals, ...rest } = options
    const shared = CALENDAR_TYPES.includes(type) || !TYPES.includes(type) ? options : rest
    return accounts.flatMap((account) =>
      themes.map((theme) => ({
        options: { ...shared, type, theme, ...(account !== undefined && { account }) },
        name: [type, ...(account === undefined ? [] : [account]), theme].join("-"),
      })),
    )
  })
}

/** Some widgets were replaced and could not be put back. */
export class PartialWriteError extends Error {}

/** Whether there is a file to back up. Anything else in the way is refused. */
async function exists(path) {
  let stats
  try {
    stats = await lstat(path)
  } catch (error) {
    if (error.code === "ENOENT") return false
    throw error
  }
  // A link would come back from a backup as an ordinary file.
  if (!stats.isFile()) throw Error(`Cannot replace ${path}: it is not an ordinary file`)
  return true
}

/** Removes working files. Failing to do so does not change the outcome. */
async function discard(paths) {
  for (const path of paths) {
    try {
      await rm(path, { force: true })
    } catch (error) {
      console.warn(`Could not remove the temporary file ${path}: ${error.message}`)
    }
  }
}

/** Puts replaced files back, newest first. Returns the ones that would not go. */
async function rollBack(replaced, move) {
  const stuck = []
  for (const file of replaced.toReversed()) {
    try {
      if (file.backup) await move(file.backup, file.path)
      else await rm(file.path)
    } catch (error) {
      stuck.push({ ...file, reason: error.message })
    }
  }
  return stuck
}

/**
 * Replaces a set of files, or none of them if a filesystem operation fails.
 * Each replacement is a rename, but the set as a whole is not atomic: if the
 * process is stopped part way, some files will be new and some old.
 */
async function replaceAll(widgets, move) {
  const run = `${process.pid}-${randomUUID().slice(0, 8)}`
  const files = widgets.map(({ path, svg }) => ({ path, svg, temporary: `${path}.${run}.tmp` }))
  const keep = new Set()
  try {
    // Everything that can be checked or prepared comes before the first change.
    for (const file of files) {
      await mkdir(dirname(file.path), { recursive: true })
      if (await exists(file.path)) file.backup = `${file.path}.${run}.bak`
    }
    for (const { path, svg, temporary, backup } of files) {
      await writeFile(temporary, svg, { flag: "wx" })
      if (backup) await copyFile(path, backup, constants.COPYFILE_EXCL)
    }
    const replaced = []
    try {
      for (const file of files) {
        await move(file.temporary, file.path)
        replaced.push(file)
      }
    } catch (error) {
      const stuck = await rollBack(replaced, move)
      if (!stuck.length) throw error
      for (const { backup } of stuck) keep.add(backup)
      const lines = stuck.map(({ path, backup, reason }) =>
        backup
          ? `  ${path} is new; the previous version is in ${backup} (${reason})`
          : `  ${path} is new and could not be removed (${reason})`,
      )
      throw new PartialWriteError(
        `${error.message}\nRestoring also failed for these files. Others are unchanged.\n${lines.join("\n")}`,
        { cause: error },
      )
    }
  } finally {
    const working = files.flatMap(({ temporary, backup }) => [temporary, backup])
    await discard(working.filter((path) => path && !keep.has(path)))
  }
}

/** Renders everything before touching any file, then replaces them as one batch. */
export async function render(args = [], io = {}) {
  const values = parse(args)
  if (values.demo && values.input) throw new OptionError("Use --demo or --input, not both")
  if (values.extra && !values.demo) throw new OptionError("--extra needs --demo")
  const activity = values.demo
    ? sampleActivity(values.extra, DEMO_TIME)
    : await readActivity(resolve(values.input ?? fromProject("./public/activity.json")))
  const folder = resolve(
    values.out ?? fromProject(values.demo ? "./public/widgets/demo" : "./public/widgets"),
  )
  const widgets = plan(activity, values).map(({ options, name }) => ({
    path: values.output ? resolve(values.output) : join(folder, `${name}.svg`),
    svg: renderWidget(activity, options),
  }))
  await replaceAll(widgets, io.rename ?? rename)
  return widgets.map(({ path, svg }) => ({ path, bytes: Buffer.byteLength(svg) }))
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2)
  if (args.includes("--help")) console.log(HELP)
  else {
    try {
      for (const { path, bytes } of await render(args)) {
        console.log(`${path} (${(bytes / 1024).toFixed(1)} KB)`)
      }
    } catch (error) {
      const outcome =
        error instanceof PartialWriteError
          ? "Rendering failed and left a mixture of old and new widgets."
          : "Rendering failed; existing widgets are unchanged."
      console.error(`${outcome} ${error.message}`)
      process.exitCode = 1
    }
  }
}
