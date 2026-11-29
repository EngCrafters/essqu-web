'use client'
import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { fetchMemberPass, type MemberPass as Pass } from '@/lib/core-api/member-events'
import type { MemberAuthSettings } from '@/lib/member-auth/client'
import { eventManagement } from '@/lib/i18n/dictionaries/pages/event-management'
import styles from './Events.module.css'

/**
 * The signed-in member's check-in pass (Core ADR 0032). Core derives a new code every minute and
 * accepts each for three, then renders it as a QR; this fetches the next one as the minute turns,
 * so the pass on screen always works and a screenshot soon stops working. Organizers scan it at
 * the door from the attendance dashboard.
 */
export function MemberPass({ authSettings, baseUrl }: { authSettings: MemberAuthSettings | null; baseUrl: string | null }) {
  const { locale } = useI18n()
  const c = eventManagement[locale]
  const [pass, setPass] = useState<Pass | null>(null)
  const [problem, setProblem] = useState('')
  const load = useCallback(async () => {
    if (!authSettings || !baseUrl) {
      setProblem('UNAVAILABLE')
      return
    }
    const result = await fetchMemberPass(authSettings, baseUrl)
    if (!result.ok) {
      setPass(null)
      setProblem(result.code)
      return
    }
    setProblem('')
    setPass(result.data)
  }, [authSettings, baseUrl])
  useEffect(() => {
    const first = setTimeout(() => void load(), 0)
    return () => clearTimeout(first)
  }, [load])
  useEffect(() => {
    // A moment after the database moves to the next minute; a failed load retries in 30 seconds.
    const retry = problem && problem !== 'MEMBER_REQUIRED' && problem !== 'EMAIL_UNCONFIRMED'
    const wait = pass ? Math.max(5_000, Date.parse(pass.refreshAt) - Date.now() + 1_000) : retry ? 30_000 : 0
    if (!wait) return
    const id = setTimeout(() => void load(), wait)
    return () => clearTimeout(id)
  }, [pass, problem, load])
  return (
    <div className={styles.memberPass} aria-live="polite">
      <p className={styles.memberPassTitle}>{c.passTitle}</p>
      {pass ? (
        <>
          {/* A data URL Core rendered from the pass token; nothing else is encoded. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pass.qr} alt={c.passAlt} width={240} height={240} />
          <p className={styles.memberPassName} dir="auto">
            {pass.name}
          </p>
          <p className={styles.panelNote}>
            {c.passBody} {c.passRefreshes}
          </p>
        </>
      ) : (
        <p role={problem ? 'alert' : 'status'} className={problem ? styles.fieldError : styles.panelNote}>
          {!problem ? c.passLoading : problem === 'MEMBER_REQUIRED' || problem === 'EMAIL_UNCONFIRMED' ? c.passMemberOnly : c.passUnavailable}
        </p>
      )}
    </div>
  )
}
