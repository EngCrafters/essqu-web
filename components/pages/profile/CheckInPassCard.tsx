'use client'

import { useState } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { MemberPass } from '@/components/pages/events/MemberPass'
import { eventManagement } from '@/lib/i18n/dictionaries/pages/event-management'
import type { MemberAuthSettings } from '@/lib/member-auth/client'

/** The member's check-in pass on their own profile (Core ADR 0032), shown on request. */
export function CheckInPassCard({ authSettings, coreBase }: { authSettings: MemberAuthSettings | null; coreBase: string | null }) {
  const { locale } = useI18n()
  const c = eventManagement[locale]
  const [open, setOpen] = useState(false)
  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)', marginTop: 'var(--space-5)', justifyItems: 'start' }}>
      <button type="button" className="btn btn--secondary btn--compact" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? c.passHide : c.passShow}
      </button>
      {open && (
        <div style={{ width: 'min(100%, 22rem)' }}>
          <MemberPass authSettings={authSettings} baseUrl={coreBase} />
        </div>
      )}
    </div>
  )
}
