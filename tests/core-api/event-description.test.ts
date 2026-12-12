import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  lineOf,
  parseDescription,
  plainDescription,
  shownText,
  textLanguage,
  type Description,
  type DescriptionLanguage,
  type Line,
  type ListBlock,
  type Piece,
} from '@/lib/event-description'

// How an event's description is read (Core ADR 0053). Core tests the same file against its own copy
// of these rules (tests/event-description.test.tsx there): change the two together.

type Example = { name: string; typedIn: DescriptionLanguage; text: string; language: DescriptionLanguage; blocks: string[] }
const examples: Example[] = JSON.parse(readFileSync(new URL('../fixtures/event-descriptions.json', import.meta.url), 'utf8'))

const piece = (p: Piece) => (p.href ? `<${p.dir} ${p.text} ${p.href}>` : p.bold ? `*${p.text}*` : p.text)
const line = (l: Line) => {
  const text = l.runs
    .map((r) => {
      const inner = r.pieces.map(piece).join('')
      return r.dir ? `{${r.dir} ${inner}}` : inner
    })
    .join('')
  return l.dir ? `[${l.dir} ${text}]` : text
}
const list = (b: ListBlock): string =>
  `${b.ordered ? 'ol' : 'ul'}${b.arabicDigits ? ' arabic' : ''}(${b.items
    .map((i) => `${i.value ? `${i.value}. ` : ''}${i.lines.map(line).join(' / ')}${i.nested ? ` ${list(i.nested)}` : ''}`)
    .join(' | ')})`
const outline = (d: Description) =>
  d.blocks.map(
    (b) =>
      (b.dir ? `${b.dir}: ` : '') + (b.kind === 'list' ? list(b) : b.kind === 'heading' ? `h(${line(b.line)})` : `p(${b.lines.map(line).join(' / ')})`),
  )

describe('how a description is read', () => {
  for (const example of examples)
    it(example.name, () => {
      const parsed = parseDescription(example.text, example.typedIn)
      assert.equal(parsed.language, example.language)
      assert.equal(parsed.dir, example.language === 'ar' ? 'rtl' : 'ltr')
      assert.deepEqual(outline(parsed), example.blocks)
    })

  it('shows the page’s language, otherwise the other one and which it is', () => {
    const texts = { en: 'An English text.', ar: 'نص عربي.' }
    assert.deepEqual(shownText(texts, 'ar'), { text: 'نص عربي.', language: 'ar' })
    assert.deepEqual(shownText({ ...texts, ar: '  ' }, 'ar'), { text: 'An English text.', language: 'en' })
    assert.deepEqual(shownText({ en: 'نص عربي.', ar: null }, 'en'), { text: 'نص عربي.', language: 'ar' })
    assert.equal(shownText({ en: null, ar: null }, 'en'), null)
    assert.equal(textLanguage('التسجيل: https://example.com/a/long/address', 'ar'), 'ar')
    assert.equal(textLanguage('2027', 'ar'), 'ar')
  })

  it('sets apart the other language’s phrases in a single line', () => {
    assert.equal(line(lineOf('Sparkathon 2027', 'ltr')), 'Sparkathon 2027')
    assert.match(line(lineOf('Sparkathon 2027 (Finals)', 'rtl')), /^\[ltr |^\{ltr /)
  })

  it('gives plain text without the marks of links, bold and headings', () => {
    assert.equal(plainDescription('# Guide\nRead [the guide](https://example.com) **first**'), 'Guide\nRead the guide first')
  })
})
