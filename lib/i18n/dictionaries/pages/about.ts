import { pluralAr, pluralEn } from '../../plural'

/**
 * /about and /leadership. Every fact here comes from content/overview.ts, content/stats.ts or
 * content/structure.ts (the society's own overview and structure); the rest is interface copy.
 */
export const aboutEn = {
  metaTitle: 'About · Engineering Society',
  metaDescription: 'An engineering community founded by engineers, bringing different disciplines together to create, achieve and pursue opportunities beyond their fields.',
  eyebrow: 'About the society',
  title: 'Engineering is our home. Our loyalty never wavers.',
  lead: 'An engineering community founded by engineers who believe in the power of knowledge and collaboration. We bring different disciplines together to create, achieve, and pursue opportunities beyond the boundaries of our fields.',
  convergenceLabel: 'Seven discipline symbols converge on the society’s emblem',
  emblemCaption: 'Engineering Society',
  scrollCue: 'Scroll to discover our story.',

  purposeEyebrow: 'Purpose',
  purposeTitle: 'A community built around engineering.',


  activitiesEyebrow: 'What it runs',
  activitiesTitle: 'Six activities that shape the society’s year.',
  activitiesLead: 'Each one keeps the story of its past editions in its own archive.',
  descriptionToCome: 'Description to come from the society.',
  openArchive: (name: string) => `Open the ${name} archive`,
  viewArchive: 'View archive',

  milestonesEyebrow: 'The record',
  milestonesTitle: 'Our story, year by year.',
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
  structureTitle: 'One direction, many hands.',
  structureLead: 'Senior leadership sets the direction; committees and their teams carry the work.',
  leadersLabel: 'The society’s senior leadership',
  committeesLabel: (n: number) => `${n} committees`,
  structureLink: 'See the full structure',

  closingTitle: 'There’s a place for you here.',
  closingBody: 'Membership opens the society’s workshops, visits, competitions and exhibitions to you, and keeps everything you take part in on one profile.',
  closingJoin: 'Join the Society',
  closingEvents: 'Upcoming events',
}

export type AboutCopy = typeof aboutEn

export const aboutAr: AboutCopy = {
  metaTitle: 'عن الجماعة · الجماعة الهندسية',
  metaDescription: 'جماعة هندسية تجمع مختلف التخصصات، أسّسها مهندسون يؤمنون بقوة المعرفة والعمل المشترك.',
  eyebrow: 'عن الجماعة',
  title: 'الهندسة وطن، والوطن لا يُخان.',
  lead: 'جماعة هندسية تجمع مختلف التخصصات، أسّسها مهندسون يؤمنون بقوة المعرفة والعمل المشترك. نلتقي لنُبدع، ونتعاون لنُنجز، ونصنع معًا فرصًا تتجاوز حدود التخصصات.',
  convergenceLabel: 'رموز التخصصات السبعة تلتقي عند شعار الجماعة',
  emblemCaption: 'الجماعة الهندسية',
  scrollCue: 'مرّر لتكتشف حكايتنا.',

  purposeEyebrow: 'الغاية',
  purposeTitle: 'مجتمعٌ تجمعه الهندسة.',


  activitiesEyebrow: 'ما تنظّمه',
  activitiesTitle: 'ستة أنشطة ترسم عام الجماعة.',
  activitiesLead: 'لكل نشاط أرشيف يحفظ حكاية نسخه السابقة.',
  descriptionToCome: 'ستضيف الجماعة الوصف قريبًا.',
  openArchive: (name: string) => `افتح أرشيف ${name}`,
  viewArchive: 'عرض الأرشيف',

  milestonesEyebrow: 'السجل',
  milestonesTitle: 'حكايتنا عامًا بعد عام.',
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
  structureTitle: 'وجهة واحدة، وأيادٍ كثيرة.',
  structureLead: 'تحدد الإدارة العليا الاتجاه، وتنهض اللجان وفرقها بالعمل.',
  leadersLabel: 'الإدارة العليا للجماعة',
  committeesLabel: (n: number) => `${n} لجان`,
  structureLink: 'اعرض الهيكل كاملًا',

  closingTitle: 'لك مكانٌ بيننا.',
  closingBody: 'تفتح لك العضوية أبواب ورش الجماعة وزياراتها ومسابقاتها ومعارضها، وتحفظ كل ما تشارك فيه في ملف واحد.',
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
  closingBody: 'Members join committees and teams straight from their profile. Join the society and find where you fit.',
  closingJoin: 'Join the Society',
  closingAbout: 'About the society',
}

export type LeadershipCopy = typeof leadershipEn

export const leadershipAr: LeadershipCopy = {
  metaTitle: 'القيادة · الجماعة الهندسية',
  metaDescription: 'قيادة الجماعة الهندسية: إدارتها العليا، ورئيس كل لجنة وفريق ومساعده.',
  eyebrow: 'القيادة',
  title: 'مَن يقودون الجماعة.',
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
  closingBody: 'ينضم الأعضاء إلى اللجان والفرق مباشرةً من ملفهم الشخصي. انضم إلى الجماعة، وابحث عن مكانك فيها.',
  closingJoin: 'انضم إلى الجماعة',
  closingAbout: 'عن الجماعة',
}
