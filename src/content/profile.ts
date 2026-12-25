/**
 * All personal content of the portfolio lives here.
 *
 * Every entry is sourced: either from the brief that defined this site or from the README of the
 * project itself (see `source`). Optional fields that are empty are simply not rendered, so nothing
 * on the page is a placeholder or an invention. Fill them in to make them appear.
 */

export interface SocialLink {
  id: 'github' | 'instagram' | 'whatsapp';
  platform: string;
  handle: string;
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

export type SkillLevel = 'used' | 'exploring' | 'familiar';
export interface Skill {
  name: string;
  level: SkillLevel;
  /** where it can be seen: repository names (and what in them) */
  evidence?: string[];
}
export interface SkillCategory {
  id: string;
  letter: string;
  title: string;
  /** the 3D word for this category in the skills ring */
  ring: string;
  icon: 'code' | 'layout' | 'server' | 'phone' | 'chip' | 'database' | 'shield' | 'network' | 'terminal';
  items: Skill[];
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
    heading: 'ABOUT ME',
    /** first paragraph is the lead */
    paragraphs: [
      "I'm Abdallahi Med Sidina, a developer passionate about software engineering, cybersecurity and network technologies.",
      'I enjoy designing and building digital solutions, exploring programming languages, understanding complex systems and solving technical challenges.',
      'My interests span application development, systems programming, network infrastructure and information security.',
      'I believe in writing clean code, understanding the technology behind every solution and continuously improving my engineering skills.',
    ],
    approachHeading: 'MY APPROACH',
    approach: [
      'Engineering mindset.',
      'Problem-solving oriented.',
      'Clean and maintainable code.',
      'Continuous technical learning.',
      'Security-conscious development.',
      'Building practical solutions.',
    ],
    fieldsHeading: 'FIELDS I WORK AND STUDY IN',
    fields: [
      'Software engineering',
      'Application architecture',
      'Backend development',
      'Frontend development',
      'Mobile development',
      'Systems programming',
      'Cybersecurity',
      'Network engineering',
      'Database management',
    ],
    /** Fill in to display an Education block, e.g. { title: '…', place: '…', period: '…' } */
    education: [] as { title: string; place: string; period?: string }[],
  },

