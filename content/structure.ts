import type { Localized } from '@/lib/i18n'
import type { MediaImage } from './media'

/**
 * The society's senior leadership as structured data: the leadership tree's types and the
 * homepage tree's default when Core's leadership is not used. Nothing is positioned by hand.
 *
 * ROSTER STATUS: the President and the three Vice Presidents are named from the society's own
 * portrait files (/photos: "<name> رئيس الجماعة", "<name> نائب/نائبة رئيس الجماعة"). Their Arabic
 * names are as written there; the English spellings are transliterations for the society to
 * confirm. No term has been supplied, so the term stays hidden.
 *
 * Committees and teams are not listed here: their names and descriptions, in both languages, come
 * only from Core's database (Core ADR 0054), so a change in the dashboard is the only change needed.
 */

export interface Person {
  name: Localized
  portrait: MediaImage | null
  /** CSS object-position for consistent head-and-shoulders crops, e.g. '50% 28%'. */
  portraitFocus?: string
}

export interface Position {
  id: string
  title: Localized
  holder: Person | null
  /** Optional subtitle, shown only when supplied. */
  responsibility?: Localized | null
  /** The holder's public profile, when they have one (the leadership tree's leaders). */
  href?: string
}

export const SENIOR_LEADERSHIP: Localized = { en: 'Senior leadership', ar: 'الإدارة العليا' }

const PRESIDENT: Localized = { en: 'President', ar: 'الرئيس' }
const VICE_PRESIDENT: Localized = { en: 'Vice President', ar: 'نائب الرئيس' }
/** The Arabic title agrees with the holder: نائبة for a woman. */
const VICE_PRESIDENT_F: Localized = { en: 'Vice President', ar: 'نائبة الرئيس' }

/**
 * A leader with their portrait: a head-and-shoulders square cut from the society's own
 * photograph. `role` words the portrait's description ("President of …" / "رئيس …").
 */
const leader = (file: string, name: Localized, role: Localized): Person => ({
  name,
  portrait: {
    src: `/images/leadership/${file}.jpg`,
    width: 900,
    height: 900,
    alt: { en: `${name.en}, ${role.en} of the Engineering Society`, ar: `${name.ar}، ${role.ar} الجماعة الهندسية` },
  },
  portraitFocus: '50% 45%',
})

export const LEADERSHIP: {
  /** e.g. { en: '2026–27 academic year', ar: 'العام الأكاديمي 2026–2027' }. Hidden while null. */
  term: Localized | null
  president: Position
  vicePresidents: Position[]
} = {
  term: null,
  president: { id: 'president', title: PRESIDENT, holder: leader('saif-al-marjabi', { ar: 'سيف المرجبي', en: 'Saif Al Marjabi' }, { en: 'President', ar: 'رئيس' }) },
  vicePresidents: [
    {
      id: 'vice-president-1',
      title: VICE_PRESIDENT,
      holder: leader('abdulrahman-al-qurri', { ar: 'عبدالرحمن القري', en: 'Abdulrahman Al Qurri' }, { en: 'Vice President', ar: 'نائب رئيس' }),
    },
    {
      id: 'vice-president-2',
      title: VICE_PRESIDENT_F,
      holder: leader('kawthar-abdwani', { ar: 'كوثر عبدواني', en: 'Kawthar Abdwani' }, { en: 'Vice President', ar: 'نائبة رئيس' }),
    },
    {
      id: 'vice-president-3',
      title: VICE_PRESIDENT_F,
      holder: leader('haya-al-zadjali', { ar: 'هيا الزدجالي', en: 'Haya Al Zadjali' }, { en: 'Vice President', ar: 'نائبة رئيس' }),
    },
  ],
}
