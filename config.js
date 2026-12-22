// Turns forgemap.config.json into a validated list of accounts.
import { PALETTE } from "./public/forge-map-core.js"

const SHORTHAND_LABELS = { github: "GitHub", codeberg: "Codeberg" }

function listAccounts(config) {
  if (config?.accounts !== undefined) return config.accounts
  // Shorthand: { "github": "name", "codeberg": "name" }
  return Object.entries(config ?? {}).map(([type, username]) => ({
    type,
    username,
    label: SHORTHAND_LABELS[type],
  }))
}

/**
 * @param {unknown} config
 * @param {string[]} providerNames
 * @returns {{type: string, username: string, label: string, colour: string,
 *   colourSource: "default" | "configured"}[]}
 */
export function resolveAccounts(config, providerNames) {
  const accounts = listAccounts(config)
  if (!Array.isArray(accounts) || !accounts.length) throw Error("No accounts configured")
  const seenAccounts = new Set()
  const seenLabels = new Set()
  return accounts.map((account, i) => {
    const { type, username, label, colour, color } = account ?? {}
    if (!providerNames.includes(type)) throw Error(`Unknown provider: ${type}`)
    if (typeof username !== "string" || !/^[-a-zA-Z0-9_][-.a-zA-Z0-9_]*$/.test(username)) {
      throw Error(`Invalid username for ${type}`)
    }
    const key = `${type}:${username.toLowerCase()}`
    if (seenAccounts.has(key)) throw Error(`Duplicate account: ${type} ${username}`)
    seenAccounts.add(key)

    if (label !== undefined && typeof label !== "string") throw Error("A label must be text")
    const resolvedLabel = label?.trim() || `${type} / ${username}`
    if (seenLabels.has(resolvedLabel.toLowerCase())) {
      throw Error(`Duplicate label: ${resolvedLabel}`)
    }
    seenLabels.add(resolvedLabel.toLowerCase())

    if (color !== undefined) throw Error('Use the spelling "colour"')
    // A regular expression converts its input to text, so check the type first.
    if (colour !== undefined && (typeof colour !== "string" || !/^#[0-9a-f]{6}$/i.test(colour))) {
      throw Error(`Invalid colour for ${resolvedLabel}: use six hexadecimal digits, like #128345`)
    }
    return {
      type,
      username,
      label: resolvedLabel,
      colour: colour ?? PALETTE[i % PALETTE.length],
      colourSource: colour === undefined ? "default" : "configured",
    }
  })
}
