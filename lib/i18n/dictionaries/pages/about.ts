import { pluralAr, pluralEn } from '../../plural'

/**
 * /about and /leadership. Every fact here comes from content/overview.ts, content/stats.ts or
 * content/structure.ts (the society's own overview and structure); the rest is interface copy.
 */
export const aboutEn = {
  metaTitle: 'About · Engineering Society',
  metaDescription: 'A student-run society at Sultan Qaboos University’s College of Engineering, and the umbrella for its seven engineering societies.',
  eyebrow: 'About the society',
  title: 'Seven engineering societies. One umbrella.',
  lead: 'A student-run organisation at the College of Engineering, and the umbrella for the college’s seven engineering societies.',
  convergenceLabel: 'Seven discipline symbols converge on the society’s emblem',
  emblemCaption: 'Engineering Society',
  scrollCue: 'Scroll to assemble',

  purposeEyebrow: 'Purpose',
  purposeTitle: 'A community built around engineering.',


  activitiesEyebrow: 'What it runs',
  activitiesTitle: 'Six activities through the year.',
  activitiesLead: 'Each activity has its own archive of past editions.',
  descriptionToCome: 'Description to come from the society.',
  openArchive: (name: string) => `Open the ${name} archive`,
  viewArchive: 'View archive',

  milestonesEyebrow: 'The record',
  milestonesTitle: 'What the record shows.',
  recordLead: 'The society’s activities and projects each year, from its founding to today.',
  activities: 'Activities',
  projects: 'Projects',
  toDate: 'to date',
  recordLabel: (year: number, activities: number, projects: number) =>
    `${year}: ${pluralEn(activities, 'activity', 'activities')}, ${pluralEn(projects, 'project', 'projects')}`,
  recordYear: 'Year',
  // Core ADR 0039: a year whose figure is unknown or not shown.
  recordUnknown: 'Unknown',
  recordNotShown: 'Not shown',
  recordText: (year: number, activities: string, projects: string) => `${year}: activities ${activities}, projects ${projects}`,
  recordHint: 'Point at a year, or drag across the chart, to read it.',
  recordTable: 'Activities and projects by year',
  sampleFigures: 'Sample figures',
  sampleNote: 'Illustrative until the society publishes its yearly records.',
  founded: 'Established',
  foundedYear: '2000–01',
  onRecord: 'On record',
  recordsNote:
    'Counts from the society’s own overview. The date they were reported is not stated, so they may not be current totals.',

  structureEyebrow: 'How it is led',
  structureTitle: 'One President, three Vice Presidents, eight committees.',
  structureLead: 'Senior leadership sets the direction; committees and their teams carry the work.',
  leadersLabel: 'The society’s senior leadership',
  committeesLabel: (n: number) => `${n} committees`,
  structureLink: 'See the full structure',

  closingTitle: 'Become part of the society.',
  closingBody: 'Membership opens the society’s workshops, visits, competitions and exhibitions to you.',
  closingJoin: 'Join the Society',
  closingEvents: 'Upcoming events',
}

export type AboutCopy = typeof aboutEn

