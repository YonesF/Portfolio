import type { Project } from './types.ts';
import type { SkillId } from './skills.ts';
import { withBase } from '../lib/url.ts';

type TypedProject = Omit<Project, 'skills'> & { skills: readonly SkillId[] };

/**
 * The quest log. Order matters: the first `main` project is featured.
 * Images live in /public/assets. `challenges` is optional — add the hard
 * problems you solved and it appears in the case study automatically.
 */
export const projects = [
  {
    id: 'atlas',
    title: 'Atlas — Web-GIS for Emergency Preparedness',
    summary: 'A 3D web-GIS platform that helps citizens find the nearest shelter when time is critical.',
    year: '2026',
    category: 'Winner of the Expo Challenge',
    tier: 'main',
    badge: 'Winner',
    image: { src: withBase('/assets/project-atlas.webp'), alt: 'Atlas web-GIS showing 3D buildings and shelters on a map', width: 640, height: 362 },
    video: withBase('/assets/project-atlas.mp4'),
    description:
      'An interactive 3D web-GIS emergency preparedness platform that helps citizens locate the nearest shelter and emergency resource when time is critical.',
    contributions: [
      'Developed the 3D buildings and terrain',
      'Built filtering, geosearch and the resource overview',
      'Implemented route calculation to the nearest shelter',
      'My technical contribution was central to taking first place in the Expo Challenge',
    ],
    features: ['Nearest shelter and emergency resources', '3D buildings and terrain', 'Filtering and geosearch', 'Route calculation'],
    tech: ['MapLibre GL JS', 'PostGIS', 'JavaScript', '3D Web-GIS', 'Geosearch & Routing'],
    skills: ['web-gis', '3d-maps', 'geosearch', 'routing', 'spatial-analysis', 'geodata', 'teamwork'],
    links: { github: 'https://github.com/snbhansen/IS218' },
  },
  {
    id: 'renate-online',
    title: 'Renate Online — AI Help Centre for CreativeArt',
    summary: 'A help centre and RAG assistant that answers CreativeArt customers from the company’s own guides.',
    year: '2026',
    category: 'Expo winner — CreativeArt case',
    tier: 'main',
    badge: 'Winner',
    image: {
      src: withBase('/assets/project-renate-online.jpg'),
      alt: 'CreativeArt help centre with a search field and categories for sublimation, heat presses and vinyl',
      width: 800,
      height: 455,
    },
    gallery: [
      {
        src: withBase('/assets/project-renate-online-chat.jpg'),
        alt: 'Lena, the AI assistant, answering a printer question with step-by-step advice and links to the source guides',
        width: 800,
        height: 455,
      },
    ],
    description:
      'A help centre, AI assistant and staff console for creativeart.no. Customers browse server-rendered guides, and Lena — an AI assistant — answers from CreativeArt’s own documentation with sources and step-by-step troubleshooting, handing the conversation to a person for orders, payments and complaints.',
    contributions: [
      'Designed the service architecture: PHP owns the web and the data, Rust owns search, Python owns everything that talks to Claude',
      'Built the help centre in PHP 8.5 with Twig templates, Markdown rendering and pure CSS',
      'Built Lena in Python with FastAPI and the Anthropic API, streaming answers and handing over to staff',
      'Set up the Rust search service (axum) for hybrid keyword and vector search',
      'Wrote JSON Schema contracts between the services, checked by contract tests',
      'Containerised everything with Docker Compose behind one quality gate: PHPUnit, PHPStan, pytest, ruff and clippy',
    ],
    features: [
      'Help centre with categories and articles rendered from Markdown guides',
      'AI assistant that answers from the guides, with sources and step-by-step troubleshooting',
      'Handover to a person for orders, payments and complaints',
      'Privacy by design: visitors are not users, and only an HMAC of the device token is stored',
    ],
    challenges: [
      'The source guides contradicted each other in places, and an assistant would repeat that — so the content was audited and the conflicts mapped before it reached Lena',
      'Three languages for a small team, kept manageable with strict service boundaries, JSON Schema contracts and a single quality gate',
    ],
    tech: ['PHP 8.5', 'Twig', 'Rust', 'Python', 'Docker', 'MySQL', 'RAG', 'Claude API', 'Pure CSS'],
    skills: ['rag', 'llm', 'agentic', 'system-design', 'rest', 'security', 'validation', 'qa', 'ui-ux'],
    links: {
      github: 'https://github.com/YonesF/Renate-Online/tree/L%C3%B8sning-utkast',
      demo: 'https://yonesf.github.io/Renate-Online/',
    },
  },
  {
    id: 'kartverket-nrl',
    title: 'Kartverket NRL System',
    summary: 'A relational database system for reporting and managing aviation obstacles.',
    year: '2025',
    category: 'Database engineering',
    tier: 'quest',
    image: { src: withBase('/assets/project-kartverket.webp'), alt: 'Kartverket NRL obstacle reporting system', width: 640, height: 340 },
    video: withBase('/assets/project-kartverket.mp4'),
    description:
      'Designed and implemented a relational database system for reporting, validating and managing aviation obstacles in the National Register of Aviation Obstacles (NRL), with role-based access control, data validation and full traceability.',
    contributions: [
      'Designed and implemented the relational database',
      'Went from UML/ER modeling and normalization to SQL queries',
      'Built the physical MariaDB implementation',
    ],
    features: ['Reporting and validating obstacles', 'Role-based access control', 'Data validation', 'Full traceability'],
    tech: ['C#', '.NET', 'SQL', 'MariaDB', 'UML / ER', 'Database architecture'],
    skills: ['modeling', 'normalization', 'integrity', 'traceability', 'queries', 'rbac', 'validation', 'system-design', 'teamwork'],
    links: { github: 'https://github.com/IsakJG/IT-2025-Kartverket' },
  },
  {
    id: 'globuskart',
    title: 'Globuskart — 3D Geospatial Platform',
    summary: 'Real-time data, sea-level rise simulation and spatial analysis over Kristiansand in 3D.',
    year: '2026',
    category: 'Cloud & geospatial visualization',
    tier: 'quest',
    image: { src: withBase('/assets/globus-1.webp'), alt: 'Globuskart 3D view of Kristiansand with terrain and buildings', width: 920, height: 562 },
    gallery: [{ src: withBase('/assets/globus-2.webp'), alt: 'Globuskart sea-level rise simulation', width: 920, height: 434 }],
    description:
      'An interactive 3D geospatial solution for real-time data, sea-level rise simulation and spatial analysis over Kristiansand with terrain and 3D buildings. Deployed on Azure Static Web Apps with automated CI/CD pipelines via GitHub Actions.',
    features: ['Real-time data', 'Sea-level rise simulation', 'Spatial analysis', 'Terrain and 3D buildings'],
    tech: ['Geodata', '3D visualization', 'Azure Static Web Apps', 'GitHub Actions', 'CI/CD'],
    skills: ['geodata', 'spatial-analysis', '3d-maps', 'web-gis', 'cicd'],
    links: { github: 'https://github.com/YonesF/Et-Globus-kartprosjekt' },
  },
  {
    id: 'luksuseiendom',
    title: 'LuksusEiendom Studio',
    summary: 'A live real-estate platform that uses generative AI to enhance property photography.',
    year: '2026',
    category: 'Live commercial product',
    tier: 'quest',
    badge: 'Live',
    image: { src: withBase('/assets/project-luksuseiendom.webp'), alt: 'LuksusEiendom Studio website', width: 640, height: 360 },
    video: withBase('/assets/project-luksuseiendom.mp4'),
    description:
      'A visual real-estate platform that uses generative AI to enhance property photography. Co-developed the product from concept to production delivery.',
    contributions: ['UX/UI design', 'AI workflow integration', 'Responsive frontend', 'Quality assurance', 'Web security'],
    tech: ['Product development', 'Generative AI', 'UX/UI', 'Web security', 'Frontend'],
    skills: ['ui-ux', 'responsive', 'security', 'qa', 'ai-dev', 'prototyping'],
    links: { live: 'https://luksuseiendomstudio.no/' },
  },
  {
    id: 'scanting',
    title: 'ScanTing — Real-Time Video Analytics',
    summary: 'Detects, tracks and counts pedestrians and vehicles in live video — privacy by design.',
    year: '2026',
    category: 'Real-time computer vision',
    tier: 'side',
    image: { src: withBase('/assets/project-scanting.webp'), alt: 'ScanTing tracking pedestrians and vehicles in a video feed', width: 800, height: 450 },
    video: withBase('/assets/project-scanting.mp4'),
    description:
      'A computer vision system that detects, tracks and counts pedestrians and vehicles in real-time video streams while estimating speed and height. Built with open-source models (RF-DETR and ByteTrack) and privacy by design: only anonymous counts are stored.',
    features: ['Detection, tracking and counting', 'Speed and height estimation', 'Only anonymous counts are stored'],
    tech: ['Python', 'RF-DETR', 'ByteTrack', 'Computer vision', 'Real-time AI'],
    skills: ['computer-vision', 'prototyping'],
    links: {},
  },
  {
    id: 'symito',
    title: 'SYMITO — Bachelor Group Platform',
    summary: 'An interactive 3D showcase of our bachelor group for partner companies.',
    year: '2026',
    category: 'Interactive 3D web showcase',
    tier: 'side',
    image: { src: withBase('/assets/project-symito.webp'), alt: 'SYMITO 3D showcase website', width: 640, height: 360 },
    video: withBase('/assets/project-symito.mp4'),
    description:
      'Interactive showcase website built for our bachelor group SYMITO for REFRESHIT, letting partner companies explore our team profiles, introductory film and a 3D carousel of our software projects.',
    features: ['Team profiles', 'Introductory film', '3D carousel of projects'],
    tech: ['React', 'Three.js', 'GSAP', 'Vite', '3D web'],
    skills: ['3d-web', 'motion', 'responsive', 'teamwork'],
    links: { github: 'https://github.com/taikiyakitaiyaki/IS-310_Prosjektgjennomforing' },
  },
  {
    id: 'plant-det',
    title: 'Plant det! — Hyperlocal Garden Guide',
    summary: 'A garden assistant tuned to your address, weather, hardiness zone and soil.',
    year: '2026',
    category: 'Weather API & geodata',
    tier: 'side',
    image: { src: withBase('/assets/project-plantdet.webp'), alt: 'Plant det! garden guide', width: 800, height: 450 },
    video: withBase('/assets/project-plantdet.mp4'),
    description:
      'Hyperlocal garden assistant tailored to your address, combining real-time Yr weather data, Norwegian hardiness zones (H1–H8), soil type and sun conditions — with automated alerts for frost, heavy rain, drought or pests.',
    features: ['Real-time Yr weather data', 'Hardiness zones H1–H8', 'Soil and sun conditions', 'Alerts for frost, rain, drought and pests'],
    tech: ['Yr Weather API', 'Geodata', 'Hardiness zones', 'JavaScript'],
    skills: ['geodata', 'rest', 'responsive'],
    links: {},
  },
  {
    id: 'treningen',
    title: 'Treningen — Gamified Workout Tracker',
    summary: 'Log workouts, learn exercises and keep motivation up with XP and streaks.',
    year: '2026',
    category: 'Fitness web application',
    tier: 'side',
    image: { src: withBase('/assets/project-treningen.webp'), alt: 'Treningen workout tracker', width: 800, height: 450 },
    video: withBase('/assets/project-treningen.mp4'),
    description:
      'Workout tracking web application for logging training sessions, learning exercises through video guides and calculating BMI and recommended routines — complete with XP levels and streaks to keep motivation high.',
    features: ['Session logging', 'Exercise video guides', 'BMI and routine recommendations', 'XP levels and streaks'],
    tech: ['JavaScript', 'Gamification (XP & streaks)', 'Responsive UI', 'Workout analytics'],
    skills: ['ui-ux', 'responsive'],
    links: {},
  },
] as const satisfies readonly TypedProject[];
