'use client'

import { useEffect } from 'react'

const KEY = 'es-visit-day'

/**
 * Tells Core about this browser's visit, once a day (Core ADR 0039), for the website-visitors
 * figure. Nothing is sent but the request itself: no cookie, identifier or page. Core counts the
 * visitor once a day by a salted hash it deletes after two days. Automated browsers are not
 * visitors and send nothing; a failed report is simply dropped.
 */
export function VisitBeacon({ coreBase }: { coreBase: string | null }) {
  useEffect(() => {
    if (!coreBase || navigator.webdriver) return
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Muscat' }).format(new Date())
    try {
      if (localStorage.getItem(KEY) === today) return
    } catch {
      // Storage blocked: report anyway; Core still counts the visitor once a day.
    }
    fetch(`${coreBase}/visits`, { method: 'POST', mode: 'cors', credentials: 'omit', keepalive: true })
      .then((response) => {
        if (!response.ok) return
        try {
          localStorage.setItem(KEY, today)
        } catch {
          // Nothing to remember it in; tomorrow's visit reports again, as it should.
        }
      })
      .catch(() => undefined)
  }, [coreBase])
  return null
}
