import { defineConfig } from 'vite';
// The Nym file is 18.5 MB and already built, so it is copied through as its own chunk.
export default defineConfig({ build: { outDir: 'dist', target: 'es2022', minify: false, modulePreload: false, chunkSizeWarningLimit: 20000 } });
