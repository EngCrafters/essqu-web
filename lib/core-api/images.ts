/*
 * Images from Core's image pipeline (Core ADR 0044). Profile photos, event covers and project images
 * are stored as WebP; event covers and project images also have a card copy (600 px on the longest
 * side) and a thumbnail (300 px), asked for with `?size=card` or `?size=thumb`. Images stored before
 * the pipeline are JPEG or PNG and have no copies: Core answers every size with the image itself.
 */

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type ImageType = (typeof IMAGE_TYPES)[number]

export const isImageType = (type: string | null): type is ImageType => (IMAGE_TYPES as readonly string[]).includes(type ?? '')

export type ImageSize = 'card' | 'thumb'

/** A proxy's `?size=`, passed on to Core only when it names a copy. */
export const imageSize = (value: string | null): ImageSize | null => (value === 'card' || value === 'thumb' ? value : null)

export const withSize = (src: string, size: ImageSize) => `${src}${src.includes('?') ? '&' : '?'}size=${size}`

/** The copies by width, so a browser downloads the smallest that fills its slot. */
export const imageSrcSet = (src: string, largest: number) => `${withSize(src, 'thumb')} 300w, ${withSize(src, 'card')} 600w, ${src} ${largest}w`

/** The longest side of the stored image, per kind (Core's profiles). */
export const STORED_LONGEST = { event: 1600, project: 1920 } as const
