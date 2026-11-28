const rawBase = import.meta.env.BASE_URL ?? '/Portfolio';

export const BASE_PREFIX = rawBase === '/' ? '' : rawBase.replace(/\/+$/, '');

/** Prefixes a root-relative path with the configured Astro base path. */
export function withBase(path: string): string {
  if (!path.startsWith('/')) return path;
  if (BASE_PREFIX && (path === BASE_PREFIX || path.startsWith(`${BASE_PREFIX}/`))) return path;
  return `${BASE_PREFIX}${path}`;
}
