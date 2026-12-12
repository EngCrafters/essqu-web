import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  acceptFor,
  checkFile,
  fetchOwnRegistration,
  formHeading,
  formOutcomeFor,
  formTitle,
  parseOwnRegistration,
  parseProjectForms,
  parsePublicForm,
  submissionBody,
  submitForm,
  updateOwnAnswers,
  uploadFormFile,
  withdrawOwn,
} from '@/lib/core-api/forms'
import { attendancePath } from '@/lib/core-api/member-events'
import { toFormRegistrations } from '@/lib/core-api/member-profile'
import { parseEvent, parseProblem } from '@/lib/core-api/schemas'
import { safeMemberReturn } from '@/lib/member-auth/return-path'
import { coreEvent, fakeFetch, json, problem } from '../support/core'

// Registration forms (Core ADR 0046) as the website reads, sends and checks them. Synthetic content.

const BASE = 'https://api.essqu.com/v1'
const FORM = '55555555-5555-4555-8555-555555555555'
const EVENT = '11111111-1111-4111-8111-111111111111'
const UPLOAD = '66666666-6666-4666-8666-666666666666'

const publicForm = (over: Record<string, unknown> = {}) => ({
  data: {
    id: FORM,
    title: { en: 'Hackathon', ar: 'هاكاثون' },
    description: { en: 'Build something.', ar: '' },
    context: { kind: 'standalone' },
    status: 'published',
    acceptance: 'manual',
    participation: 'either',
    teamMin: 2,
    teamMax: 4,
    teamMembers: 'anyone',
    audience: 'anyone',
    allowEdit: true,
    allowWithdraw: true,
    confirmation: { en: 'See you there.', ar: 'نراك هناك.' },
    state: { open: true, reason: null, full: false, waitlistAvailable: false, opensAt: null, closesAt: '2030-01-01T10:00:00+00:00', phoneMode: 'optional' },
    version: 3,
    structure: {
      items: [
        { id: 'q_idea000001', type: 'short_text', required: true, label: { en: 'Idea' } },
        { id: 'q_cv00000001', type: 'file', validation: { types: ['pdf'] }, label: { en: 'CV' } },
      ],
    },
    ...over,
  },
})

