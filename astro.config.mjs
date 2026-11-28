// @ts-check
import { defineConfig } from 'astro/config';

/**
 * Defaults to GitHub Pages (https://yonesf.github.io/Portfolio/).
 * Override with SITE_URL and BASE_PATH (e.g. BASE_PATH=/) when deploying
 * to a custom domain or root host.
 */
const site = process.env.SITE_URL || 'https://yonesf.github.io';
const base = process.env.BASE_PATH ?? '/Portfolio';

export default defineConfig({
  site,
  base,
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