  /**
   * Skills, with an honest level for each one:
   * - used:      technologies and tools I have used in my projects. When the project is a public
   *              repository, `evidence` names it (checked against github.com/AB-060);
   * - exploring: started, not yet used in a finished project;
   * - familiar:  studied, not yet used in a project.
   */
  skillCategories: [
    {
      id: 'languages', letter: 'A', title: 'Programming languages', ring: 'LANGUAGES', icon: 'code',
      items: [
        { name: 'Dart', level: 'used', evidence: ['Chemam', 'game-hub', 'Block-Notes', 'brick-breaker'] },
        { name: 'TypeScript', level: 'used', evidence: ['VEYRO', 'SAHEL-SAT', 'this portfolio'] },
        { name: 'JavaScript', level: 'used', evidence: ['simulation-exe', 'Station'] },
        { name: 'Python', level: 'used', evidence: ['SAHEL-SAT (FastAPI backend)', 'this portfolio (Blender pipeline)'] },
        { name: 'PHP', level: 'used', evidence: ['Station'] },
        { name: 'Java', level: 'used', evidence: ['tp-springboot', 'Tp1_SOA'] },
        { name: 'SQL', level: 'used', evidence: ['Station (MySQL)', 'Chemam (Supabase / PostgreSQL)'] },
        { name: 'Bash', level: 'used', evidence: ['kali-scripts'] },
        { name: 'HTML5', level: 'used', evidence: ['simulation-exe', 'Station', 'this portfolio'] },
        { name: 'CSS3', level: 'used', evidence: ['simulation-exe', 'Station', 'this portfolio'] },
        { name: 'C', level: 'used' },
        { name: 'C++', level: 'used' },
        { name: 'Rust', level: 'used', evidence: ['VEYRO (security-core workspace)'] },
        { name: 'Go', level: 'familiar' },
      ],
    },
    {
      id: 'frontend', letter: 'B', title: 'Frontend development', ring: 'FRONTEND', icon: 'layout',
      items: [
        { name: 'HTML5', level: 'used', evidence: ['simulation-exe', 'Station', 'this portfolio'] },
        { name: 'CSS3', level: 'used', evidence: ['simulation-exe', 'Station', 'this portfolio'] },
        { name: 'JavaScript', level: 'used', evidence: ['simulation-exe', 'Station'] },
        { name: 'TypeScript', level: 'used', evidence: ['SAHEL-SAT', 'this portfolio'] },
        { name: 'React', level: 'used', evidence: ['this portfolio', 'SAHEL-SAT (Next.js)', 'VEYRO (React Native)'] },
        { name: 'Responsive Web Design', level: 'used', evidence: ['this portfolio'] },
        { name: 'UI/UX Implementation', level: 'used', evidence: ['this portfolio', 'SAHEL-SAT'] },
        { name: 'Modern Web Architecture', level: 'used', evidence: ['this portfolio (Vite, React Three Fiber)', 'SAHEL-SAT (Next.js App Router)'] },
      ],
    },
    {
      id: 'backend', letter: 'C', title: 'Backend development', ring: 'BACKEND', icon: 'server',
      items: [
        { name: 'REST APIs', level: 'used', evidence: ['SAHEL-SAT (FastAPI)'] },
        { name: 'Authentication', level: 'used', evidence: ['Station (sessions, bcrypt)', 'Chemam (SMS one-time codes)'] },
        { name: 'API Integration', level: 'used', evidence: ['SAHEL-SAT (Google Earth Engine)', 'Chemam (Supabase)'] },
        { name: 'Backend Architecture', level: 'used', evidence: ['SAHEL-SAT', 'Station'] },
        { name: 'Database Integration', level: 'used', evidence: ['Station', 'Chemam'] },
        { name: 'Server-side Programming', level: 'used', evidence: ['Station (PHP)', 'SAHEL-SAT (Python)'] },
        { name: 'Node.js', level: 'used', evidence: ['this portfolio (build and sync tools)'] },
      ],
    },
    {
      id: 'mobile', letter: 'D', title: 'Mobile development', ring: 'MOBILE', icon: 'phone',
      items: [
        { name: 'Flutter', level: 'used', evidence: ['Chemam', 'game-hub', 'Block-Notes', 'brick-breaker', 'flutter_quiz'] },
        { name: 'Dart', level: 'used', evidence: ['Chemam', 'game-hub', 'Block-Notes'] },
        { name: 'React Native', level: 'used', evidence: ['VEYRO (app foundation)'] },
        { name: 'Android Development', level: 'used', evidence: ['VEYRO (Kotlin host app)', 'Block-Notes (home-screen widget)'] },
        { name: 'Mobile UI Architecture', level: 'used', evidence: ['game-hub (models / engine / services / ui)', 'VEYRO'] },
        { name: 'State Management', level: 'used', evidence: ['Block-Notes (Provider)'] },
        { name: 'API Integration', level: 'used', evidence: ['Chemam (Supabase)'] },
      ],
    },
    {
      id: 'systems', letter: 'E', title: 'Systems programming', ring: 'SYSTEMS', icon: 'chip',
      items: [
        { name: 'C', level: 'used' },
        { name: 'C++', level: 'used' },
        { name: 'Rust', level: 'used', evidence: ['VEYRO (security-core workspace)'] },
        { name: 'Memory Management', level: 'used' },
        { name: 'Linux', level: 'used', evidence: ['kali-scripts'] },
        { name: 'System Programming', level: 'used' },
        { name: 'Shell Scripting', level: 'used', evidence: ['kali-scripts'] },
        { name: 'Operating Systems', level: 'familiar' },
      ],
    },
    {
      id: 'databases', letter: 'F', title: 'Databases', ring: 'DATABASES', icon: 'database',
      items: [
        { name: 'MongoDB', level: 'used' },
        { name: 'Firebase', level: 'used' },
        { name: 'Supabase', level: 'used', evidence: ['Chemam'] },
        { name: 'PostgreSQL', level: 'used', evidence: ['Chemam (through Supabase)'] },
        { name: 'SQL', level: 'used', evidence: ['Station (MySQL)', 'Chemam'] },
        { name: 'Database Design', level: 'used', evidence: ['Station', 'Chemam'] },
        { name: 'Data Modeling', level: 'used', evidence: ['Station', 'Chemam'] },
        { name: 'Authentication', level: 'used', evidence: ['Chemam (row-level security, OTP)', 'Station (sessions, bcrypt)'] },
        { name: 'Database Integration', level: 'used', evidence: ['Station', 'Chemam'] },
      ],
    },
    {
      id: 'security', letter: 'G', title: 'Cybersecurity', ring: 'SECURITY', icon: 'shield',
      items: [
        { name: 'Authentication and Access Control', level: 'used', evidence: ['Station (role-based access, bcrypt)', 'Chemam (row-level security)'] },
        { name: 'Application Security', level: 'used', evidence: ['VEYRO (threat model and security process)'] },
        { name: 'Network Security', level: 'used' },
        { name: 'Linux Security', level: 'used' },
        { name: 'System Hardening', level: 'used' },
        { name: 'Vulnerability Assessment', level: 'used' },
        { name: 'Security Testing', level: 'used' },
        { name: 'Basic Penetration Testing Concepts', level: 'used' },
      ],
    },
    {
      id: 'networking', letter: 'H', title: 'Networking & infrastructure', ring: 'NETWORKING', icon: 'network',
      items: [
        { name: 'GNS3', level: 'used', evidence: ['kali-scripts (install_gns3.sh)'] },
        { name: 'FortiGate', level: 'used', evidence: ['kali-scripts (FortiGate VM in GNS3)'] },
        { name: 'Zabbix', level: 'used', evidence: ['kali-scripts (zabbix_model_optimizer.sh)'] },
        { name: 'Network Monitoring', level: 'used', evidence: ['kali-scripts (Zabbix templates)'] },
        { name: 'TCP/IP', level: 'used' },
        { name: 'DNS', level: 'used' },
        { name: 'DHCP', level: 'used' },
        { name: 'VLANs', level: 'used' },
        { name: 'Routing', level: 'used' },
        { name: 'Switching', level: 'used' },
        { name: 'STP', level: 'used' },
        { name: 'EtherChannel', level: 'used' },
        { name: 'Firewalls', level: 'used' },
        { name: 'DMZ', level: 'used' },
        { name: 'VPN', level: 'used' },
        { name: 'Open vSwitch', level: 'used' },
      ],
    },
    {
      id: 'tools', letter: 'I', title: 'Development tools', ring: 'TOOLS', icon: 'terminal',
      items: [
        { name: 'Git', level: 'used', evidence: ['every repository'] },
        { name: 'GitHub', level: 'used', evidence: ['github.com/AB-060'] },
        { name: 'Linux', level: 'used', evidence: ['kali-scripts'] },
        { name: 'Kali Linux', level: 'used', evidence: ['kali-scripts'] },
        { name: 'VS Code', level: 'used', evidence: ['game-hub', 'brick-breaker (.vscode settings)'] },
        { name: 'Terminal', level: 'used', evidence: ['kali-scripts'] },
        { name: 'Command-line Tools', level: 'used', evidence: ['kali-scripts'] },
        { name: 'Android Studio', level: 'used' },
        { name: 'Docker', level: 'used' },
        { name: 'CI/CD Concepts', level: 'used' },
      ],
    },
  ] as SkillCategory[],
  /** words orbiting the avatar in the skills scene: one per category, same order */
  get skillRing(): string[] {
    return this.skillCategories.map((c) => c.ring);
  },

