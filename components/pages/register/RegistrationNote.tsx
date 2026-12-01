'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import type { MembershipOptions } from '@/lib/core-api/membership-options'

/**
 * The page note above the form names the one step the member will take themselves after
 * registering, under the settings in force now (Core ADRs 0029 and 0030), read fresh for every
 * visit: confirming the email, or setting a password from the invitation. With no such step it is
 * not shown; how the society approves or activates accounts is not the member's concern. Once an
 * application is sent the note steps aside, because the result screen then says what actually
 * happened (Core can fall back to email confirmation), and the two never disagree.
 */
const Sent = createContext<{ sent: boolean; setSent: (sent: boolean) => void } | null>(null)

export function RegistrationProvider({ children }: { children: ReactNode }) {
  const [sent, setSent] = useState(false)
  return <Sent.Provider value={{ sent, setSent }}>{children}</Sent.Provider>
}

const NOOP = () => {}

/** For the form: tell the page an application was sent (true) or that a new one begins (false). */
export function useRegistrationSent(): (sent: boolean) => void {
  return useContext(Sent)?.setSent ?? NOOP
}

export function RegistrationNote({ options, signIn }: { options: MembershipOptions | null; signIn: boolean }) {
  const { t } = useI18n()
  const sent = useContext(Sent)?.sent ?? false
  if (!options || sent) return null
  const n = t.platform.registerPage.note
  const step = signIn
    ? options.accountActivation === 'immediate'
      ? null
      : n.confirmEmail
    : options.approval === 'automatic'
      ? null
      : n.invitation
  if (!step) return null
  return (
    <p className="preview-note" data-testid="registration-note">
      <span className="status-dot" aria-hidden="true" />
      <span>{step}</span>
    </p>
  )
}
