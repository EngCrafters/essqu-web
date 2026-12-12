/*
 * Registration that happens away from this site (Core ADR 0053): another platform's form, or email.
 * Core checks the link and the address before storing them; this side checks them again before a
 * visitor can follow one, and says where a link leads. Pure and isomorphic: no I/O.
 */

const HOST = String.raw`([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})`
const URL_RULE = new RegExp(String.raw`^https?://${HOST}(:[0-9]{1,5})?([/?#][\]a-z0-9._~:/?#[@!$&'()*+,;=%-]*)?$`, 'i')
const EMAIL_RULE = new RegExp(String.raw`^[a-z0-9_%+'-]+(\.[a-z0-9_%+'-]+)*@${HOST}$`, 'i')

/** An absolute web address with a real host name, and no name or password in it. */
export function isRegistrationUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000 || !URL_RULE.test(value)) return false
  try {
    const { protocol, username, password } = new URL(value)
    return (protocol === 'https:' || protocol === 'http:') && !username && !password
  } catch {
    return false
  }
}

export const isRegistrationEmail = (value: unknown): value is string => typeof value === 'string' && value.length <= 254 && EMAIL_RULE.test(value)

const PLATFORMS: [name: string, hosts: RegExp, path?: RegExp][] = [
  ['Google Forms', /^forms\.gle$/],
  ['Google Forms', /^docs\.google\.com$/, /^\/forms\//],
  ['Microsoft Forms', /^(forms\.(office|microsoft|osi\.office365)\.com|forms\.cloud\.microsoft)$/],
  ['Typeform', /(^|\.)typeform\.com$/],
  ['Jotform', /(^|\.)jotform\.com$/],
  ['Eventbrite', /(^|\.)eventbrite\.(com|[a-z]{2}|co\.[a-z]{2})$/],
]

/** Where a link leads, as people know it: the platform's name, otherwise the site's address. */
export function registrationSite(url: string) {
  const { hostname, pathname } = new URL(url)
  const host = hostname.replace(/^www\./, '')
  return PLATFORMS.find(([, hosts, path]) => hosts.test(host) && (!path || path.test(pathname)))?.[0] ?? host
}

/** Opens the visitor's email application with the subject filled in. */
export function mailtoHref(email: string, subject: string) {
  const at = email.lastIndexOf('@')
  return `mailto:${encodeURIComponent(email.slice(0, at))}@${email.slice(at + 1)}?subject=${encodeURIComponent(subject)}`
}