  /**
   * Projects come from GitHub (see src/content/github-projects.json, refreshed by
   * `npm run sync:github`, and refreshed again in the browser from the public API).
   */
  github: {
    user: 'AB-060',
    /** never listed: the profile README repository and this website (the 3D digital twin) */
    exclude: ['AB-060', 'abdallahi.cheikh'],
    /** listed first, in this order; every other repository follows by latest activity */
    featured: ['mauritania-desertification-monitor', 'VEYRO', 'Chemam', 'game-hub', 'Station', 'Block-Notes', 'kali-scripts'],
    /** display names taken from the repository's own README title */
    displayName: { 'mauritania-desertification-monitor': 'SAHEL-SAT' } as Record<string, string>,
    /** technologies named in each repository's README, file tree or topics */
    tech: {
      'mauritania-desertification-monitor': ['Next.js', 'React Three Fiber', 'Tailwind CSS', 'FastAPI', 'Python', 'Google Earth Engine'],
      VEYRO: ['React Native', 'TypeScript', 'Kotlin', 'Rust'],
      Chemam: ['Flutter', 'Dart', 'Supabase'],
      'game-hub': ['Flutter', 'Dart', 'Material 3', 'Minimax / alpha-beta'],
      Station: ['PHP', 'MySQL', 'JavaScript', 'Chart.js', 'Leaflet'],
      'Block-Notes': ['Flutter', 'Provider', 'home_widget', 'WidgetKit'],
      'kali-scripts': ['Bash', 'Kali Linux', 'GNS3', 'Packet Tracer', 'FortiGate', 'Zabbix'],
      'brick-breaker': ['Flutter', 'Dart'],
      'flutter-homescreen-widget': ['Flutter', 'Dart', 'home_widget', 'SharedPreferences'],
      flutter_quiz: ['Flutter', 'Dart'],
      Equilibre: ['Flutter', 'Dart'],
      Song: ['Flutter', 'Dart'],
    } as Record<string, string[]>,
  },

  /** projects that are not public GitHub repositories (shown after the GitHub ones) */
  otherProjects: [
    {
      id: 'eindak',
      name: 'Eindak',
      kind: 'Services marketplace · team project',
      description:
        'Connects clients with service providers in Mauritania (transport, delivery, cleaning, plumbing, electrical work), with built-in chat.',
      highlights: [],
      tech: ['Flutter', 'Provider', 'Supabase', 'Postgres', 'Realtime', 'Edge Functions'],
      screenshots: [],
      note: 'Team repository (private)',
      source: '~/projects/eindakApp/README.md',
    },
  ] as Project[],

  contact: {
    socials: [
      { id: 'github', platform: 'GitHub', handle: 'AB-060', href: 'https://github.com/AB-060' },
      { id: 'instagram', platform: 'Instagram', handle: 'abdallahi.sidina', href: 'https://www.instagram.com/abdallahi.sidina/' },
      { id: 'whatsapp', platform: 'WhatsApp', handle: '+22248115983', href: 'https://wa.me/22248115983' },
    ] as SocialLink[],
  },
};

export type Profile = typeof profile;
