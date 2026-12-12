import { defineConfig } from 'vite';
import { resolve } from 'path';

// Absolute site URL for canonical/Open Graph links: SITE_URL if set, otherwise Vercel's production domain.
const SITE = (process.env.SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
  || (process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`)
  || '').replace(/\/$/, '');

const seo = () => ({
  name: 'milliy-seo',
  // without a known domain (local builds) drop the canonical link; Open Graph tags fall back to relative paths
  transformIndexHtml: { order: 'pre', handler: (html) => (SITE ? html : html.replace(/\s*<link rel="canonical"[^>]*>/, '')).replaceAll('%SITE_URL%', SITE) },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n${SITE ? `Sitemap: ${SITE}/sitemap.xml\n` : ''}` });
    if (SITE) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n` });
  },
});

export default defineConfig({
  base: './',
  plugins: [seo()],
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html') } }, chunkSizeWarningLimit: 2000 },
  server: { port: 5180 },
});
