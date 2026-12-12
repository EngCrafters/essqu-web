import { pluralEn } from '../plural'
import { platformEn } from './platform-en'

/**
 * English interface copy. The Arabic dictionary has the same shape (TypeScript enforces it),
 * so a string added here must be translated before the project builds. Copy that belongs to a
 * piece of content (an event, a discipline, an activity) lives with that content instead.
 */
export const en = {
  meta: {
    title: 'Engineering Society — Sultan Qaboos University',
    description:
      'The Engineering Society at Sultan Qaboos University. Events, projects and achievements that bring engineers from every discipline together.',
    aboutTitle: 'About — Engineering Society',
    aboutDescription:
      'About the Engineering Society at Sultan Qaboos University: who we are, and how the society is organised.',
    archiveTitle: 'Previous Activities — Engineering Society',
    archiveDescription: 'Past editions of the Engineering Society’s programmes at Sultan Qaboos University.',
  },

  site: {
    name: 'Engineering Society',
    affiliation: 'Sultan Qaboos University',
    eyebrow: 'Engineering Society · Sultan Qaboos University',
  },

  common: {
    skipToContent: 'Skip to content',
    sample: 'Sample',
    preview: 'Preview',
    close: 'Close',
    opensInNewTab: '(opens in a new tab)',
    photoToCome: 'Photograph to come',
    toBeAnnounced: 'To be announced',
    /** Joins a date and a time: "Mon 12 Oct 2026, 16:00–18:00". */
    comma: ', ',
  },

  nav: {
    sectionsLabel: 'Sections',
    links: {
      events: 'Events',
      projects: 'Projects',
      disciplines: 'Disciplines',
      activities: 'Archive',
      about: 'About',
    },
    join: 'Join the Society',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    backToTop: ', back to top',
    home: ', home',
    language: 'Language',
    switchTo: 'Switch to English',
    homePage: 'Home',
    breadcrumb: 'Breadcrumb',
  },

  hero: {
    titleStart: 'Where ideas',
    titleEnd: 'take shape',
    lead: 'Find your people, turn ideas into real projects, and grow through experiences that shape the engineer you’re becoming.',
    exploreEvents: 'Explore Events',
    discoverProjects: 'Discover Projects',
    caption: 'Different disciplines, one society.',
  },

  stats: {
    title: 'The society at a glance',
    factsTitle: 'The society in brief',
    placeholder: 'Verified figure to come',
    pendingNote: 'Figures appear here once they are confirmed from the society’s records and the site’s analytics.',
    demoTag: 'Demo figure',
    demoNote: 'Demonstration figures for preview only, not verified society statistics.',
    yearRange: (from: number, to: number) => `${from} to ${to}`,
    seeNote: (n: number) => `(see note ${n})`,
    note: (n: number) => `Note ${n}:`,
    // Core ADR 0039: the default wording of each live figure (the dashboard may replace it).
    labels: {
      members: 'Society members',
      visitors: 'Website visitors',
      projects: 'Society projects',
      events: 'Society events',
      leaders: 'Leadership members',
    },
  },

  overview: {
    more: 'More about the society',
  },

  events: {
    title: 'Experiences worth showing up for.',
    sampleStrong: 'Sample listings.',
    sampleBody: 'No events have been published on the platform yet; these show how they will appear.',
    alsoComingUp: 'Also coming up',
    empty: 'No events are scheduled right now. Check back soon for new workshops and talks.',
    dateTime: 'Date and time',
    location: 'Location',
    featured: 'Featured',
    timezone: 'Oman time (UTC+4)',
    types: { workshop: 'Workshop', talk: 'Talk', 'site-visit': 'Site visit', competition: 'Competition' },
    registration: {
      open: 'Registration open',
      waitlist: 'Waitlist only',
      full: 'Full',
      not_open: 'Registration not open yet',
      closed: 'Registration closed',
      none: 'No registration needed',
      preview: 'Registration opens with Phase 1',
    },
    previewRegistration: 'Preview registration',
    previewFor: (label: string, title: string) => `${label} for ${title}`,
    /** Events published through the platform: the action follows the event's registration state. */
    actions: { open: 'Register', waitlist: 'Join the waitlist', full: 'View event', not_open: 'View event', closed: 'View event', none: 'View event' },
    unavailable: 'Events can’t be shown right now. Please check back shortly.',
  },

  projects: {
    title: 'Ideas our members turned into reality.',
    lead: 'Yesterday’s achievements inspire tomorrow’s innovations. Explore the work of our members and discover ideas that inspire the next generation.',
    noteStrong: 'Award-winning work.',
    noteBody: 'Projects recognised in the society’s exhibitions and beyond.',
    /** Shown after the note only while a card has no project page yet. */
    notePagesSoon: 'Full project pages are coming soon.',
    filterLabel: 'Filter projects by discipline',
    all: 'All',
    showingAll: (n: number) => `Showing all ${pluralEn(n, 'project', 'projects')}`,
    showingIn: (n: number, discipline: string) => `Showing ${pluralEn(n, 'project', 'projects')} in ${discipline}`,
    alsoInArchive: 'More projects',
    onlyOne: 'This is the only project in this discipline so far.',
    archiveOpens: 'Full project page coming soon',
    /** A linked card's cue: the whole card opens the project's page. */
    viewProject: 'View project',
    discipline: 'Discipline',
    year: 'Year',
    team: 'Team',
    teamOf: (n: number) => `Team of ${n}`,
  },

  disciplines: {
    title: 'Different disciplines. Shared ambition.',
    sampleProjects: 'Projects',
    sampleProjectsIn: (name: string) => `Projects in ${name}`,
  },

  activities: {
    title: 'Moments that bring us together.',
    lead: 'Programmes, gatherings and evenings where students learn, compete and celebrate together.',
    figuresStrong: 'Programme figures to come.',
    figuresBody: 'They’ll appear with each programme once the society confirms them.',
    photosStrong: 'Photographs and figures to come.',
    photosBody: 'They’ll appear with each programme once the society supplies and confirms them.',
    explorePrevious: 'Explore Previous Activities',
    previousEditions: 'Previous editions',
    date: 'Date',
    attendance: 'Attendance',
    attendees: (n: number, shown: string) => `${shown} ${n === 1 ? 'attendee' : 'attendees'}`,
    visitors: (n: number, shown: string) => `${shown} ${n === 1 ? 'visitor' : 'visitors'}`,
    slideOf: (i: number, n: number) => `${i} of ${n}`,
    showSlide: (i: number, title: string) => `Show slide ${i}: ${title}`,
    pause: 'Pause slideshow',
    play: 'Play slideshow',
  },

  leadership: {
    title: 'Meet the people leading the society.',
    rosterStrong: 'Roster to be announced.',
    rosterBody: 'Names, portraits and the current term will appear here once the society confirms them.',
    viewStructure: 'View the Full Society Structure',
    seniorLeadership: 'Senior leadership',
    vicePresidents: 'Vice Presidents',
    nameToBeAnnounced: 'Name to be announced',
    // Core ADR 0039: from the appointment system; nobody is named before an appointment.
    noneStrong: 'No leaders appointed yet.',
    noneBody: 'The Society’s leaders will appear here soon.',
  },

  structure: {
    title: 'How the society is organised',
    lead: 'Senior leadership sets the direction; committees and their teams carry the society’s work.',
    rosterStrong: 'Roster to be announced.',
    rosterBody:
      'Names, portraits, committee chairs and deputies will be added once the society confirms its current roster.',
    committees: 'Committees',
    teamsIn: (committee: string) => `Teams in the ${committee}`,
  },

  join: {
    title: 'Make your next idea a shared one',
    body: 'Every event you attend and every project you share stays on your profile, from your first year to graduation and beyond.',
    join: 'Join the Society',
    exploreEvents: 'Explore Events',
  },

  footer: {
    tagline: 'Where engineering students learn, build and belong.',
    studentSocietyAt: 'A student society at',
    squAlt: 'Sultan Qaboos University',
    follow: 'Follow the Society',
    linkToCome: 'Link to come',
    navLabel: 'Footer',
    copyright: (year: number, name: string, affiliation: string) => `© ${year} ${name}, ${affiliation}.`,
    previewSite: 'This website keeps growing. More is on the way.',
    groups: { society: 'Society', explore: 'Explore', community: 'Community' },
  },

  about: {
    title: 'About the society',
    lead: 'An engineering community founded by engineers who believe in the power of knowledge and collaboration. We bring different disciplines together to create, achieve, and pursue opportunities beyond the boundaries of our fields.',
  },

  archive: {
    eyebrow: 'Engineering Society Activities',
    title: 'Previous Activities',
    lead: 'The society’s story, edition by edition, sorted by programme and year.',
    regionLabel: 'Archive of previous activities',
    emptyTitle: 'No previous activities have been archived yet.',
    emptyBody:
      'As the society documents past editions of its programmes, each will be listed here by programme and year, with photographs where available.',
    back: 'Back to Activities',
    toBeArchived: 'Programmes to be archived',
    filterProgramme: 'Filter by programme',
    filterYear: 'Filter by year',
    allProgrammes: 'All programmes',
    allYears: 'All years',
    showing: (n: number) => `Showing ${pluralEn(n, 'edition', 'editions')}`,
    noMatch: 'No editions match these filters.',
    viewEdition: 'View this edition',
  },

  /** Everything beyond the homepage: see platform-en.ts. */
  platform: platformEn,
}

export type Dictionary = typeof en
