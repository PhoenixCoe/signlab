import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the site works under any GitHub Pages address.
  base: './',
  plugins: [react(), tailwindcss()],
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 },
  // harfbuzzjs uses top-level await and finds its .wasm beside itself.
  optimizeDeps: { exclude: ['harfbuzzjs'] },
});
