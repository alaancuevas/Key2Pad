/**
 * Links the app may open in the browser. Kept free of Electron so it can be tested.
 */

const ALLOWED_HOSTS = new Set(['github.com', 'ko-fi.com'])

/** True only for https links to the hosts the app shows: the repository, its issues and sponsors, and Ko-fi. */
export function isAllowedExternalUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && url.username === '' && url.password === '' && url.port === '' && ALLOWED_HOSTS.has(url.hostname)
  } catch {
    return false
  }
}
