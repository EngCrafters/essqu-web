import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkAnswers, localized, pages, shownLanguage, structureValid, visibleItems, type Participation, type Structure } from '@/lib/forms/rules'

// The website's copy of Core's registration form rules (Core ADR 0046, lib/forms/structure.ts in
// engsoc-platform). These are the cases Core's database test checks its SQL against; the expected
// results come from Core's own copy, so the three stay in step. Synthetic content only.

const opt = (id: string, en: string) => ({ id, label: { en, ar: en } })
const STRUCTURE: Structure = {
  items: [
    { id: 'q_level00001', type: 'single_choice', required: true, label: { en: 'Level', ar: 'المستوى' }, options: [opt('o_begin', 'Beginner'), opt('o_adv1', 'Advanced')] },
    {
      id: 'q_years00001',
      type: 'number',
      required: true,
      label: { en: 'Years', ar: 'سنوات' },
      condition: { question: 'q_level00001', op: 'equals', value: 'o_adv1' },
      validation: { min: 1, max: 40, integer: true },
    },
    { id: 'q_idea000001', type: 'short_text', required: true, label: { en: 'Idea', ar: 'الفكرة' } },
    { id: 'q_page000001', type: 'page_break' },
    { id: 'q_agree00001', type: 'consent', required: true, label: { en: 'I agree', ar: 'أوافق' } },
    // A section's condition hides everything after it, up to the next section.
    { id: 'q_sect000001', type: 'section', label: { en: 'About the team', ar: 'عن الفريق' }, condition: { question: '$participation', op: 'equals', value: 'team' } },
    { id: 'q_teamq00001', type: 'short_text', required: true, label: { en: 'Team skills', ar: 'مهارات الفريق' } },
  ],
}
const MIXED: Structure = {
  items: [
    { id: 'q_multi00001', type: 'multiple_choice', validation: { minSelected: 2, maxSelected: 2 }, options: [opt('o_aaaa', 'A'), opt('o_bbbb', 'B'), opt('o_cccc', 'C')] },
    { id: 'q_shown00001', type: 'email', required: true, condition: { question: 'q_multi00001', op: 'includes', value: 'o_cccc' } },
    { id: 'q_date000001', type: 'date', validation: { min: '2026-01-01', max: '2026-12-31' } },
    { id: 'q_phone00001', type: 'phone' },
    { id: 'q_long000001', type: 'long_text', validation: { maxLength: 5 } },
    { id: 'q_yesno00001', type: 'yes_no' },
    { id: 'q_file000001', type: 'file' },
  ],
}
const REPEATED: Structure = {
  items: [
    { id: 'q_multi00001', type: 'multiple_choice', options: [opt('o_aaaa', 'A')] },
    { id: 'q_date000001', type: 'date', validation: { min: '2026-01-01' } },
    { id: 'q_shown00001', type: 'email', required: true, condition: { question: 'q_multi00001', op: 'includes', value: 'o_aaaa' } },
  ],
}

