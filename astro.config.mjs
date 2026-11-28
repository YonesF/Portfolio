// @ts-check
import { defineConfig } from 'astro/config';

/**
 * Set SITE_URL to the production origin (e.g. https://yonesfeili.no) when
 * building for deployment: it is used for the canonical URL, Open Graph
 * image and sitemap. Without it the site still builds and works.
 */
const site = process.env.SITE_URL || 'https://example.com';

export default defineConfig({
  site,
  // The existing host serves dist/client (see dist/server/index.js).
  outDir: './dist/client',
  publicDir: './public',
  compressHTML: true,
  devToolbar: { enabled: false },
  build: {
    format: 'file',
    inlineStylesheets: 'always',
    assets: '_astro',
  },
  vite: {
    build: {
      cssCodeSplit: true,
      target: 'es2022',
    },
  },
});
