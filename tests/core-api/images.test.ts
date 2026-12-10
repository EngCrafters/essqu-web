import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { toEventView, toHomeEvent } from '@/lib/core-api/adapter'
import { describeReport, toReport, uploadProblem, MAX_UPLOAD_BYTES } from '@/lib/core-api/image-upload'
import { imageSize, imageSrcSet, isImageType, withSize } from '@/lib/core-api/images'
import { parseEvent } from '@/lib/core-api/schemas'
import { coreEvent, IDS } from '../support/core'

// Images from Core's image pipeline (Core ADR 0044): WebP, with card and thumbnail copies that lists
// use instead of the full image. Images stored before it are JPEG or PNG and are shown as they are.

const event = (coverImageUrl: string) => {
  const parsed = parseEvent({ ...coreEvent(), coverImageUrl })
  if (!parsed.ok) throw new Error('Invalid fixture')
  return parsed.value
}

describe('images from Core', () => {
  it('accepts JPEG, PNG and WebP, and passes on only the two copy sizes', () => {
    assert.deepEqual(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', null].map(isImageType), [true, true, true, false, false, false])
    assert.deepEqual(['card', 'thumb', 'main', 'huge', null].map(imageSize), ['card', 'thumb', null, null, null])
    assert.equal(withSize('/media/events/x?v=1.webp', 'card'), '/media/events/x?v=1.webp&size=card')
    assert.equal(
      imageSrcSet('/media/projects/a/b', 1920),
      '/media/projects/a/b?size=thumb 300w, /media/projects/a/b?size=card 600w, /media/projects/a/b 1920w',
    )
  })

  it('offers an optimized event cover by width, and leaves an older cover to the site', () => {
    const webp = event(`/v1/events/${IDS.open}/image?v=11111111-1111-4111-8111-111111111111.webp`)
    const view = toEventView(webp).image!
    assert.equal(view.src, `/media/events/${IDS.open}?v=11111111-1111-4111-8111-111111111111.webp`)
    assert.equal(view.srcSet, imageSrcSet(view.src, 1600))
    assert.equal(toHomeEvent(webp).image!.srcSet, view.srcSet)
    const jpg = event(`/v1/events/${IDS.open}/image?v=11111111-1111-4111-8111-111111111111.jpg`)
    assert.equal(toEventView(jpg).image!.srcSet, undefined)
    assert.equal(parseEvent({ ...coreEvent(), coverImageUrl: `/v1/events/${IDS.open}/image?v=x.gif` }).ok, false)
  })

  it('checks an upload before it is sent, and reads only a well-formed report back', () => {
    assert.equal(uploadProblem({ type: 'image/webp', size: MAX_UPLOAD_BYTES }), null)
    assert.equal(uploadProblem({ type: 'image/jpeg', size: MAX_UPLOAD_BYTES + 1 }), 'invalid')
    assert.equal(uploadProblem({ type: 'image/heic', size: 1024 }), 'invalid')
    assert.equal(uploadProblem({ type: 'image/png', size: 0 }), 'invalid')
    const report = { source: { width: 4032, height: 3024, bytes: 7_130_000 }, stored: { width: 1920, height: 1440, bytes: 759_000 } }
    assert.deepEqual(toReport(report), report)
    for (const bad of [null, {}, { source: report.source }, { ...report, stored: { width: 0, height: 1, bytes: 1 } }, 'report'])
      assert.equal(toReport(bad), null)
    assert.equal(describeReport(report), '4032 × 3024 → 1920 × 1440 · 6.8 MB → 741 KB')
  })
})