describe('reading forms', () => {
  it('accepts a published form and keeps only what it renders', () => {
    const form = parsePublicForm(publicForm())
    assert.ok(form)
    assert.equal(form.id, FORM)
    assert.equal(form.participation, 'either')
    assert.deepEqual(form.state.closesAt, '2030-01-01T10:00:00+00:00')
    assert.equal(form.structure.items.length, 2)
    assert.deepEqual(formTitle(form), { en: 'Hackathon', ar: 'هاكاثون' })
  })

  it('reads the activity and the attendance switch, and a Core that sends neither (ADR 0047)', () => {
    const form = parsePublicForm(
      publicForm({ activity: { startsAt: '2030-02-01T10:00:00Z', endsAt: '2030-02-01T12:00:00Z', location: ' Hall B ' }, attendance: true }),
    )
    assert.deepEqual(form?.activity, { startsAt: '2030-02-01T10:00:00Z', endsAt: '2030-02-01T12:00:00Z', location: 'Hall B' })
    assert.equal(form?.attendance, true)
    const older = parsePublicForm(publicForm())
    assert.equal(older?.activity, null)
    assert.equal(older?.attendance, false)
    // Core repeats the start as the end when there is none; a malformed date is left out.
    const single = parsePublicForm(publicForm({ activity: { startsAt: '2030-02-01T10:00:00Z', endsAt: '2030-02-01T10:00:00Z', location: 5 } }))
    assert.deepEqual(single?.activity, { startsAt: '2030-02-01T10:00:00Z', endsAt: null, location: null })
    assert.equal(parsePublicForm(publicForm({ activity: { startsAt: 'soon' } }))?.activity?.startsAt, null)
  })

  it('lists the member’s own form registrations, dropping any malformed one (ADR 0047)', () => {
    const row = {
      formId: FORM,
      title: { en: 'Hackathon', ar: null },
      activity: { startsAt: null, endsAt: null, location: null },
      status: 'pending',
      attended: false,
      checkedInAt: null,
      completedAt: null,
      registeredAt: '2030-01-01T10:00:00Z',
      attendance: true,
    }
    const rows = toFormRegistrations({ registrations: [row, { ...row, formId: '../x' }, { ...row, status: 'withdrawn' }, { ...row, registeredAt: 'x' }, null] })
    assert.equal(rows?.length, 1)
    assert.deepEqual(rows?.[0], { ...row, title: { en: 'Hackathon' } })
    assert.equal(toFormRegistrations({}), null)
  })

  it('checks in at the event’s or the form’s own endpoint, and returns there after signing in', () => {
    assert.equal(attendancePath({ kind: 'event', id: EVENT }), `/me/events/${EVENT}/attendance`)
    assert.equal(attendancePath({ kind: 'form', id: FORM }), `/me/forms/${FORM}/attendance`)
    assert.equal(safeMemberReturn(`/forms/${FORM}/attendance`), `/forms/${FORM}/attendance`)
    for (const bad of [`/forms/${FORM}/attendance?x=1`, `/forms/${FORM}/other`, `//forms/${FORM}/attendance`]) assert.equal(safeMemberReturn(bad), null)
  })

  it('refuses a form it couldn’t render safely', () => {
    assert.equal(parsePublicForm(publicForm({ structure: { items: [{ id: 'bad', type: 'short_text' }] } })), null)
    assert.equal(parsePublicForm(publicForm({ status: 'draft' })), null)
    assert.equal(parsePublicForm(publicForm({ participation: 'team', teamMin: null })), null)
    assert.equal(parsePublicForm(publicForm({ context: { kind: 'event', eventId: 'nope', title: {} } })), null)
    assert.equal(parsePublicForm(publicForm({ state: { open: 'yes' } })), null)
    assert.equal(parsePublicForm(null), null)
  })

  it('reads an event’s and a project’s context; an unpublished project stays anonymous', () => {
    const event = parsePublicForm(
      publicForm({ title: { en: '', ar: '' }, context: { kind: 'event', eventId: EVENT, title: { en: 'Workshop', ar: 'Workshop' }, date: '2030-03-10T12:00:00Z', location: ' Room 1 ' } }),
    )
    assert.ok(event && event.context.kind === 'event')
    assert.equal(event.context.location, 'Room 1')
    // An event's form without its own title is called by the event's.
    assert.deepEqual(formTitle(event), { en: 'Workshop', ar: 'Workshop' })
    const hidden = parsePublicForm(publicForm({ context: { kind: 'project', projectId: null, title: {} } }))
    assert.deepEqual(hidden?.context, { kind: 'project', projectId: null, title: {} })
  })

  it('names the form’s section on the event’s page only when its title adds something (ADR 0053)', () => {
    const context = { kind: 'event' as const, eventId: EVENT, title: { en: 'Sumo Robot', ar: 'سومو روبوت' }, date: '', location: null }
    assert.equal(formHeading({ title: { en: 'Team entry', ar: 'تسجيل الفرق' }, context }, 'ar'), 'تسجيل الفرق')
    assert.equal(formHeading({ title: { en: 'Team entry', ar: '' }, context }, 'ar'), 'Team entry')
    assert.equal(formHeading({ title: { en: ' sumo robot ', ar: '' }, context }, 'en'), '')
    assert.equal(formHeading({ title: {}, context }, 'en'), '')
  })

  it('reads which questions are about teammates and a form its event no longer uses (ADR 0053)', () => {
    const state = { ...publicForm().data.state, open: false, reason: 'method' }
    const form = parsePublicForm(publicForm({ teammateQuestions: ['q_idea000001', 7], state }))
    assert.deepEqual(form?.teammateQuestions, ['q_idea000001'])
    assert.equal(form?.state.open, false)
    assert.equal(form?.state.reason, 'method')
    // An older Core sends no list: the message then has names and emails only.
    assert.deepEqual(parsePublicForm(publicForm())?.teammateQuestions, [])
  })

  it('lists a project’s forms, dropping any malformed one', () => {
    assert.deepEqual(
      parseProjectForms({
        data: [
          { id: FORM, title: { en: 'Join the team' }, status: 'published', open: true, closesAt: null },
          { id: 'x', title: {}, status: 'published', open: true },
        ],
      }),
      [{ id: FORM, title: { en: 'Join the team' }, status: 'published', open: true, closesAt: null }],
    )
    assert.equal(parseProjectForms({ data: 'no' }), null)
  })

  it('reads a member’s own registration with what they may do', () => {
    const own = parseOwnRegistration({
      data: {
        registration: {
          id: 'r1',
          status: 'pending',
          name: 'Member',
          email: 'm@example.test',
          phone: null,
          registeredAt: '2026-12-01T08:00:00Z',
          answers: { q_idea000001: 'Robots', q_cv00000001: UPLOAD, q_bad: { no: 1 } },
          team: { name: 'Bots', members: [{ name: 'Friend', email: 'f@example.test', member: true }] },
          uploads: [{ id: UPLOAD, questionId: 'q_cv00000001', fileName: 'cv.pdf', mediaType: 'application/pdf', byteSize: 10 }],
        },
        structure: publicForm().data.structure,
        canEdit: true,
        canWithdraw: false,
      },
    })
    assert.ok(own)
    assert.deepEqual(own.answers, { q_idea000001: 'Robots', q_cv00000001: UPLOAD })
    assert.equal(own.team?.members[0]?.member, true)
    assert.equal(own.uploads[0]?.fileName, 'cv.pdf')
    assert.equal(own.canEdit, true)
    assert.equal(own.canWithdraw, false)
    assert.ok(own.structure)
    assert.equal(parseOwnRegistration({ data: { registration: { id: 'r1', status: 'unknown' } } }), null)
  })

  it('takes the event’s form reference and the new conflict reason from Core', () => {
    const parsed = parseEvent(coreEvent({ registrationForm: { id: FORM.toUpperCase(), custom: true } }))
    assert.ok(parsed.ok)
    assert.deepEqual(parsed.value.registrationForm, { id: FORM, custom: true })
    // A malformed reference is dropped; the event still parses.
    const plain = parseEvent(coreEvent({ registrationForm: { id: 'x' } }))
    assert.ok(plain.ok)
    assert.equal(plain.value.registrationForm, undefined)
    assert.equal(parseProblem(problem(409, 'conflict', { reason: 'form-required' }))?.reason, 'form-required')
  })

  it('lets sign-in return to a form, and to nothing arbitrary', () => {
    assert.equal(safeMemberReturn(`/forms/${FORM}`), `/forms/${FORM}`)
    assert.equal(safeMemberReturn(`/forms/${FORM}?x=1`), null)
    assert.equal(safeMemberReturn('/forms/../admin'), null)
  })
})

