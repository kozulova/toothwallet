import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const REPOSITORY_ROOT = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => ({
  define: {
    // The API reads the same line of .env, so the two can never differ. The ID is public. Nothing
    // else from that file reaches the browser.
    'import.meta.env.VITE_GOOGLE_CLIENT_ID': JSON.stringify(
      loadEnv(mode, REPOSITORY_ROOT, 'GOOGLE_CLIENT_ID').GOOGLE_CLIENT_ID ?? '',
    ),
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: 'localhost',
    port: 5173,
    // The API only accepts this port by default (ALLOWED_ORIGINS).
    strictPort: true,
    // Same origin for the browser, so the API needs no CORS.
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/testing/setup.ts'],
    testTimeout: 20_000,
  },
}));