export const aboutAr: AboutCopy = {
  metaTitle: 'عن الجماعة · الجماعة الهندسية',
  metaDescription: 'منظمة طلابية في كلية الهندسة بجامعة السلطان قابوس، وهي المظلة الجامعة للجمعيات الهندسية السبع في الكلية.',
  eyebrow: 'عن الجماعة',
  title: 'سبع جمعيات هندسية. مظلة واحدة.',
  lead: 'منظمة طلابية يديرها الطلاب في كلية الهندسة، وهي المظلة الجامعة للجمعيات الهندسية السبع في الكلية.',
  convergenceLabel: 'رموز التخصصات السبعة تلتقي عند شعار الجماعة',
  emblemCaption: 'الجماعة الهندسية',
  scrollCue: 'مرّر لتكتمل الصورة',

  purposeEyebrow: 'الغاية',
  purposeTitle: 'مجتمعٌ تجمعه الهندسة.',


  activitiesEyebrow: 'ما تنظّمه',
  activitiesTitle: 'ستة أنشطة على مدار العام.',
  activitiesLead: 'لكل نشاط أرشيفه الخاص من نسخه السابقة.',
  descriptionToCome: 'الوصف قادم من الجماعة.',
  openArchive: (name: string) => `افتح أرشيف ${name}`,
  viewArchive: 'عرض الأرشيف',

  milestonesEyebrow: 'السجل',
  milestonesTitle: 'ما يُظهره السجل.',
  recordLead: 'أنشطة الجماعة ومشاريعها في كل عام، منذ تأسيسها حتى اليوم.',
  activities: 'الأنشطة',
  projects: 'المشاريع',
  toDate: 'حتى الآن',
  recordLabel: (year: number, activities: number, projects: number) =>
    `${year}: ${pluralAr(activities, {
      zero: () => 'لا أنشطة',
      one: () => 'نشاط واحد',
      two: () => 'نشاطان',
      few: (c) => `${c} أنشطة`,
      many: (c) => `${c} نشاطًا`,
      other: (c) => `${c} نشاط`,
    })}، ${pluralAr(projects, {
      zero: () => 'لا مشاريع',
      one: () => 'مشروع واحد',
      two: () => 'مشروعان',
      few: (c) => `${c} مشاريع`,
      many: (c) => `${c} مشروعًا`,
      other: (c) => `${c} مشروع`,
    })}`,
  recordYear: 'السنة',
  recordUnknown: 'غير معروف',
  recordNotShown: 'غير معروض',
  recordText: (year: number, activities: string, projects: string) => `${year}: الأنشطة ${activities}، المشاريع ${projects}`,
  recordHint: 'أشر إلى عام، أو اسحب عبر المخطط، لقراءته.',
  recordTable: 'الأنشطة والمشاريع حسب السنة',
  sampleFigures: 'أرقام توضيحية',
  sampleNote: 'توضيحية إلى أن تنشر الجماعة سجلاتها السنوية.',
  founded: 'التأسيس',
  foundedYear: '2000–2001',
  onRecord: 'موثّق',
  recordsNote: 'أعداد من نبذة الجماعة عن نفسها. لم يُذكر تاريخ رصدها، لذا قد لا تمثّل المجموع الحالي.',

  structureEyebrow: 'كيف تُدار',
  structureTitle: 'رئيس، وثلاثة نواب، وثماني لجان.',
  structureLead: 'تحدد الإدارة العليا الاتجاه، وتنهض اللجان وفرقها بالعمل.',
  leadersLabel: 'الإدارة العليا للجماعة',
  committeesLabel: (n: number) => `${n} لجان`,
  structureLink: 'اعرض الهيكل كاملًا',

  closingTitle: 'كن جزءًا من الجماعة.',
  closingBody: 'تفتح لك العضوية ورش الجماعة وزياراتها ومسابقاتها ومعارضها.',
  closingJoin: 'انضم إلى الجماعة',
  closingEvents: 'الفعاليات القادمة',
}

