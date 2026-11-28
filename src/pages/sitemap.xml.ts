import type { APIRoute } from 'astro';
import { withBase } from '../lib/url.ts';

/** One-page site: the sitemap lists the home page. Set SITE_URL for absolute URLs. */
export const GET: APIRoute = ({ site }) => {
  const origin = site?.href ?? 'https://yonesf.github.io';
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${new URL(withBase('/'), origin).href}</loc><changefreq>monthly</changefreq><priority>1.0</priority></url>
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
