import type { Profile } from './types.ts';
import { withBase } from '../lib/url.ts';

/**
 * Personal details. Everything here is shown on the site and inside
 * Adventure Mode. Fields marked optional are hidden until you fill them in;
 * in `npm run dev` they show a dashed placeholder so you can spot them.
 */
export const profile: Profile = {
  name: 'Yones Feili',
  title: 'Junior Developer',
  focus: ['GIS', 'Data', 'AI'],
  location: 'Kristiansand, Norway',
  intro: 'Welcome to my portfolio, traveler. Step through the gates and begin your fairytale.',
  bio: [
    "Hello! I'm a 21-year-old IT and Information Systems student at UiA with a passion for AI and building cool projects.",
    'Growing up, I was always fascinated by tech and sci-fi movies like The Terminator, The Matrix, and Iron Man, and spent countless hours gaming on PS2, PS3, PS4, Xbox 360, and PC — sparking a lifelong curiosity for how technology works under the hood.',
    "Since the AI boom, that passion has only grown stronger. I build something every day — not just to sharpen my skills, but to turn whatever idea comes to mind into something real. That's what I love most about engineering: there are no barriers to what you can imagine and create.",
  ],
  age: 21,
  current: {
    role: 'Technician',
    org: 'Kartverket',
    note: 'Working on Ratio, an AI-based personal finance advisor (RAG, agentic AI, MCP).',
  },
  email: 'yonesmf@uia.no',
  phone: { display: '+47 994 92 005', href: 'tel:+4799492005' },
  socials: [
    { label: 'GitHub', handle: '@YonesF', href: 'https://github.com/YonesF', icon: 'github' },
    { label: 'LinkedIn', handle: 'Yones Feili', href: 'https://www.linkedin.com/in/yones-m-44616536a', icon: 'linkedin' },
  ],
  cv: withBase('/assets/Yones-Feili-CV.pdf'),
  portrait: { src: withBase('/assets/yones.webp'), width: 700, height: 934, alt: 'Portrait of Yones Feili' },
  languages: ['Norwegian (fluent)', 'English (fluent)'],
  passions: ['Programming', 'GIS and maps', 'Artificial intelligence'],
  objectives: [
    'Keep building Ratio at Kartverket as a part-time technician',
    "Finish my Bachelor's in IT and Information Systems at UiA (2027)",
  ],
  // TODO(Yones): a few words about how you work, e.g. "Calm under pressure".
  personality: undefined,
  // TODO(Yones): one or two sentences on how you like to build software.
  philosophy: undefined,
};

export const site = {
  title: `${profile.name} — ${profile.title}`,
  description:
    'Portfolio of Yones Feili, a junior developer and IT & Information Systems student at UiA building 3D web-GIS, AI assistants, databases and full-stack web apps.',
  /** Shown in the footer. */
  credit: 'Hand-placed pixels, Astro and a little TypeScript.',
};
