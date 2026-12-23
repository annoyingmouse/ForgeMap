// The retry policy shared by every provider. See docs/publishing.md.

export const ATTEMPTS = 3
const BASE_DELAY = 2_000
const MAX_RETRY_AFTER = 60_000
const STATUSES = [408, 429, 500, 502, 503, 504]

export const isTransientStatus = (status) => STATUSES.includes(status)

/** A redirect or a bad certificate will not mend itself in a few seconds. */
export const isTransientNetworkError = (reason) =>
  !/redirect|CERT|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(reason)

/** A failure worth another attempt. */
export class Transient extends Error {
  constructor(message, { retryAfter, ...options } = {}) {
    super(message, options)
    this.retryAfter = retryAfter
  }
}

/** An answer that is valid but surprising, so it is only believed if it comes twice. */
export class Unconfirmed extends Transient {
  constructor(message, result) {
    super(message)
    this.result = result
  }
}

/** A Retry-After header, in seconds or as a date, as milliseconds from `now`. */
export function parseRetryAfter(value, now) {
  const text = value?.trim()
  if (!text) return undefined
  const ms = /^\d+$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now
  return Number.isNaN(ms) ? undefined : Math.max(ms, 0)
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

/**
 * Runs `attempt` until it succeeds, fails permanently or has had every try.
 * @template T
 * @param {() => Promise<T>} attempt
 * @param {{label: string, log: {warn(message: string): void},
 *   sleep?: (ms: number) => Promise<void>, random?: () => number}} options
 * @returns {Promise<T>}
 */
export async function retry(attempt, { label, log, sleep = wait, random = Math.random }) {
  let unconfirmed = 0
  for (let number = 1; ; number++) {
    try {
      return await attempt()
    } catch (error) {
      if (!(error instanceof Transient)) throw error
      if (error instanceof Unconfirmed) unconfirmed++
      const failure = `${label}: attempt ${number} of ${ATTEMPTS} failed (${error.message})`
      if (number === ATTEMPTS) {
        if (error instanceof Unconfirmed && unconfirmed > 1) {
          log.warn(`${label}: the same answer came ${unconfirmed} times, so it is accepted.`)
          return error.result
        }
        log.warn(`${failure}; no attempts left.`)
        throw error
      }
      if (error.retryAfter > MAX_RETRY_AFTER) {
        const asked = Math.ceil(error.retryAfter / 1000)
        log.warn(`${failure}; asked to wait ${asked} s, which is too long, so giving up.`)
        throw error
      }
      // Doubles each time. The random half stops several clients retrying in step.
      const backoff = BASE_DELAY * 2 ** (number - 1) * (0.5 + random() / 2)
      const delay = Math.max(backoff, error.retryAfter ?? 0)
      log.warn(`${failure}; retrying in ${(delay / 1000).toFixed(1)} s.`)
      await sleep(delay)
    }
  }
}
