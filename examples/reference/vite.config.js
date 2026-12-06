import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  root: path('./'),
  base: './',
  plugins: [vue()],
  server: { watch: { usePolling: process.env.VAUST_WATCH_POLLING === '1' } },
  build: { outDir: path('../../dist/reference'), emptyOutDir: true },
});
