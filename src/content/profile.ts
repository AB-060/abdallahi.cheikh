/**
 * All personal content of the portfolio lives here.
 *
 * Every entry is sourced: either from the brief that defined this site or from the README of the
 * project itself (see `source`). Optional fields that are empty are simply not rendered, so nothing
 * on the page is a placeholder or an invention. Fill them in to make them appear.
 */

export interface LinkItem {
  label: string;
  href: string;
}

export interface Project {
  id: string;
  name: string;
  year?: string;
  kind: string;
  description: string;
  highlights: string[];
  tech: string[];
  /** paths under /public, e.g. "/projects/chemam-1.webp" */
  screenshots: string[];
  github?: string;
  /** only set when the project is actually deployed */
  live?: string;
  /** private / team repositories: shown instead of a link */
  note?: string;
  source: string;
}

export const profile = {
  name: 'ABDALLAHI MED SIDINA',
  nameWords: ['ABDALLAHI', 'MED', 'SIDINA'] as const,
  shortName: 'Abdallahi',
  domains: ['Cybersecurity', 'Network Security', 'Software Development'],

  /** Page 01: introduction (text supplied by the owner, verbatim) */
  intro: {
    welcome: 'WELCOME TO MY DIGITAL WORLD',
    tagline: 'A space where technology, creativity and curiosity come together.',
    name: 'ABDALLAHI MED SIDINA',
    roles: ['Developer', 'Cybersecurity Enthusiast', 'Network Security Student'],
    statement: 'Building digital experiences, exploring technology and turning ideas into reality.',
    cta: 'PRESS ENTER',
  },

  /** Page 02: identity (text supplied by the owner, verbatim) */
  identity: {
    question: 'WHO AM I?',
    paragraphs: [
      "I'm Abdallahi Med Sidina, a developer passionate about technology, cybersecurity and digital innovation.",
      'I enjoy understanding how systems work, building applications and exploring the world of networks and information security.',
    ],
    heading: 'MY IDENTITY',
    pillars: [
      { title: 'DEVELOPMENT', text: 'Creating applications and digital solutions.' },
      { title: 'CYBERSECURITY', text: 'Exploring digital security and system protection.' },
      { title: 'NETWORKING', text: 'Understanding networks, infrastructure and connectivity.' },
      { title: 'INNOVATION', text: 'Learning, experimenting and building new ideas.' },
    ],
    motto: 'ALWAYS LEARNING. ALWAYS BUILDING.',
    location: 'Based in Mauritania.',
  },

  about: {
    intro:
      'I work where security meets software. I study how networks and systems can be attacked, and how to defend them, and I build cross-platform mobile apps end to end.',
    background: [
      'Cross-platform mobile development in Flutter and Dart, with Supabase handling auth, a Postgres database with row-level security, storage and realtime.',
      'Shipped as source on GitHub: an agriculture platform for Mauritania, a six-game hub with AI opponents, a notes app with native home-screen widgets, and a services marketplace built as a team.',
      'Phone-number authentication with SMS one-time codes, with secrets kept server-side in edge functions rather than inside the app.',
    ],
    /** Fill in to display an Education block, e.g. { title: '…', place: '…', period: '…' } */
    education: [] as { title: string; place: string; period?: string }[],
    interests: [
      'Offensive and defensive security',
      'Networks and infrastructure',
      'Mobile products built for local needs',
      'Game logic and AI opponents',
      'Real-time 3D on the web',
    ],
  },

  skills: [
    { group: 'Security', items: ['Cybersecurity', 'Network Security'] },
    { group: 'Networks', items: ['Networking technologies'] },
    { group: 'Software', items: ['Software Development', 'Flutter', 'React Native', 'Supabase'] },
  ],
  /** words orbiting the avatar in the skills scene */
  skillRing: ['CYBERSECURITY', 'NETWORK SECURITY', 'SOFTWARE DEVELOPMENT', 'FLUTTER', 'REACT NATIVE', 'SUPABASE', 'NETWORKING'],
  /** tools evidenced by the project READMEs */
  toolbelt: ['Dart', 'Provider', 'Postgres + RLS', 'Supabase Realtime', 'Edge Functions', 'Git'],

  projects: [
    {
      id: 'chemam',
      name: 'Chemam',
      kind: 'Mobile platform · Flutter',
      description:
        'One platform connecting the actors of Mauritanian agriculture: farmers, owners of agricultural equipment, and buyers.',
      highlights: [
        'Sign-in with a Mauritanian phone number and SMS one-time code',
        'Role-based spaces for farmers, equipment owners and buyers',
        'Animated intro: falling drop, splash and a growing plant',
      ],
      tech: ['Flutter', 'Dart', 'Supabase', 'RLS', 'TextBelt SMS', 'SharedPreferences'],
      screenshots: [],
      github: 'https://github.com/AB-060/Chemam',
      source: '~/projects/chemam/README.md',
    },
    {
      id: 'eindak',
      name: 'Eindak',
      kind: 'Services marketplace · team project',
      description:
        'Connects clients with service providers in Mauritania (transport, delivery, cleaning, plumbing, electrical work), with built-in chat.',
      highlights: [
        'Chat with text, photos, video and voice messages',
        'The app talks directly to Supabase: auth, database, storage, realtime',
        'SMS one-time codes sent through a Supabase Edge Function hook, keeping secrets out of the app',
      ],
      tech: ['Flutter', 'Provider', 'Supabase', 'Postgres', 'Realtime', 'Edge Functions'],
      screenshots: [],
      note: 'Team repository (private)',
      source: '~/projects/eindakApp/README.md',
    },
    {
      id: 'game-hub',
      name: 'Game Hub',
      kind: 'Mobile games · Flutter',
      description:
        'Six playable mini-games in one Flutter app (chess, Baloot, Ludo, tic-tac-toe, memory and snake) with no external game engine.',
      highlights: [
        'Full chess engine with a three-level minimax / alpha-beta AI',
        'Shared architecture per game: models, engine, services, UI',
        'Auto-save, persistent statistics and a responsive layout tested on five screen sizes',
      ],
      tech: ['Flutter', 'Dart', 'Minimax', 'Alpha-beta'],
      screenshots: [],
      github: 'https://github.com/AB-060/game-hub',
      source: '~/projects/game-hub/README.md',
    },
    {
      id: 'block-notes',
      name: 'Block-Notes',
      kind: 'Mobile app · Flutter',
      description: 'A note-taking app with live search, per-note colours and sorting, plus native home-screen widgets.',
      highlights: [
        'Real-time search by title or content',
        'Home-screen widget on Android and iOS showing the note count and latest note',
        'Sort by date or title',
      ],
      tech: ['Flutter', 'Provider', 'home_widget', 'WidgetKit'],
      screenshots: [],
      github: 'https://github.com/AB-060/Block-Notes',
      source: '~/projects/Block-Notes/README.md',
    },
    {
      id: 'portfolio',
      name: 'Digital Twin',
      kind: 'This website · 3D',
      description:
        'A 3D digital twin of me, fitted from my own photos with a fully scripted Blender pipeline, and the cinematic WebGL experience you are scrolling through.',
      highlights: [
        'Face fitted to photo landmarks to within about 1 mm, with multi-view refinement',
        'Rigged and animated: idle breathing, smoking gesture, smoke morph targets',
        'React Three Fiber and GSAP ScrollTrigger camera journey',
      ],
      tech: ['Blender', 'Python', 'MediaPipe', 'Three.js', 'React Three Fiber', 'GSAP'],
      screenshots: ['/images/avatar-closeup.webp', '/images/avatar-hero.webp'],
      github: 'https://github.com/AB-060/abdallahi.cheikh',
      source: 'this repository',
    },
  ] as Project[],

  contact: {
    /** Fill in to show an e-mail link. Left empty on purpose: no public address was provided. */
    email: '',
    links: [{ label: 'GitHub', href: 'https://github.com/AB-060' }] as LinkItem[],
  },
};

export type Profile = typeof profile;
