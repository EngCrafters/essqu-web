'use client'

import { useEffect, useRef, useState } from 'react'
import { IconCheck, IconCopy } from './icons'
import styles from './CopyButton.module.css'

/** Copies with the clipboard, or the older way where a browser (or an app's own one) has none. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const field = document.createElement('textarea')
    field.value = text
    field.readOnly = true
    field.style.position = 'fixed'
    field.style.opacity = '0'
    // Inside an open dialog the rest of the page can't take the selection.
    const host = document.querySelector('dialog[open]') ?? document.body
    const focused = document.activeElement
    host.append(field)
    field.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      field.remove()
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    }
  }
}

/**
 * A small button that copies a text and says so for a moment. Where copying isn't allowed at all,
 * the text appears below, selected, so the visitor can copy it themselves.
 */
export function CopyButton({ text, label, copied, failed }: { text: string; label: string; copied: string; failed: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)
  const manual = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (result === 'failed') manual.current?.select()
    if (result !== 'copied') return
    const timer = setTimeout(() => setResult(null), 4000)
    return () => clearTimeout(timer)
  }, [result])
  return (
    <div className={styles.copy}>
      <button type="button" className={styles.button} data-copied={result === 'copied' || undefined} onClick={async () => setResult((await copyText(text)) ? 'copied' : 'failed')}>
        {result === 'copied' ? <IconCheck /> : <IconCopy />}
        {label}
      </button>
      <span role="status" className={styles.status}>
        {result === 'copied' ? copied : result === 'failed' ? failed : ''}
      </span>
      {result === 'failed' && <textarea ref={manual} className={styles.manual} readOnly aria-label={label} rows={Math.min(8, text.split('\n').length)} value={text} dir="auto" />}
    </div>
  )
}
