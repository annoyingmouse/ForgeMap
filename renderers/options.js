// Validates widget options. Everything here may come from an untrusted caller.
import { PALETTE, selectAccounts } from "../public/forge-map-core.js"
import { THEMES } from "./themes.js"

export const CALENDAR_TYPES = ["combined", "individual", "diagonal"]
export const CARD_TYPES = [
  "stats",
  "streak",
  "comparison",
  "distribution",
  "weekdays",
  "monthly",
  "overlap",
]
export const TYPES = [...CALENDAR_TYPES, ...CARD_TYPES]
/** Types that can show one account, two chosen accounts, or a chosen list. */
export const ACCOUNT_TYPES = ["individual", "stats", "streak", "weekdays", "monthly"]
export const PAIR_TYPES = ["diagonal", "overlap"]
export const LIST_TYPES = ["comparison", "distribution"]

const TITLES = {
  stats: "Contribution statistics",
  streak: "Contribution streaks",
  comparison: "Account comparison",
  distribution: "Contribution distribution",
  weekdays: "Activity by weekday",
  monthly: "Activity by month",
  overlap: "Activity overlap",
}
export const LIMITS = { title: 100, radius: 24, days: 371, accounts: 20 }
export const DEFAULT_TITLE = "Contribution activity"

const NAMES = [
  "type",
  "theme",
  "account",
  "pair",
  "accounts",
  "title",
  "showTitle",
  "showBorder",
  "showLegend",
  "showTotals",
  "background",
  "border",
  "text",
  "heading",
  "muted",
  "accountColours",
  "radius",
]

/** An error in what was asked for, as opposed to a fault in the renderer. */
export class OptionError extends Error {}
const reject = (message) => {
  throw new OptionError(message)
}

/** An object literal or parsed JSON: not a list, a Map or some other value. */
function plainObject(value, message) {
  const prototype = typeof value === "object" && value !== null && Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) reject(message)
  return value
}

// Values are checked for their type before use, because property lookups and
// messages would otherwise convert them: ["radical"] would name a theme.
const shown = (value) => (typeof value === "string" ? value : `a ${typeof value}`)

function colourValue(value, name) {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) {
    reject(`${name} must be a six-digit hexadecimal colour, like #128345`)
  }
  return value.toLowerCase()
}

/** Finds an account by its number (from 0) or its label. */
export function findAccount(labels, identifier) {
  const text = typeof identifier === "number" ? String(identifier) : identifier
  if (typeof text !== "string" || !text) reject("An account is a number from 0 or a label")
  const matches = new Set()
  const number = /^\d+$/.test(text) ? Number(text) : undefined
  if (number !== undefined && number < labels.length) matches.add(number)
  if (typeof identifier === "string") {
    for (const [i, label] of labels.entries()) {
      if (label.toLowerCase() === text.toLowerCase()) matches.add(i)
    }
  }
  if (!matches.size) reject(`No account matches "${text}"; there are ${labels.length}`)
  if (matches.size > 1) reject(`"${text}" matches more than one account; use its number`)
  return [...matches][0]
}

/**
 * Which colour each account has: an override first, then a colour configured for
 * the account, then the theme's. `colourSources` says which stored colours were
 * configured. Older data lacks it, so there a colour equal to the built-in
 * default for its position is taken to be a default.
 */
function accountColours({ labels, colours, colourSources }, theme, overrides = {}) {
  plainObject(overrides, "accountColours maps an account to a colour")
  const result = labels.map((_, i) => {
    const isDefault = colourSources
      ? colourSources[i] === "default"
      : colours[i].toLowerCase() === PALETTE[i % PALETTE.length]
    return isDefault ? theme.palette[i % theme.palette.length] : colours[i].toLowerCase()
  })
  for (const [identifier, value] of Object.entries(overrides)) {
    result[findAccount(labels, identifier)] = colourValue(value, `The colour for ${identifier}`)
  }
  return result
}

function flag(value, name) {
  if (value === undefined) return true
  if (typeof value !== "boolean") reject(`${name} must be true or false`)
  return value
}

