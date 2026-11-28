import type { SkillBranch } from './types.ts';

/**
 * The skill tree. Branches are categories; nodes are abilities. Notes say
 * what the skill covers — there are deliberately no levels or percentages.
 * Concrete tools (languages, frameworks, databases) live in arsenal.ts.
 */
export const skillTree = [
  {
    id: 'gis',
    lore: 'Cartography',
    name: 'GIS & Geospatial',
    icon: { shape: 'compass', ramp: 'frost' },
    skills: [
      { id: 'web-gis', name: 'Web-GIS', note: 'Interactive maps in the browser, from data layers to the interface around them.' },
      { id: '3d-maps', name: '3D terrain & maps', note: '3D buildings and terrain for geospatial scenes.' },
      { id: 'geosearch', name: 'Geosearch', note: 'Finding places and features by name or location.' },
      { id: 'routing', name: 'Route calculation', note: 'Shortest routes to a destination, such as the nearest shelter.' },
      { id: 'spatial-analysis', name: 'Spatial analysis', note: 'Asking questions of geodata — proximity, coverage, change over time.' },
      { id: 'geodata', name: 'Geodata', note: 'Working with spatial datasets, coordinate systems and open map data.' },
    ],
  },
  {
    id: 'ai',
    lore: 'Arcane Arts',
    name: 'AI & Data Science',
    icon: { shape: 'orb', ramp: 'mystic' },
    skills: [
      { id: 'llm', name: 'LLMs & prompting', note: 'Designing prompts and conversations for large language models.' },
      { id: 'rag', name: 'RAG pipelines', note: 'Retrieval-augmented generation: grounding a model in your own documents.' },
      { id: 'embeddings', name: 'Embeddings', note: 'Vector representations for semantic search and retrieval.' },
      { id: 'retrieval', name: 'Retrieval & chunking', note: 'Splitting and indexing text so the right context is found.' },
      { id: 'agentic', name: 'Agentic AI & MCP', note: 'Agent architectures and the Model Context Protocol for tool use.' },
      { id: 'computer-vision', name: 'Computer vision', note: 'Detection and tracking in video with models like RF-DETR and ByteTrack.' },
      { id: 'ai-dev', name: 'AI-assisted development', note: 'Using AI tools in the development workflow.' },
      { id: 'prototyping', name: 'Rapid prototyping', note: 'Getting an idea working quickly enough to test it.' },
    ],
  },
  {
    id: 'frontend',
    lore: 'Craft',
    name: 'Frontend & Web',
    icon: { shape: 'quill', ramp: 'gold' },
    skills: [
      { id: 'responsive', name: 'Responsive design', note: 'Layouts that work from phones to wide screens.' },
      { id: 'ui-ux', name: 'UI / UX design', note: 'Designing interfaces around what people need to do.' },
      { id: 'accessibility', name: 'Web accessibility', note: 'Semantic markup, keyboard support and readable contrast.' },
      { id: '3d-web', name: '3D on the web', note: 'Real-time 3D scenes in the browser with Three.js.' },
      { id: 'motion', name: 'Interface animation', note: 'Purposeful motion with GSAP and CSS.' },
    ],
  },
  {
    id: 'backend',
    lore: 'Engineering',
    name: 'Backend & Code',
    icon: { shape: 'gear', ramp: 'steel' },
    skills: [
      { id: 'system-design', name: 'System design', note: 'Structuring an application into parts that fit together.' },
      { id: 'rest', name: 'REST APIs', note: 'Designing and consuming HTTP APIs.' },
      { id: 'validation', name: 'Data validation', note: 'Making sure only valid data gets into the system.' },
      { id: 'rbac', name: 'Role-based access', note: 'Who may see and change what.' },
      { id: 'security', name: 'Web security', note: 'Protecting web applications and their users.' },
    ],
  },
  {
    id: 'data',
    lore: 'The Archives',
    name: 'Database & Modeling',
    icon: { shape: 'tablet', ramp: 'bone' },
    skills: [
      { id: 'modeling', name: 'UML / ER modeling', note: 'Modeling a domain before building it.' },
      { id: 'normalization', name: 'Normalization', note: 'Structuring tables to avoid duplicated and inconsistent data.' },
      { id: 'integrity', name: 'Data integrity', note: 'Constraints and keys that keep data correct.' },
      { id: 'traceability', name: 'Traceability', note: 'Recording who changed what, and when.' },
      { id: 'queries', name: 'Query design', note: 'Writing SQL that answers the question efficiently.' },
    ],
  },
  {
    id: 'workflow',
    lore: 'Fellowship',
    name: 'Cloud & Workflow',
    icon: { shape: 'crystal', ramp: 'frost' },
    skills: [
      { id: 'cicd', name: 'CI/CD pipelines', note: 'Automated builds and deployments with GitHub Actions.' },
      { id: 'qa', name: 'Quality assurance', note: 'Testing and reviewing before anything ships.' },
      { id: 'teamwork', name: 'Team collaboration', note: 'Working in project teams with Git, reviews and shared goals.' },
      { id: 'norwegian', name: 'Norwegian', note: 'Fluent.' },
      { id: 'english', name: 'English', note: 'Fluent.' },
    ],
  },
] as const satisfies readonly SkillBranch[];

export type SkillId = (typeof skillTree)[number]['skills'][number]['id'];

export const skillById = new Map<string, { branch: SkillBranch; skill: SkillBranch['skills'][number] }>(
  skillTree.flatMap((branch) => branch.skills.map((skill) => [skill.id, { branch, skill }] as const)),
);
