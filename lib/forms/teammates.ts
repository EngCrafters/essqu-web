import { localized, PARTICIPATION_QUESTION, type Item, type Language, type Structure, type Text } from './rules'

/*
 * The text a team leader copies: what to collect from teammates, with blank lines to fill in (Core
 * ADR 0053). Core says which of the form's questions are about teammates (`teammateQuestions`); the
 * wording, order and choices come from the form itself, so every event gets its own text. Labels
 * only, in one language; never an answer or anything about a person. Plain text, so it reads the
 * same in WhatsApp, an SMS or an email.
 *
 * Core's dashboard previews the same text (its lib/forms/teammates.ts). Both repositories test the
 * same example (tests/fixtures/teammate-message.json): change the two together.
 */

/** The fixed words, from the registration-forms dictionary. */
export type TeammateWords = {
  title: (name: string) => string
  intro: string
  size: (min: number, max: number) => string
  each: string
  name: string
  email: string
  memberEmail: string
  other: string
  optional: string
  ifAsked: string
  file: string
  choose: (list: string) => string
  comma: string
  semicolon: string
}

/** The longest description text that still reads as the heading of the questions after it. */
const HEADING_MAX = 120
/** Choices are listed when they are few enough to answer in a message. */
const OPTIONS_LISTED = 8
/** Help text that still reads as part of a label ("SQU ID"). */
const HINT_MAX = 60
const trimLabel = (text: string) => text.trim().replace(/[\s:：*]+$/, '')

/** The heading a section or a short description block gives the questions after it. */
function headingOf(item: Item): Text | null {
  if (localized(item.label, 'en')) return item.label ?? null
  if (item.type === 'section') return null
  const lines = [item.help?.en ?? '', item.help?.ar ?? ''].map((t) => t.trim())
  if (lines.every((t) => !t)) return null
  return lines.every((t) => t.length <= HEADING_MAX && !t.includes('\n')) ? { en: lines[0], ar: lines[1] } : null
}

/** Shown only when another answer calls for it (how they take part doesn't count: they are a team). */
const isConditional = (item: Item) => Boolean(item.condition && item.condition.question !== PARTICIPATION_QUESTION)

export function teammateText({
  title,
  structure,
  questions,
  teamMembers,
  teamMin,
  teamMax,
  language,
  words: w,
}: {
  title: string
  structure: Structure
  questions: readonly string[]
  teamMembers: 'anyone' | 'members'
  teamMin: number | null
  teamMax: number | null
  language: Language
  words: TeammateWords
}): string {
  const wanted = new Set(questions)
  type Line = { label: string; notes: string[]; optional: boolean }
  const groups: { heading: string; lines: Line[] }[] = []
  let heading: Text | null = null
  let sectionAsks = false
  for (const item of structure.items) {
    if (item.type === 'section') {
      heading = headingOf(item)
      sectionAsks = isConditional(item)
      continue
    }
    if (item.type === 'description') {
      heading = headingOf(item) ?? heading
      continue
    }
    const label = trimLabel(localized(item.label, language))
    if (!wanted.has(item.id) || !label) continue
    const under = trimLabel(localized(heading ?? undefined, language)) || w.other
    if (groups.at(-1)?.heading !== under) groups.push({ heading: under, lines: [] })
    const asked = sectionAsks || isConditional(item)
    const hint = localized(item.help, language)
    const choices = (item.options ?? []).map((o) => localized(o.label, language)).filter(Boolean)
    groups.at(-1)!.lines.push({
      label,
      optional: !asked && !item.required,
      notes: [
        ...(hint && hint.length <= HINT_MAX && !hint.includes('\n') ? [trimLabel(hint)] : []),
        ...(choices.length && choices.length <= OPTIONS_LISTED ? [w.choose(choices.join(w.comma))] : []),
        ...(item.type === 'file' ? [w.file] : []),
        ...(asked ? [w.ifAsked] : []),
      ],
    })
  }
  const line = (label: string, notes: string[]) => `• ${label}${notes.length ? ` (${notes.join(w.semicolon)})` : ''}:`
  return [
    w.title(title.trim()),
    '',
    w.intro,
    ...(teamMin && teamMax ? [w.size(teamMin, teamMax)] : []),
    '',
    w.each,
    line(w.name, []),
    line(teamMembers === 'members' ? w.memberEmail : w.email, []),
    ...groups.flatMap((group) => {
      // A block that is optional as a whole says so once.
      const all = group.lines.every((l) => l.optional)
      return [
        '',
        all ? `${group.heading} (${w.optional})` : group.heading,
        ...group.lines.map((l) => line(l.label, l.optional && !all ? [...l.notes, w.optional] : l.notes)),
      ]
    }),
  ].join('\n')
}