export const leadershipEn = {
  metaTitle: 'Leadership · Engineering Society',
  metaDescription: 'The Engineering Society’s leadership: its senior leaders, and the Chief and Assistant Chief of every committee and team.',
  eyebrow: 'Leadership',
  title: 'The people who lead the society.',
  lead: 'The society’s leaders as they are appointed in its committees and teams. The tree follows every appointment, change and revocation.',
  treeLabel: 'The society’s leadership tree',
  seniorLeadership: 'Senior leadership',
  committeesTitle: 'Committees and teams',
  committeesLabel: 'Committees, their teams and their leaders',
  vacant: 'Vacant',
  vacantSeat: (position: string) => `${position}: vacant`,
  portraitAlt: (name: string, position: string) => `${name}, ${position}`,
  openProfile: (name: string) => `${name}, public profile`,
  teams: (n: number) => pluralEn(n, 'team', 'teams'),
  unavailableTitle: 'The leadership tree is unavailable right now.',
  unavailableBody: 'Please try again in a moment.',
  emptyTitle: 'No appointments yet.',
  emptyBody: 'Leaders appear here as soon as the society appoints them.',
  updatedNote: 'Shown from the society’s current appointments; changes appear within about a minute.',
  /** Committee names by Core slug; English uses Core's own names. */
  committeeNames: {} as Record<string, string>,
  profileEyebrow: 'Society leadership',
  profileRoles: 'Positions',
  profileBack: 'Back to the leadership tree',
  profileRole: (position: string, where: string) => `${position} · ${where}`,
  profileMetaTitle: (name: string) => `${name} · Leadership · Engineering Society`,
  profileMetaDescription: (name: string) => `${name} in the Engineering Society’s leadership.`,
  closingTitle: 'Want to serve on a committee?',
  closingBody: 'Committee places open with each new term. Join the society to hear when they do.',
  closingJoin: 'Join the Society',
  closingAbout: 'About the society',
}

export type LeadershipCopy = typeof leadershipEn

export const leadershipAr: LeadershipCopy = {
  metaTitle: 'القيادة · الجماعة الهندسية',
  metaDescription: 'قيادة الجماعة الهندسية: إدارتها العليا، ورئيس كل لجنة وفريق ومساعده.',
  eyebrow: 'القيادة',
  title: 'الذين يقودون الجماعة.',
  lead: 'قادة الجماعة كما يُعيَّنون في لجانها وفرقها. تتبع الشجرة كل تعيين وتغيير وإلغاء.',
  treeLabel: 'شجرة قيادة الجماعة',
  seniorLeadership: 'الإدارة العليا',
  committeesTitle: 'اللجان والفرق',
  committeesLabel: 'اللجان وفرقها وقادتها',
  vacant: 'شاغر',
  vacantSeat: (position: string) => `${position}: شاغر`,
  portraitAlt: (name: string, position: string) => `${name}، ${position}`,
  openProfile: (name: string) => `الملف العام: ${name}`,
  teams: (n: number) =>
    pluralAr(n, {
      zero: () => 'لا فرق',
      one: () => 'فريق واحد',
      two: () => 'فريقان',
      few: (c) => `${c} فرق`,
      many: (c) => `${c} فريقًا`,
      other: (c) => `${c} فريق`,
    }),
  unavailableTitle: 'شجرة القيادة غير متاحة الآن.',
  unavailableBody: 'حاول مجددًا بعد قليل.',
  emptyTitle: 'لا توجد تعيينات بعد.',
  emptyBody: 'يظهر القادة هنا فور تعيينهم.',
  updatedNote: 'تُعرض من تعيينات الجماعة الحالية، وتظهر التغييرات خلال دقيقة تقريبًا.',
  committeeNames: {
    'board-administration': 'الهيئة الإدارية',
    'support-logistics': 'لجنة الدعم والخدمات اللوجستية',
    relations: 'لجنة العلاقات',
    'society-affairs': 'لجنة شؤون الجمعية',
    finance: 'اللجنة المالية',
    forum: 'لجنة المنتدى',
    evening: 'اللجنة المسائية',
    media: 'اللجنة الإعلامية',
  },
  profileEyebrow: 'قيادة الجماعة',
  profileRoles: 'المناصب',
  profileBack: 'العودة إلى شجرة القيادة',
  profileRole: (position: string, where: string) => `${position} · ${where}`,
  profileMetaTitle: (name: string) => `${name} · القيادة · الجماعة الهندسية`,
  profileMetaDescription: (name: string) => `${name} في قيادة الجماعة الهندسية.`,
  closingTitle: 'هل تودّ الانضمام إلى لجنة؟',
  closingBody: 'تُفتح مقاعد اللجان مع كل دورة جديدة. انضم إلى الجماعة لتعرف حين تُفتح.',
  closingJoin: 'انضم إلى الجماعة',
  closingAbout: 'عن الجماعة',
}
