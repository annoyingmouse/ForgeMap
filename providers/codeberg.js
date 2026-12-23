// Reads Codeberg's public heatmap API (Forgejo). Each entry is a short time
// bucket in Unix seconds, so one day usually has several entries.

/**
 * @param {unknown} entries
 * @returns {{date: string, count: number}[]}
 */
export function parse(entries) {
  if (!Array.isArray(entries)) throw Error("Unrecognised Codeberg response")
  const timestamps = new Set()
  const totals = new Map()
  for (const entry of entries) {
    const { timestamp, contributions } = entry ?? {}
    if (!Number.isInteger(timestamp) || timestamp < 0 || timestamp > 1e10) {
      throw Error("Invalid Codeberg entry: expected a time in Unix seconds")
    }
    if (!Number.isSafeInteger(contributions) || contributions < 0) {
      throw Error("Invalid Codeberg entry: bad contribution count")
    }
    if (timestamps.has(timestamp)) throw Error("Invalid Codeberg entry: repeated time")
    timestamps.add(timestamp)
    const date = new Date(timestamp * 1000).toISOString().slice(0, 10)
    totals.set(date, (totals.get(date) ?? 0) + contributions)
  }
  return [...totals].map(([date, count]) => ({ date, count }))
}

export default {
  // The calendar is sparse: a day with no entry had no visible activity.
  // An empty list is valid, but could also be a passing fault, so it is asked twice.
  confirmEmpty: true,
  async fetchDays(username, { request }) {
    const response = await request(`https://codeberg.org/api/v1/users/${username}/heatmap`)
    return parse(await response.json())
  },
}
