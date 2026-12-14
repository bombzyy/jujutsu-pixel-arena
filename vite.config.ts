import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT) || 5173,
    strictPort: false,
  },
  preview: {
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT) || 4173,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
