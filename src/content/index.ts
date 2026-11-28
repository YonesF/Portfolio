/** Single entry point for content plus small derived lookups. */
import { profile, site } from './profile.ts';
import { skillTree, skillById } from './skills.ts';
import { projects } from './projects.ts';
import { journey, journeySorted } from './journey.ts';
import { arsenal } from './arsenal.ts';
import { achievements } from './achievements.ts';
import type { Project } from './types.ts';

export { profile, site, skillTree, skillById, projects, journey, journeySorted, arsenal, achievements };
export type * from './types.ts';
export type { SkillId } from './skills.ts';
export type { AchievementId } from './achievements.ts';

const allProjects: readonly Project[] = projects;

/** Projects that used a skill node. */
export function projectsUsingSkill(skillId: string): Project[] {
  return allProjects.filter((p) => p.skills.includes(skillId));
}

/** Projects matching an arsenal item's tech tags / skill ids. */
export function projectsUsingItem(match: readonly string[]): Project[] {
  return allProjects.filter((p) =>
    match.some((m) => (m === 'github-link' ? Boolean(p.links.github) : p.tech.includes(m) || p.skills.includes(m))),
  );
}

export const navSections = [
  { id: 'about', label: 'About', lore: 'Character' },
  { id: 'skills', label: 'Skills', lore: 'Skill Tree' },
  { id: 'projects', label: 'Projects', lore: 'Quest Log' },
  { id: 'journey', label: 'Experience', lore: 'Journey' },
  { id: 'arsenal', label: 'Tools', lore: 'Arsenal' },
  { id: 'contact', label: 'Contact', lore: 'Bonfire' },
] as const;
