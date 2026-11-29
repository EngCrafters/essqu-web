'use client'

import { useEffect, useRef, useState } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { checkCertificateLink, downloadWithLink, saveBlob, type LinkCheck } from '@/lib/core-api/certificates'
import { certificateCenterCopy } from '@/lib/i18n/dictionaries/pages/certificate-center'
import styles from './Certificates.module.css'

/**
 * An external recipient's download (Core ADR 0033). The token arrives in the URL fragment (never
 * sent to a server by the browser), is removed from the address bar at once, and travels to Core
 * only in a request body.
 */
export function LinkDownload({ baseUrl }: { baseUrl: string | null }) {
  const { locale, intl } = useI18n()
  const c = certificateCenterCopy[locale]
  const [token, setToken] = useState<string | null>(null)
  type State = { kind: 'checking' | 'invalid' | 'expired' | 'revoked' | 'error' } | { kind: 'ready'; link: LinkCheck }
  const [state, setState] = useState<State>({ kind: 'checking' })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // The token is read from the fragment, which then leaves the address bar. React may run the effect
  // twice, so the first reading is kept; a second link opened in the same tab changes only the
  // fragment (no reload), so a new fragment starts a new check.
  const fragment = useRef<string | null>(null)
  useEffect(() => {
    let current = 0
    const take = () => {
      const value = new URLSearchParams(window.location.hash.slice(1)).get('token')
      if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
      return value
    }
    const run = async (value: string) => {
      const mine = ++current
      setFailed(false)
      if (!/^[0-9a-f]{64}$/.test(value) || !baseUrl) return setState({ kind: 'invalid' })
      setToken(value)
      setState({ kind: 'checking' })
      const result = await checkCertificateLink(baseUrl, value)
      if (mine !== current) return
      if (result.ok) setState({ kind: 'ready', link: result.data })
      else setState({ kind: result.code === 'EXPIRED' ? 'expired' : result.code === 'REVOKED' ? 'revoked' : result.status === 404 ? 'invalid' : 'error' })
    }
    if (fragment.current === null) fragment.current = take() ?? ''
    const id = setTimeout(() => void run(fragment.current ?? ''), 0)
    const onHash = () => {
      const value = take()
      if (value === null) return
      fragment.current = value
      void run(value)
    }
    window.addEventListener('hashchange', onHash)
    return () => {
      current++
      clearTimeout(id)
      window.removeEventListener('hashchange', onHash)
    }
  }, [baseUrl])
  return (
    <section className={styles.verify} aria-labelledby="download-title" style={{ maxWidth: '40rem', marginInline: 'auto' }}>
      <h1 id="download-title" className={styles.verifyTitle}>
        {c.downloadTitle}
      </h1>
      {state.kind === 'checking' && <p role="status">{c.verifying}</p>}
      {(state.kind === 'invalid' || state.kind === 'expired' || state.kind === 'revoked' || state.kind === 'error') && (
        <p role="alert" className={styles.verifyError}>
          {state.kind === 'expired'
            ? c.downloadExpired
            : state.kind === 'revoked'
              ? c.downloadRevoked
              : state.kind === 'error'
                ? c.verifyUnavailable
                : c.downloadInvalid}
        </p>
      )}
      {state.kind === 'ready' && (
        <div className={styles.verifyResult} data-kind="valid">
          <p className={styles.verifyLead}>{c.downloadLead}</p>
          <dl className={styles.verifyFacts}>
            <div>
              <dt>{c.awardedTo}</dt>
              <dd dir="auto">{state.link.recipientName}</dd>
            </div>
            <div>
              <dt>{c.certificate}</dt>
              <dd dir="auto">{state.link.title}</dd>
            </div>
            <div>
              <dt>{c.number}</dt>
              <dd className={styles.fileCode}>{state.link.number}</dd>
            </div>
          </dl>
          <p className={styles.verifyTip}>
            {c.downloadExpires(new Intl.DateTimeFormat(intl, { dateStyle: 'long', timeZone: 'Asia/Muscat' }).format(new Date(state.link.expiresAt)))}
          </p>
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy}
            onClick={async () => {
              if (!token || !baseUrl) return
              setBusy(true)
              setFailed(false)
              const result = await downloadWithLink(baseUrl, token, state.link.number)
              setBusy(false)
              if (result.ok) saveBlob(result.data.blob, result.data.filename)
              else setFailed(true)
            }}
          >
            {busy ? c.downloading : c.download}
          </button>
          {failed && (
            <p role="alert" className={styles.verifyError}>
              {c.downloadFailed}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