describe('Core’s answers', () => {
  it('maps every outcome', () => {
    assert.deepEqual(formOutcomeFor(201, { data: { status: 'pending', registrationId: 'r' } }, null), { kind: 'done', status: 'pending' })
    assert.deepEqual(formOutcomeFor(201, { data: { status: 'odd' } }, null), { kind: 'unavailable' })
    assert.deepEqual(formOutcomeFor(409, problem(409, 'conflict', { reason: 'already-in-team' }), null), { kind: 'conflict', reason: 'already-in-team' })
    assert.deepEqual(formOutcomeFor(409, problem(409, 'conflict', { reason: 'something-new' }), null), { kind: 'conflict' })
    assert.deepEqual(formOutcomeFor(422, problem(422, 'invalid-fields', { errors: [{ field: 'q_idea000001', code: 'required' }, { field: 1 }] }), null), {
      kind: 'invalid',
      errors: [{ field: 'q_idea000001', code: 'required' }],
    })
    assert.deepEqual(formOutcomeFor(403, problem(403, 'forbidden', { errors: [{ field: 'member', code: 'EMAIL_UNCONFIRMED' }] }), null), {
      kind: 'forbidden',
      code: 'EMAIL_UNCONFIRMED',
    })
    assert.deepEqual(formOutcomeFor(401, problem(401, 'unauthorized'), null), { kind: 'signed-out' })
    assert.deepEqual(formOutcomeFor(404, problem(404, 'not-found'), null), { kind: 'not-found' })
    assert.deepEqual(formOutcomeFor(413, null, null), { kind: 'too-large' })
    assert.deepEqual(formOutcomeFor(429, problem(429, 'rate-limited'), '600'), { kind: 'rate-limited', retryAfterSeconds: 600 })
    assert.deepEqual(formOutcomeFor(429, null, 'soon'), { kind: 'rate-limited', retryAfterSeconds: null })
    assert.deepEqual(formOutcomeFor(503, null, null), { kind: 'unavailable' })
  })

  it('builds the body Core accepts: identity only for guests, the team only for team entries', () => {
    assert.deepEqual(
      submissionBody({
        guest: { name: ' Guest ', email: ' g@example.test ', phone: '+96891234567' },
        waitlist: false,
        participation: 'team',
        chooseParticipation: true,
        answers: { q_idea000001: 'x' },
        team: { name: ' Bots ', members: [{ name: ' Friend ', email: ' f@example.test ' }] },
      }),
      {
        name: 'Guest',
        email: 'g@example.test',
        phone: '+96891234567',
        intent: 'register',
        participation: 'team',
        answers: { q_idea000001: 'x' },
        team: { name: 'Bots', members: [{ name: 'Friend', email: 'f@example.test' }] },
      },
    )
    assert.deepEqual(
      submissionBody({ guest: null, waitlist: true, participation: 'individual', chooseParticipation: false, answers: {}, team: { name: 'ignored', members: [] } }),
      { intent: 'join_waitlist', answers: {} },
    )
  })
})

