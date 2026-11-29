import { redirect } from 'next/navigation'
import { routes } from '@/lib/routes'

/** The prototype's per-certificate pages are gone: certificates are listed and verified in the Certificates Center. */
export default function CertificatePage() {
  redirect(routes.certificates)
}
