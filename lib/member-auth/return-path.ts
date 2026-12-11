/** Only known event routes can be a login return. Never honor an arbitrary URL. */
export function safeEventReturn(value: unknown): string | null {
  return typeof value === 'string' && /^\/events\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/attendance)?$/i.test(value) ? value : null
}

/** A registration form's page (Core ADR 0046) or its check-in page (ADR 0047). */
export function safeFormReturn(value: unknown): string | null {
  return typeof value === 'string' && /^\/forms\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/attendance)?$/i.test(value) ? value : null
}

/** Exact member workflow destinations, the project workspace's list and editor included; never an
 *  arbitrary URL or query string. */
const MEMBER_RETURNS = new Set(['/projects/submit', '/projects/submit#my-projects', '/projects/submit#project-editor', '/profile', '/certificates'])

export function safeMemberReturn(value: unknown): string | null {
  return typeof value === 'string' && MEMBER_RETURNS.has(value) ? value : (safeEventReturn(value) ?? safeFormReturn(value))
}
