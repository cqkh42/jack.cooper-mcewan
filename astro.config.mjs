import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://jack.cooper-mcewan.com',
  srcDir: './site',
  publicDir: './site/public',
  outDir: './_site',
  // cv.html rather than cv/index.html, so pages are served at /cv with no trailing slash.
  build: { format: 'file', inlineStylesheets: 'never', assets: '_astro' },
  vite: {
    plugins: [tailwindcss()],
    esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
    build: { assetsInlineLimit: 0 },
  },
});
