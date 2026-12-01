import type { Localized } from '@/lib/i18n'

/**
 * Society-wide figures. Data-driven: each entry renders in the strip under the hero (or on the
 * About page) in the same style. NEVER add a figure without a source.
 *
 * - A `count` with a number counts up once as the strip enters the viewport.
 * - A `count` whose value is `null` renders as a labelled placeholder ("Verified figure to come").
 * - `demo: true` marks a demonstration value: it animates, but is tagged "Demo figure" and the
 *   strip states that its figures are not verified.
 * - A `year-range` is shown as written and never animates.
 * - `note` renders as a visible footnote; use it whenever a figure needs qualifying.
 */

export type StatIcon = 'members' | 'visitors' | 'projects' | 'events' | 'leaders'

export type StatValue =
  | { kind: 'count'; value: number | null; /** e.g. '+' for "1,200+" */ suffix?: string }
  | { kind: 'year-range'; from: number; to: number }

export interface SocietyStat {
  id: string
  icon?: StatIcon
  stat: StatValue
  label: Localized
  /** e.g. { en: '2025–26 academic year', ar: 'العام الأكاديمي 2025–2026' }. Shown under the label. */
  reportingPeriod: Localized | null
  /** Where the figure comes from, for editors. Not rendered. */
  source: string | null
  /** A qualification that must stay visible next to the figure. */
  note?: Localized
  /** A demonstration value, not a verified figure: labelled as such wherever it is shown. */
  demo?: boolean
}

/**
 * The home page's and About page's figures come from Core (`GET /v1/statistics`, Core ADR 0039),
 * managed in the dashboard's Statistics Management; the demonstration figures that stood here are
 * gone. Without Core the sections are left out rather than shown with invented numbers.
 */

const HISTORICAL_NOTE: Localized = {
  en: 'As recorded in the society’s own overview. The date these counts were reported is not stated, so they may not be current totals.',
  ar: 'وفق ما ورد في نبذة الجماعة عن نفسها. لم يُذكر تاريخ رصد هذه الأعداد، لذا قد لا تمثّل المجموع الحالي.',
}

/** Facts from the society's own overview (Draft 4), shown on the About page. */
export const SOCIETY_FACTS: SocietyStat[] = [
  {
    id: 'established',
    stat: { kind: 'year-range', from: 2000, to: 2001 },
    label: { en: 'Academic year the society was established', ar: 'العام الأكاديمي لتأسيس الجماعة' },
    reportingPeriod: null,
    source: 'Society overview supplied for Draft 4',
  },
  {
    id: 'societies',
    stat: { kind: 'count', value: 7 },
    label: { en: 'Engineering societies it works with', ar: 'جمعيات هندسية تعمل معها' },
    reportingPeriod: null,
    source: 'Society overview supplied for Draft 4',
  },
  {
    id: 'exhibitions',
    stat: { kind: 'count', value: 6 },
    label: { en: 'Engineering Exhibitions on record', ar: 'معارض هندسية موثّقة' },
    reportingPeriod: null,
    source: 'Society overview supplied for Draft 4 (reporting date unknown)',
    note: HISTORICAL_NOTE,
  },
  {
    id: 'gatherings',
    stat: { kind: 'count', value: 6 },
    label: { en: 'Engineering Gatherings on record', ar: 'ملتقيات هندسية موثّقة' },
    reportingPeriod: null,
    source: 'Society overview supplied for Draft 4 (reporting date unknown)',
    note: HISTORICAL_NOTE,
  },
]
