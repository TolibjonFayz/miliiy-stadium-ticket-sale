import { defineConfig } from 'vite';
import { resolve } from 'path';
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html') } }, chunkSizeWarningLimit: 2000 },
  server: { port: 5180 },
});