describe('the registration form rules (a copy of Core’s)', () => {
  it('checks answers exactly as Core does', () => {
    const cases: [Structure, Participation, Record<string, unknown>, unknown][] = [
      [
        STRUCTURE,
        'individual',
        { q_level00001: 'o_adv1', q_years00001: 2.5, q_idea000001: 'x', q_agree00001: false },
        {
          problems: [
            { question: 'q_years00001', code: 'not_whole' },
            { question: 'q_agree00001', code: 'required' },
          ],
          answers: { q_level00001: 'o_adv1', q_idea000001: 'x' },
        },
      ],
      [
        STRUCTURE,
        'team',
        { q_level00001: 'o_begin', q_idea000001: '', q_agree00001: true, q_years00001: 3 },
        {
          problems: [
            { question: 'q_idea000001', code: 'required' },
            { question: 'q_teamq00001', code: 'required' },
          ],
          answers: { q_level00001: 'o_begin', q_agree00001: true },
        },
      ],
      [
        STRUCTURE,
        'individual',
        { q_level00001: 'o_none', q_years00001: '3', q_idea000001: 'a\nb' },
        {
          problems: [
            { question: 'q_level00001', code: 'unknown_option' },
            { question: 'q_idea000001', code: 'invalid' },
            { question: 'q_agree00001', code: 'required' },
          ],
          answers: {},
        },
      ],
      [
        MIXED,
        'individual',
        {
          q_multi00001: ['o_aaaa', 'o_cccc'],
          q_shown00001: ' A@B.CO ',
          q_date000001: '2026-02-30',
          q_phone00001: '+96890000000',
          q_long000001: 'toolong',
          q_yesno00001: false,
          q_file000001: 'not-a-uuid',
        },
        {
          problems: [
            { question: 'q_date000001', code: 'invalid' },
            { question: 'q_long000001', code: 'too_long' },
            { question: 'q_file000001', code: 'invalid' },
          ],
          answers: { q_multi00001: ['o_aaaa', 'o_cccc'], q_shown00001: 'a@b.co', q_phone00001: '+96890000000', q_yesno00001: false },
        },
      ],
      [
        REPEATED,
        'individual',
        { q_multi00001: ['o_aaaa', 'o_aaaa'], q_date000001: '2025-12-31' },
        {
          problems: [
            { question: 'q_multi00001', code: 'invalid' },
            { question: 'q_date000001', code: 'out_of_range' },
          ],
          answers: {},
        },
      ],
    ]
    for (const [structure, participation, answers, expected] of cases) assert.deepEqual(checkAnswers(structure, participation, answers), expected)
    // An answer to a question the form doesn't have is named.
    assert.deepEqual(checkAnswers({ items: [] }, 'individual', { q_ghost00001: 'x' }).problems, [{ question: 'q_ghost00001', code: 'unknown' }])
  })

  it('accepts and refuses the same structures as Core', () => {
    const structures: unknown[] = [
      STRUCTURE,
      { items: [] },
      { items: [{ id: 'q_x', type: 'short_text' }] },
      { items: [{ id: 'q_dup0000001', type: 'yes_no' }, { id: 'q_dup0000001', type: 'yes_no' }] },
      { items: [{ id: 'q_later00001', type: 'short_text', condition: { question: 'q_after00001', op: 'equals', value: true } }, { id: 'q_after00001', type: 'yes_no' }] },
      { items: [{ id: 'q_pb00000001', type: 'page_break', label: { en: 'x' } }] },
      { items: [{ id: 'q_drop000001', type: 'dropdown', options: [] }] },
      { items: [{ id: 'q_num0000001', type: 'number', validation: { min: 5, max: 1 } }] },
      { items: [{ id: 'q_file000001', type: 'file', validation: { types: ['pdf', 'pdf'] } }] },
      { items: [{ id: 'q_yn00000001', type: 'yes_no' }, { id: 'q_c000000001', type: 'short_text', condition: { question: 'q_yn00000001', op: 'equals', value: 'yes' } }] },
      { items: [{ id: 'q_s000000001', type: 'section', required: true }] },
      { items: [{ id: 'q_t000000001', type: 'short_text', extra: 1 }] },
    ]
    assert.deepEqual(
      structures.map((s) => structureValid(s)),
      [true, true, false, false, false, false, true, false, false, false, false, false],
    )
  })

  it('shows conditional questions and team sections only when they apply, and splits pages', () => {
    assert.deepEqual([...visibleItems(STRUCTURE, { q_level00001: 'o_adv1' }, 'individual')], ['q_level00001', 'q_years00001', 'q_idea000001', 'q_page000001', 'q_agree00001'])
    assert.deepEqual([...visibleItems(STRUCTURE, {}, 'team')], ['q_level00001', 'q_idea000001', 'q_page000001', 'q_agree00001', 'q_sect000001', 'q_teamq00001'])
    assert.deepEqual(
      pages(STRUCTURE).map((p) => p.map((i) => i.id)),
      [
        ['q_level00001', 'q_years00001', 'q_idea000001'],
        ['q_agree00001', 'q_sect000001', 'q_teamq00001'],
      ],
    )
    assert.deepEqual(pages({ items: [{ id: 'q_pageonly01', type: 'page_break' }] }), [[]])
  })

  it('shows text in the visitor’s language, or the other one when it is missing', () => {
    assert.equal(localized({ en: 'Level', ar: 'المستوى' }, 'ar'), 'المستوى')
    assert.equal(localized({ en: 'Level', ar: ' ' }, 'ar'), 'Level')
    assert.equal(shownLanguage({ en: 'Level', ar: '' }, 'ar'), 'en')
    assert.equal(shownLanguage({ en: '', ar: 'المستوى' }, 'ar'), 'ar')
    assert.equal(localized(undefined, 'en'), '')
  })
})
