import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const REPOSITORY_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** For the pages. The API sends its own. */
const HEADERS = {
  // No other website may show Toothwallet inside its own page.
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

/**
 * What the finished app may load. Should foreign text ever get into a page as code, it does not
 * run. Not while developing, because Vite adds scripts of its own. A host needs the same rules, see
 * docs/DEPLOYMENT.md.
 */
function contentSecurityPolicy(): string {
  const page = readFileSync(new URL('index.html', import.meta.url), 'utf8');
  const themeScript = /<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/i.exec(page)?.[1] ?? '';
  const themeHash = createHash('sha256').update(themeScript).digest('base64');
  const google = 'https://accounts.google.com/gsi/';

  return [
    "default-src 'self'",
    `script-src 'self' 'sha256-${themeHash}' ${google}client`,
    // Google's button, the charts and the menus set styles at elements.
    `style-src 'self' 'unsafe-inline' ${google}style`,
    `connect-src 'self' ${google}`,
    `frame-src ${google}`,
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    // PDF files, which browsers show with a built-in plugin.
    'object-src blob:',
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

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
    headers: HEADERS,
  },
  // The finished app on this computer: pnpm build, then pnpm --filter @toothwallet/web preview
  preview: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    headers: { ...HEADERS, 'Content-Security-Policy': contentSecurityPolicy() },
  },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/testing/setup.ts'],
    testTimeout: 20_000,
  },
}));
