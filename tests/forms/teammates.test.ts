import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { structureValid, type Language, type Structure } from '@/lib/forms/rules'
import { teammateText } from '@/lib/forms/teammates'
import { registrationForms } from '@/lib/i18n/dictionaries/pages/registration-forms'

// The text a team leader copies. Core's dashboard previews the same text and tests the same file
// (tests/form-teammates.test.ts there): change the two together.

type Example = {
  name: string
  teamMembers: 'anyone' | 'members'
  teamMin: number
  teamMax: number
  title: Record<Language, string>
  structure: Structure
  questions: string[]
  text: Record<Language, string>
}
const examples: Example[] = JSON.parse(readFileSync(new URL('../fixtures/teammate-message.json', import.meta.url), 'utf8'))

const textFor = (example: Example, language: Language) =>
  teammateText({ ...example, title: example.title[language], language, words: registrationForms[language].teammateMessage })

describe('the message for teammates', () => {
  for (const example of examples)
    it(example.name, () => {
      assert.ok(structureValid(example.structure))
      for (const language of ['en', 'ar'] as const) assert.equal(textFor(example, language), example.text[language])
    })

  it('asks only for what Core lists, and never lists a question the form no longer has', () => {
    const [example] = examples
    const text = textFor({ ...example!, questions: ['q_phone00002', 'q_gone000001'] }, 'en')
    assert.ok(text.includes('2nd member\n• Phone number:'))
    assert.ok(!text.includes('University ID') && !text.includes('3rd member') && !text.includes('undefined'))
  })

  it('leaves out long choice lists and long help', () => {
    const options = Array.from({ length: 9 }, (_, i) => ({ id: `o_opt${i}`, label: { en: `Choice ${i}` } }))
    const structure = { items: [{ id: 'q_lots000001', type: 'dropdown' as const, required: true, label: { en: 'Teammate’s college' }, help: { en: 'x'.repeat(61) }, options }] }
    const text = textFor({ ...examples[0]!, structure, questions: ['q_lots000001'] }, 'en')
    assert.ok(text.endsWith('• Teammate’s college:'))
  })
})
