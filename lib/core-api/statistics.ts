import type { SocietyStat, StatIcon } from '@/content/stats'
import type { YearRecord } from '@/content/platform/record'

/**
 * Core's published statistics (Core ADR 0039, `GET /v1/statistics`): per page, whether the
 * section shows and its figures in order, and the annual record for the About page's chart.
 * Hidden figures and years are already left out by Core, so nothing here leaves a gap; anything
 * malformed is dropped, never shown half-formed.
 */
export const STATISTIC_KEYS = ['members', 'visitors', 'projects', 'events', 'leaders'] as const
export type StatisticKey = (typeof STATISTIC_KEYS)[number]
export type StatisticItem = { key: StatisticKey; label: { en: string | null; ar: string | null }; value: number }
export type ChartValue = number | 'unknown' | null
export type PublicStatistics = {
  pages: { home: StatisticItem[]; about: StatisticItem[] }
  chart: { foundationYear: number; years: { year: number; events: ChartValue; projects: ChartValue }[] } | null
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const chartValue = (v: unknown): ChartValue | undefined => (v === null || v === 'unknown' ? v : count(v) ? v : undefined)

function items(page: unknown): StatisticItem[] {
  if (!isRecord(page) || page.enabled !== true || !Array.isArray(page.items)) return []
  const seen = new Set<string>()
  return page.items.flatMap((i) => {
    if (!isRecord(i) || !STATISTIC_KEYS.includes(i.key as StatisticKey) || seen.has(i.key as string) || !count(i.value)) return []
    seen.add(i.key as string)
    const label = isRecord(i.label) ? i.label : {}
    return [{ key: i.key as StatisticKey, label: { en: text(label.en), ar: text(label.ar) }, value: i.value }]
  })
}

/** Core's answer (its `data`) → the pages' figures and the chart. Pure, so it is tested. */
export function toPublicStatistics(value: unknown): PublicStatistics | null {
  const data = isRecord(value) && isRecord(value.data) ? value.data : value
  if (!isRecord(data) || !isRecord(data.pages)) return null
  let chart: PublicStatistics['chart'] = null
  if (isRecord(data.chart) && count(data.chart.foundationYear) && Array.isArray(data.chart.years)) {
    const years = data.chart.years.flatMap((y) => {
      if (!isRecord(y) || !count(y.year)) return []
      const events = chartValue(y.events)
      const projects = chartValue(y.projects)
      return events === undefined || projects === undefined ? [] : [{ year: y.year, events, projects }]
    })
    chart = years.length ? { foundationYear: data.chart.foundationYear, years: years.sort((a, b) => a.year - b.year) } : null
  }
  return { pages: { home: items(data.pages.home), about: items(data.pages.about) }, chart }
}

const ICONS: Record<StatisticKey, StatIcon> = {
  members: 'members',
  visitors: 'visitors',
  projects: 'projects',
  events: 'events',
  leaders: 'leaders',
}

/**
 * A page's figures as the stats strip renders them: the dashboard's label when it set one for a
 * language, else the website's own wording in the page's language (`defaults`, which is all the
 * strip shows).
 */
export function statsFor(items: StatisticItem[], defaults: Record<StatisticKey, string>): SocietyStat[] {
  return items.map((i) => ({
    id: i.key,
    icon: ICONS[i.key],
    stat: { kind: 'count', value: i.value },
    label: {
      en: i.label.en ?? defaults[i.key],
      ar: i.label.ar ?? defaults[i.key],
    },
    reportingPeriod: null,
    source: 'Core statistics (GET /v1/statistics)',
  }))
}

/** The chart's years: events are the record's activities; the founding and current years marked. */
export function recordYears(chart: NonNullable<PublicStatistics['chart']>, currentYear: number): YearRecord[] {
  return chart.years.map((y) => ({
    year: y.year,
    activities: y.events,
    projects: y.projects,
    founded: y.year === chart.foundationYear || undefined,
    toDate: y.year === currentYear || undefined,
  }))
}
