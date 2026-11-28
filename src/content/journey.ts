import type { JourneyEntry } from './types.ts';
import { withBase } from '../lib/url.ts';

/**
 * Experience, education, certifications and milestones. Shown oldest to
 * newest on the journey map (sorted by `sort`, which is never displayed).
 */
export const journey: readonly JourneyEntry[] = [
  {
    id: 'tangen',
    kind: 'education',
    title: 'Higher Education Qualification',
    org: 'Tangen videregående skole',
    period: '2021 – 2024',
    sort: '2021',
    meta: 'Studiespesialisering',
    description: 'General university admissions certification with a focus on mathematics, languages, sciences and analytical work.',
    logo: withBase('/assets/logos/tangen.png'),
    landmark: 'school',
  },
  {
    id: 'shell',
    kind: 'work',
    title: 'Service Employee',
    org: 'Shell Walhalla',
    period: '2023 – 2024',
    sort: '2023',
    meta: 'Customer service & operations',
    description:
      'Handled register operations, inventory restocking and customer needs, running the station independently during high-activity periods.',
    logo: withBase('/assets/logos/shell.svg'),
    landmark: 'outpost',
  },
  {
    id: 'uia',
    kind: 'education',
    title: "Bachelor's Degree, IT and Information Systems",
    org: 'University of Agder (UiA)',
    period: '2024 – 2027',
    sort: '2024',
    meta: '3rd year',
    description:
      'Focused on software development, relational databases, GIS and system architecture.',
    logo: withBase('/assets/logos/uia.svg'),
    current: true,
    landmark: 'keep',
  },
  {
    id: 'pizzabakeren',
    kind: 'work',
    title: 'Kitchen & Customer Service',
    org: 'Pizzabakeren Rona',
    period: '2025 – Present',
    sort: '2025',
    meta: 'Part-time alongside IT studies',
    description:
      'Coordinating food production, logistics and customer service in busy shifts with a strong focus on quality, hygiene and teamwork.',
    logo: withBase('/assets/logos/pizzabakeren.png'),
    current: true,
    landmark: 'tavern',
  },
  {
    id: 'expo',
    kind: 'achievement',
    title: 'Winner of the Expo Challenge',
    org: 'Atlas — Web-GIS for Emergency Preparedness',
    period: '2026',
    sort: '2026-01',
    description: 'First place with Atlas, a 3D web-GIS platform that helps citizens find the nearest shelter.',
    project: 'atlas',
    landmark: 'banner',
  },
  {
    id: 'google-cyber',
    kind: 'certification',
    title: 'Foundations of Cybersecurity',
    org: 'Google',
    period: 'Issued May 2026',
    sort: '2026-05',
    meta: 'Credential ID SZKZR0ATD67J',
    logo: withBase('/assets/logos/google.svg'),
    landmark: 'shrine',
  },
  {
    id: 'microsoft-ai',
    kind: 'certification',
    title: 'AI Certification',
    org: 'Microsoft',
    period: 'Issued June 2026',
    sort: '2026-06',
    meta: 'Microsoft AI Skills Fest 2026',
    description:
      'Generative AI, modern foundation models, AI-assisted development workflows and cloud prototyping.',
    logo: withBase('/assets/logos/microsoft.svg'),
    landmark: 'shrine',
  },
  {
    id: 'kartverket',
    kind: 'work',
    title: 'Technician & Student Intern',
    org: 'Kartverket — Norwegian Mapping Authority',
    period: 'Aug 2026 – Present',
    sort: '2026-08',
    place: 'Kristiansand, Agder, Norway · Hybrid',
    roles: [
      {
        title: 'Technician',
        period: 'Nov 2026 – Present · Part-time',
        description:
          'After my internship period ended, I was given the opportunity to continue working on Ratio as a part-time technician at Kartverket.',
      },
      {
        title: 'Student Intern',
        period: 'Aug 2026 – Present · Internship',
        description:
          'Worked on Ratio, an AI-based personal finance advisor: an intelligent chatbot based on Retrieval-Augmented Generation (RAG), agentic AI architecture and the Model Context Protocol (MCP).',
        skills: 'AI & Prompt Engineering · Teamwork',
      },
    ],
    logo: withBase('/assets/logos/kartverket.svg'),
    current: true,
    landmark: 'tower',
  },
  {
    id: 'expo-creativeart',
    kind: 'achievement',
    title: 'Expo winner — CreativeArt case',
    org: 'Renate Online — AI help centre for CreativeArt.no',
    period: '2026',
    sort: '2026-11',
    description: 'Won with Renate Online, a help centre and AI assistant that answers CreativeArt customers from the company’s own guides.',
    project: 'renate-online',
    landmark: 'banner',
  },
];

export const journeySorted = [...journey].sort((a, b) => a.sort.localeCompare(b.sort));
