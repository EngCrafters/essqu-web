import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ScrollReveals } from '@/components/motion/ScrollReveals'
import { ProjectsHero } from '@/components/pages/projects/ProjectsHero'
import { ProjectsLab } from '@/components/pages/projects/ProjectsLab'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { PageSkeleton } from '@/components/platform/PageSkeleton'
import { getPublishedProjects } from '@/lib/core-api/projects.server'
import { gatePage } from '@/lib/page-gate'
import { getI18n } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  if (gatePage('projects') === 'coming-soon')
    return { title: t.platform.comingSoon.metaTitle(t.platform.comingSoon.modules.projects.name), description: t.platform.comingSoon.modules.projects.note }
  return { title: t.platform.projectsPage.metaTitle, description: t.platform.projectsPage.metaDescription }
}

type Search = Promise<{ state?: string }>

export default function ProjectsPage({ searchParams }: { searchParams: Search }) {
  if (gatePage('projects') === 'coming-soon') return <ComingSoon module="projects" />
  return (
    <>
      {/* The hero is sent at once; the catalogue follows when Core has answered. */}
      <ProjectsHero />
      <Suspense fallback={<PageSkeleton />}>
        <Catalogue searchParams={searchParams} />
      </Suspense>
      <ScrollReveals />
    </>
  )
}

async function Catalogue({ searchParams }: { searchParams: Search }) {
  const [{ state }, projects] = await Promise.all([searchParams, getPublishedProjects()])
  return <ProjectsLab projects={projects ?? []} state={projects === null ? 'error' : state} />
}
