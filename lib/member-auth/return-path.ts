/** Only known event routes can be a login return. Never honor an arbitrary URL. */
export function safeEventReturn(value: unknown): string | null {
  return typeof value === 'string' && /^\/events\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/attendance)?$/i.test(value) ? value : null
}

/** A registration form's page (Core ADR 0046) or its check-in page (ADR 0047). */
export function safeFormReturn(value: unknown): string | null {
  return typeof value === 'string' && /^\/forms\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/attendance)?$/i.test(value) ? value : null
}

/** Exact member workflow destinations; never an arbitrary URL or query string. */
export function safeMemberReturn(value: unknown): string | null {
  return value === '/projects/submit' || value === '/profile' || value === '/certificates' ? value : (safeEventReturn(value) ?? safeFormReturn(value))
}
