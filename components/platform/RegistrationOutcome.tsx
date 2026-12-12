'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

/** What became of this visitor's registration on the page: just now, or (a member's own) before. */
export type RegistrationOutcome = { status: 'confirmed' | 'waitlisted' | 'pending'; own: boolean }

const OutcomeContext = createContext<{ outcome: RegistrationOutcome | null; report: (outcome: RegistrationOutcome | null) => void }>({
  outcome: null,
  report: () => {},
})

/**
 * The event page shows a registration in two places, the card beside the description and the form
 * below it. The form reports what Core answered here, so the card never asks someone who is
 * registered to register.
 */
export function RegistrationOutcomeProvider({ children }: { children: ReactNode }) {
  const [outcome, report] = useState<RegistrationOutcome | null>(null)
  const value = useMemo(() => ({ outcome, report }), [outcome])
  return <OutcomeContext.Provider value={value}>{children}</OutcomeContext.Provider>
}

export const useRegistrationOutcome = () => useContext(OutcomeContext)
