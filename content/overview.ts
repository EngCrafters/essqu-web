import type { Localized } from '@/lib/i18n'

/**
 * The society overview, condensed from the text supplied for Draft 4 and the owner's identity
 * statement (2026-12-01): an engineering community founded by engineers, bringing the engineering
 * disciplines together; student-run, supported and supervised by the College of Engineering,
 * established 2000–2001, with its stated aims and activity types. The college's seven engineering
 * societies are independent: the society is not their umbrella, parent or governing body.
 */

export const OVERVIEW: {
  heading: Localized
  paragraphs: Localized[]
  points: { id: string; title: Localized; body: Localized }[]
  /** Decorative backdrop: the society's own photograph, set in a blue atmosphere. */
  backdrop: { src: string; width: number; height: number }
} = {
  heading: { en: 'A community built around engineering.', ar: 'مجتمعٌ تجمعه الهندسة.' },
  paragraphs: [
    {
      en: 'The Engineering Society is a community founded by engineers who believe in the power of knowledge and collaboration. It began at Sultan Qaboos University’s College of Engineering in the 2000–2001 academic year. Run by students with the College’s support and supervision, it brings together members from every engineering discipline.',
      ar: 'الجماعة الهندسية مجتمع أسّسه مهندسون يؤمنون بقوة المعرفة والعمل المشترك. انطلقت من كلية الهندسة بجامعة السلطان قابوس في العام الأكاديمي 2000/2001. يديرها الطلاب بدعم الكلية وإشرافها، وتجمع أعضاء من مختلف التخصصات الهندسية.',
    },
    {
      en: 'Seminars, conferences, exhibitions and workshops give students room to learn, share what they know and build 21st-century skills. Along the way they grow academically, socially and professionally. The Society also works to promote research, innovation and industrial collaboration in Oman, and to prepare people who serve their communities and the world.',
      ar: 'في الندوات والمؤتمرات والمعارض وورش العمل يجد الطلاب مساحة ليتعلّموا ويتبادلوا المعرفة ويكتسبوا مهارات القرن الحادي والعشرين. وهكذا ينمون أكاديميًا واجتماعيًا ومهنيًا. وتسعى الجماعة كذلك إلى تعزيز البحث العلمي والابتكار والتعاون مع القطاع الصناعي في سلطنة عُمان، وإلى إعداد كفاءات تخدم مجتمعها والعالم.',
    },
  ],
  points: [
    {
      id: 'student-led',
      title: { en: 'Student-led', ar: 'بقيادة طلابية' },
      body: {
        en: 'Run by students, with the support and supervision of the College of Engineering.',
        ar: 'يديرها الطلاب بدعم كلية الهندسة وإشرافها.',
      },
    },
    {
      id: 'disciplines',
      title: { en: 'Across disciplines', ar: 'عبر التخصصات' },
      body: {
        en: 'Members from every engineering discipline, learning from one another.',
        ar: 'أعضاء من كل التخصصات الهندسية يتعلّم بعضهم من بعض.',
      },
    },
    {
      id: 'practice',
      title: { en: 'Learning in practice', ar: 'تعلّم بالممارسة' },
      body: {
        en: 'Seminars, conferences, exhibitions and workshops across the year.',
        ar: 'ندوات ومؤتمرات ومعارض وورش عمل على مدار العام.',
      },
    },
    {
      id: 'outward',
      title: { en: 'Looking outward', ar: 'آفاق أوسع' },
      body: {
        en: 'Promoting research, industrial collaboration and innovation in Oman.',
        ar: 'تعزيز البحث والتعاون الصناعي والابتكار في عُمان.',
      },
    },
  ],
  backdrop: { src: '/images/overview.jpg', width: 1170, height: 652 },
}
