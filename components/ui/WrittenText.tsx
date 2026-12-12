import { Fragment, type ReactNode } from 'react'
import { languageOf, lineOf, parseDescription, type DescriptionLanguage, type Direction, type Line, type ListBlock, type Piece } from '@/lib/event-description'
import styles from './WrittenText.module.css'

/*
 * Text the organizers wrote, set the way it is written (lib/event-description.ts): its paragraphs,
 * headings, lists and safe links, each line and phrase in its own direction and language. React
 * renders everything else, HTML included, as text. Directions are always explicit: `dir="auto"`
 * looks past any element that has its own, so nesting it leaves Arabic text left to right.
 */

/** The language a phrase set apart by direction is in; none for numbers and signs. */
const phraseLanguage = (dir: Direction, pieces: Piece[]) => (dir === 'rtl' || pieces.some((p) => /[A-Za-z]/.test(p.text)) ? languageOf(dir) : undefined)

function Pieces({ pieces, links }: { pieces: Piece[]; links: boolean }) {
  return pieces.map((piece, i) => {
    const text: ReactNode = piece.href && links ? (
      <a href={piece.href} dir={piece.dir} target="_blank" rel="noopener noreferrer nofollow" className={styles.link}>
        {piece.text}
      </a>
    ) : (
      piece.text
    )
    return piece.bold ? <strong key={i}>{text}</strong> : <Fragment key={i}>{text}</Fragment>
  })
}

/** One line: its phrases in the other direction are isolated, so punctuation and numbers stay put. */
function TextLine({ line, links = true }: { line: Line; links?: boolean }) {
  const runs = line.runs.map((run, i) =>
    run.dir ? (
      <bdi key={i} dir={run.dir} lang={phraseLanguage(run.dir, run.pieces)}>
        <Pieces pieces={run.pieces} links={links} />
      </bdi>
    ) : (
      <Fragment key={i}>
        <Pieces pieces={run.pieces} links={links} />
      </Fragment>
    ),
  )
  return line.dir ? (
    <bdi dir={line.dir} lang={languageOf(line.dir)}>
      {runs}
    </bdi>
  ) : (
    runs
  )
}

/**
 * A title, a label or another single line, in either language, on a page in `language`. An address
 * in it stays text unless `links`: titles mostly stand inside a link of their own.
 */
export function WrittenLine({ text, language, links = false }: { text: string; language: DescriptionLanguage; links?: boolean }) {
  return <TextLine line={lineOf(text, language === 'ar' ? 'rtl' : 'ltr')} links={links} />
}

function Lines({ lines }: { lines: Line[] }) {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      <TextLine line={line} />
    </Fragment>
  ))
}

function List({ list }: { list: ListBlock }) {
  const items = list.items.map((item, i) => (
    <li key={i} value={item.value}>
      <Lines lines={item.lines} />
      {item.nested && <List list={item.nested} />}
    </li>
  ))
  const attributes = { dir: list.dir, lang: list.dir && languageOf(list.dir) }
  return list.ordered ? (
    <ol {...attributes} className={`${styles.list} ${list.arabicDigits ? styles.arabicNumbers : styles.numbers}`}>
      {items}
    </ol>
  ) : (
    <ul {...attributes} className={styles.list}>
      {items}
    </ul>
  )
}

/** A longer text: a description, an introduction, help or a message after registering. */
export function WrittenText({
  text,
  language,
  heading: Heading = 'h3',
  className,
}: {
  text: string
  /** The language of the field it was written in; a text in the other one is recognised. */
  language: DescriptionLanguage
  /** What its headings are, where the text stands on the page. */
  heading?: 'h3' | 'h4' | 'p'
  className?: string
}) {
  const parsed = parseDescription(text, language)
  return (
    <div lang={parsed.language} dir={parsed.dir} className={[styles.text, className].filter(Boolean).join(' ')}>
      {parsed.blocks.map((block, i) => {
        if (block.kind === 'list') return <List key={i} list={block} />
        if (block.kind === 'heading')
          return (
            <Heading key={i} className={styles.heading}>
              <TextLine line={block.line} />
            </Heading>
          )
        return (
          <p key={i} dir={block.dir} lang={block.dir && languageOf(block.dir)}>
            <Lines lines={block.lines} />
          </p>
        )
      })}
    </div>
  )
}
