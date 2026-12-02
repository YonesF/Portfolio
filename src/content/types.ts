/**
 * Shapes of the portfolio content. Edit the data files next to this one
 * (profile.ts, skills.ts, projects.ts, journey.ts, arsenal.ts) — the
 * components and Adventure Mode both read from them.
 */

/** Item art available for icons (see scripts/art/items.ts). */
export type IconShape =
  | 'tome'
  | 'scroll'
  | 'potion'
  | 'gem'
  | 'orb'
  | 'quill'
  | 'compass'
  | 'key'
  | 'gear'
  | 'crystal'
  | 'map'
  | 'amulet'
  | 'chalice'
  | 'tablet';

export type IconRamp = 'gold' | 'red' | 'mystic' | 'ember' | 'steel' | 'frost' | 'moss' | 'bone';

export interface Icon {
  shape: IconShape;
  ramp: IconRamp;
}

export interface SocialLink {
  label: string;
  href: string;
  handle?: string;
  icon: 'github' | 'linkedin' | 'mail' | 'phone' | 'scroll';
}

export interface Profile {
  name: string;
  /** Short professional title, shown under the name. */
  title: string;
  focus: readonly string[];
  location: string;
  /** One or two sentences for the hero. */
  intro: string;
  /** Longer bio for the character profile. */
  bio: readonly string[];
  /** Shown as "Level" in the character sheet. Leave undefined to hide. */
  age?: number;
  current: { role: string; org: string; note: string };
  email: string;
  phone?: { display: string; href: string };
  socials: readonly SocialLink[];
  /** Path under /public, or undefined if you have no CV to share. */
  cv?: string;
  portrait: { src: string; width: number; height: number; alt: string };
  languages: readonly string[];
  passions: readonly string[];
  objectives: readonly string[];
  /** Optional — hidden on the live site until filled in. */
  personality?: readonly string[];
  /** Optional — hidden on the live site until filled in. */
  philosophy?: string;
}

export interface SkillNode {
  id: string;
  name: string;
  /** What the skill covers, in plain words. No proficiency levels. */
  note: string;
}

export interface SkillBranch {
  id: string;
  /** In-world name of the branch. */
  lore: string;
  /** Plain name recruiters will recognise. */
  name: string;
  icon: Icon;
  skills: readonly SkillNode[];
}

export interface ProjectImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Short caption shown in the Quest Archive gallery strip and Case Study modal. */
  caption?: string;
  /** Use 'contain' for portrait photos inside 16:9 frames so faces are never cropped. */
  fit?: 'cover' | 'contain';
  /** Optional CSS object-position (e.g. '50% 32%') for 4:3 group photos in 16:9 frames. */
  position?: string;
  /** 'photo' groups team/event photos into a side-by-side justified row in the Case Study. */
  kind?: 'ui' | 'photo';
}

export interface Project {
  id: string;
  title: string;
  /** One-line summary used on cards. */
  summary: string;
  year: string;
  category: string;
  /** main = featured, quest = standard card, side = compact card. */
  tier: 'main' | 'quest' | 'side';
  badge?: 'Winner' | 'Live';
  image: ProjectImage;
  gallery?: readonly ProjectImage[];
  /** Short screen recording, loaded only when the case study is opened. */
  video?: string;
  description: string;
  contributions?: readonly string[];
  features?: readonly string[];
  /** Optional — add the hard parts you solved; hidden until filled in. */
  challenges?: readonly string[];
  tech: readonly string[];
  /** Skill-tree nodes this project used (typed ids from skills.ts). */
  skills: readonly string[];
  /** github = source, live = production site, demo = a frontend-only demo. */
  links: { github?: string; live?: string; demo?: string };
}

export type JourneyKind = 'work' | 'education' | 'achievement' | 'certification';

export interface JourneyRole {
  title: string;
  period: string;
  description?: string;
  skills?: string;
}

export interface JourneyEntry {
  id: string;
  kind: JourneyKind;
  title: string;
  org: string;
  period: string;
  /** Internal sort key ("YYYY" or "YYYY-MM"); never displayed. */
  sort: string;
  place?: string;
  meta?: string;
  description?: string;
  roles?: readonly JourneyRole[];
  logo?: string;
  current?: boolean;
  /** Id of the project this entry is about (e.g. the quest that won). */
  project?: string;
  landmark: 'keep' | 'tower' | 'tavern' | 'outpost' | 'school' | 'shrine' | 'banner';
}

export interface ArsenalItem {
  id: string;
  name: string;
  kind: 'Language' | 'Framework' | 'Library' | 'Database' | 'Platform' | 'Tool' | 'Model';
  icon: Icon;
  description: string;
  /** Skill ids or tech names used to find the projects it was used in. */
  match: readonly string[];
}

export interface Achievement {
  id: string;
  title: string;
  hint: string;
  description: string;
  secret?: boolean;
}