/**
 * @param {ReturnType<typeof import("../public/forge-map-core.js").parseActivity>} activity
 * @param {Record<string, unknown>} options
 */
export function resolveOptions(activity, options = {}) {
  plainObject(options, "Options must be an object")
  const unknown = Object.keys(options).find((name) => !NAMES.includes(name))
  if (unknown) reject(`Unknown option: ${unknown}`)
  const { labels, days } = activity
  if (days.length > LIMITS.days) reject(`A widget shows at most ${LIMITS.days} days`)
  if (labels.length > LIMITS.accounts) reject(`A widget shows at most ${LIMITS.accounts} accounts`)

  const { type = "combined", theme: themeName = "forgemap", account, pair, accounts } = options
  if (!TYPES.includes(type)) reject(`Unknown type: ${shown(type)}. Use ${TYPES.join(", ")}`)
  if (typeof themeName !== "string" || !Object.hasOwn(THEMES, themeName)) {
    reject(`Unknown theme: ${shown(themeName)}. Use ${Object.keys(THEMES).join(", ")}`)
  }
  const only = (value, name, types) => {
    if (value !== undefined && !types.includes(type)) {
      reject(`${name} is only for ${types.join(", ")}`)
    }
  }
  only(account, "account", ACCOUNT_TYPES)
  only(pair, "pair", PAIR_TYPES)
  only(accounts, "accounts", LIST_TYPES)
  only(options.showLegend, "showLegend", CALENDAR_TYPES)
  only(options.showTotals, "showTotals", CALENDAR_TYPES)

  let chosenPair = [0, 1]
  // What selectAccounts() is asked for: every account, a pair, or one number.
  let mode = "combined"
  if (account !== undefined) mode = findAccount(labels, account)
  else if (type === "individual") {
    if (labels.length > 1) reject("Choose an account")
    mode = 0
  }
  if (PAIR_TYPES.includes(type)) {
    mode = "diagonal"
    if (labels.length < 2) reject(`The ${type} widget needs two accounts`)
    if (pair !== undefined) {
      if (!Array.isArray(pair) || pair.length !== 2) reject("pair must name two accounts")
      // Array.from visits holes, which map would skip.
      chosenPair = Array.from(pair, (identifier) => findAccount(labels, identifier))
      if (chosenPair[0] === chosenPair[1]) reject("pair must name two different accounts")
    }
  }
  let list
  if (accounts !== undefined) {
    if (!Array.isArray(accounts) || !accounts.length) reject("accounts must list some accounts")
    list = Array.from(accounts, (identifier) => findAccount(labels, identifier))
    if (new Set(list).size !== list.length) reject("accounts names an account twice")
  }

  let theme = THEMES[themeName]
  const { title = TITLES[type] ?? DEFAULT_TITLE, radius = theme.radius ?? 6 } = options
  if (typeof title !== "string" || !title.trim()) reject("title must be some text")
  if ([...title].length > LIMITS.title) reject(`title is limited to ${LIMITS.title} characters`)
  if (!Number.isFinite(radius) || radius < 0 || radius > LIMITS.radius) {
    reject(`radius must be a number from 0 to ${LIMITS.radius}`)
  }

  for (const name of ["text", "heading", "muted"]) {
    if (options[name] !== undefined) theme = { ...theme, [name]: colourValue(options[name], name) }
  }
  const { background = theme.background, border = theme.border } = options
  return {
    type,
    themeName,
    theme,
    selected: list ?? selectAccounts(mode, chosenPair, labels.length),
    title: title.trim(),
    radius,
    showTitle: flag(options.showTitle, "showTitle"),
    showBorder: flag(options.showBorder, "showBorder"),
    showLegend: flag(options.showLegend, "showLegend"),
    showTotals: flag(options.showTotals, "showTotals"),
    background: colourValue(background, "background"),
    border: colourValue(border, "border"),
    colours: accountColours(activity, theme, options.accountColours),
  }
}
