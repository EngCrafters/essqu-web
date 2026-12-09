import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { isImageType } from '@/lib/core-api/images'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const dynamic = 'force-dynamic'

/**
 * A current leader's photo for the leadership tree (Core ADR 0034), from Core, which serves it only
 * while the appointment lasts. The tree names the photo's version, so a versioned answer may be
 * shared for five minutes; a new photo gets a new version.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const base = getRegistrationBaseUrl()
  const version = new URL(request.url).searchParams.get('v')
  if (!base || !UUID.test(id) || (version !== null && !UUID.test(version))) return new Response(null, { status: 404 })
  try {
    const response = await fetch(`${base}/leadership/${id}/photo${version ? `?v=${version}` : ''}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
      redirect: 'error',
      credentials: 'omit',
    })
    if (!response.ok) {
      await response.body?.cancel()
      return new Response(null, { status: response.status === 404 ? 404 : 503, headers: { 'cache-control': 'no-store' } })
    }
    // A JPEG from before Core's image pipeline, or a WebP from it (Core ADR 0044).
    const type = response.headers.get('content-type')
    if (!isImageType(type) || Number(response.headers.get('content-length')) > 3 * 1024 * 1024) {
      await response.body?.cancel()
      return new Response(null, { status: 502 })
    }
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength > 3 * 1024 * 1024) return new Response(null, { status: 502 })
    return new Response(bytes, {
      headers: {
        'content-type': type!,
        'cache-control': version ? 'public, max-age=300, s-maxage=300' : 'public, max-age=0, must-revalidate',
        'x-content-type-options': 'nosniff',
      },
    })
  } catch {
    return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
}
