/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** From GOOGLE_CLIENT_ID in the root .env, see vite.config.ts. */
  readonly VITE_GOOGLE_CLIENT_ID: string;
}
