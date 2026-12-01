/**
 * The About page's record: activities (events) and projects per year, from the founding year to
 * today. The figures come from Core (`GET /v1/statistics`, Core ADR 0039): the platform's events
 * and projects, with historical years entered and corrected in the dashboard. The illustrative
 * sample that stood here is gone.
 */

export interface YearRecord {
  year: number
  /** Activities and events held in the year: a number, `'unknown'` (never shown as zero), or null when not shown. */
  activities: number | 'unknown' | null
  /** Member projects in the year, the same way. */
  projects: number | 'unknown' | null
  /** The current year, still in progress. */
  toDate?: boolean
  /** The year the society was established. */
  founded?: boolean
}