describe('sending', () => {
  it('posts a guest’s registration without credentials, and a member’s with their token', async () => {
    const guest = fakeFetch(() => json({ data: { status: 'confirmed', registrationId: 'r' } }, 201))
    assert.deepEqual(await submitForm(BASE, FORM, { intent: 'register', answers: {} }, null, guest.impl), { kind: 'done', status: 'confirmed' })
    assert.equal(guest.calls[0]?.url, `${BASE}/forms/${FORM}/registrations`)
    assert.equal(guest.calls[0]?.init.credentials, 'omit')
    assert.equal((guest.calls[0]?.init.headers as Record<string, string>).Authorization, undefined)

    const member = fakeFetch(() => json(problem(409, 'conflict', { reason: 'already-pending' }), 409))
    assert.deepEqual(await submitForm(BASE, FORM, { intent: 'register', answers: {} }, 'token-1', member.impl), { kind: 'conflict', reason: 'already-pending' })
    assert.equal(member.calls[0]?.url, `${BASE}/me/forms/${FORM}/registrations`)
    assert.equal((member.calls[0]?.init.headers as Record<string, string>).Authorization, 'Bearer token-1')

    const offline = fakeFetch(() => {
      throw new TypeError('network')
    })
    assert.deepEqual(await submitForm(BASE, FORM, { intent: 'register', answers: {} }, null, offline.impl), { kind: 'unavailable' })
  })

  it('reads, edits and withdraws the member’s own registration', async () => {
    const none = fakeFetch(() => json(problem(404, 'not-found'), 404))
    assert.deepEqual(await fetchOwnRegistration(BASE, FORM, 't', none.impl), { kind: 'none' })
    const noMember = fakeFetch(() => json(problem(403, 'forbidden', { errors: [{ field: 'member', code: 'MEMBER_REQUIRED' }] }), 403))
    assert.deepEqual(await fetchOwnRegistration(BASE, FORM, 't', noMember.impl), { kind: 'no-member' })

    const edit = fakeFetch(() => json({ data: { status: 'updated' } }))
    assert.deepEqual(await updateOwnAnswers(BASE, FORM, 't', { answers: { q_idea000001: 'y' } }, edit.impl), { kind: 'updated' })
    assert.equal(edit.calls[0]?.init.method, 'PATCH')
    assert.equal(edit.calls[0]?.url, `${BASE}/me/forms/${FORM}/registration`)
    const refused = fakeFetch(() => json(problem(409, 'conflict', { reason: 'edit-not-allowed' }), 409))
    assert.deepEqual(await updateOwnAnswers(BASE, FORM, 't', { answers: {} }, refused.impl), { kind: 'conflict', reason: 'edit-not-allowed' })

    const out = fakeFetch(() => json({ data: { status: 'withdrawn' } }))
    assert.deepEqual(await withdrawOwn(BASE, FORM, 't', out.impl), { kind: 'withdrawn' })
    assert.equal(out.calls[0]?.init.method, 'DELETE')
  })

  it('checks a file before uploading it, and reads Core’s answer to an upload', async () => {
    assert.equal(checkFile({ size: 10, type: 'application/pdf', name: 'cv.pdf' }, ['pdf']), null)
    assert.equal(checkFile({ size: 10, type: '', name: 'photo.JPG' }, ['image']), null)
    assert.equal(checkFile({ size: 10, type: 'image/png', name: 'a.png' }, ['pdf']), 'unsupported_type')
    assert.equal(checkFile({ size: 5 * 1024 * 1024, type: 'application/pdf', name: 'big.pdf' }, undefined), 'too_large')
    assert.equal(checkFile({ size: 0, type: 'application/pdf', name: 'empty.pdf' }, undefined), 'required')
    assert.match(acceptFor(['pdf']), /application\/pdf/)
    assert.doesNotMatch(acceptFor(['pdf']), /image/)

    const file = new File([new Uint8Array([37, 80, 68, 70])], 'cv.pdf', { type: 'application/pdf' })
    const ok = fakeFetch(() => json({ data: { uploadId: UPLOAD, fileName: 'cv.pdf', mediaType: 'application/pdf', byteSize: 4 } }, 201))
    assert.deepEqual(await uploadFormFile(BASE, FORM, 'q_cv00000001', file, null, ok.impl), {
      kind: 'uploaded',
      file: { uploadId: UPLOAD, fileName: 'cv.pdf', mediaType: 'application/pdf', byteSize: 4 },
    })
    assert.equal(ok.calls[0]?.url, `${BASE}/forms/${FORM}/uploads`)
    const body = ok.calls[0]?.init.body as FormData
    assert.equal(body.get('questionId'), 'q_cv00000001')
    assert.ok(body.get('file') instanceof File)

    const fake = fakeFetch(() => json(problem(422, 'invalid-fields', { errors: [{ field: 'file', code: 'unsupported_type' }] }), 422))
    assert.deepEqual(await uploadFormFile(BASE, FORM, 'q_cv00000001', file, 'token', fake.impl), { kind: 'file', code: 'unsupported_type' })
    assert.equal((fake.calls[0]?.init.headers as Record<string, string>).Authorization, 'Bearer token')
    const big = fakeFetch(() => json(problem(413, 'payload-too-large'), 413))
    assert.deepEqual(await uploadFormFile(BASE, FORM, 'q_cv00000001', file, null, big.impl), { kind: 'file', code: 'too_large' })
    const closed = fakeFetch(() => json(problem(409, 'conflict', { reason: 'registration-closed' }), 409))
    assert.deepEqual(await uploadFormFile(BASE, FORM, 'q_cv00000001', file, null, closed.impl), { kind: 'conflict', reason: 'registration-closed' })
  })
})
