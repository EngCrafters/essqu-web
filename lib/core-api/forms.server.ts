import 'server-only'
import { cache } from 'react'
import { coreGetJson } from './client.server'
import { getCoreConfig, type ConfigProblem } from './config.server'
import { CoreApiError, toCoreError, type CoreErrorKind } from './errors'
import { isFormId, parseProjectForms, parsePublicForm, type ProjectFormLink, type PublicForm } from './forms'

/*
 * Registration form reads from Core (ADR 0046), with the site's API key, for the form and project
 * pages. They resolve, never throw. Cached like the event reads (client.server.ts), with a tag per
 * form for on-demand revalidation; the form's state (open, full) is advisory, since Core decides
 * again when a registration is sent.
 */

export const FORMS_TAG = 'core-forms'
export const formTag = (id: string) => `core-form:${id}`

export type FormResult = { status: 'ok'; form: PublicForm } | { status: 'not-found' } | { status: 'unavailable'; reason: CoreErrorKind | ConfigProblem }

/** A published (or closed) form. Drafts, archived forms and unknown ids are all `not-found`. */
export const getCoreForm = cache(async (id: string): Promise<FormResult> => {
  if (!isFormId(id)) return { status: 'not-found' }
  const config = getCoreConfig()
  if (config.mode !== 'core') return { status: 'unavailable', reason: config.problem }
  try {
    const body = await coreGetJson(config, { path: `/forms/${encodeURIComponent(id)}`, route: 'GET /forms/{id}', tags: [FORMS_TAG, formTag(id.toLowerCase())] })
    const form = parsePublicForm(body)
    if (!form || form.id !== id.toLowerCase()) throw new CoreApiError('invalid-response')
    return { status: 'ok', form }
  } catch (error) {
    const kind = toCoreError(error).kind
    return kind === 'not-found' ? { status: 'not-found' } : { status: 'unavailable', reason: kind }
  }
})

/** A published project's forms. Empty when Core has none, or can't be asked (the page still stands). */
export const getCoreProjectForms = cache(async (projectId: string): Promise<ProjectFormLink[]> => {
  if (!isFormId(projectId)) return []
  const config = getCoreConfig()
  if (config.mode !== 'core') return []
  try {
    const body = await coreGetJson(config, { path: `/projects/${encodeURIComponent(projectId)}/forms`, route: 'GET /projects/{id}/forms', tags: [FORMS_TAG] })
    return parseProjectForms(body) ?? []
  } catch {
    return []
  }
})
