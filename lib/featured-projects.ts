import type { ArchiveProject, LinkedProject } from '@/content/projects'
import { routes } from '@/lib/routes'

/**
 * What the Projects section can open right now:
 * - `'off'`: the section isn't enabled or Core isn't configured here, so no links.
 * - `null`: Core couldn't be read just now.
 * - otherwise: the ids of the published records.
 */
export type PublishedRecords = ReadonlySet<string> | null | 'off'

/**
 * Links each fixed homepage project to its page in the Projects section. The homepage keeps its
 * own cards (text, pictures, order); only the link comes from the record. A record that isn't
 * published (unpublished, removed or never created) leaves its card unlinked, and the card says
 * its page is on the way. When Core can't be read the links stay: the project page shows its own
 * error and a retry.
 */
export function linkFeaturedProjects(projects: readonly ArchiveProject[], published: PublishedRecords): LinkedProject[] {
  return projects.map((project) => {
    const record = project.record?.toLowerCase() ?? null
    const open = record !== null && published !== 'off' && (published === null || published.has(record))
    return { ...project, href: open ? routes.project(record) : null }
  })
}
