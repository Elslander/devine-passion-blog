// @ts-check
import { defineConfig, envField } from 'astro/config';
import vercel from '@astrojs/vercel';

export default defineConfig({
  // Replace with your real domain once deployed (used for canonical URLs).
  site: 'https://example.vercel.app',
  // Pages are prerendered (static) by default. Only /admin and /api/* opt out
  // with `export const prerender = false`, so they run as Vercel functions.
  output: 'static',
  adapter: vercel(),
  // All optional so the public pages work without them; /admin explains what's
  // missing instead of crashing. See .env.example.
  env: {
    schema: {
      ADMIN_PASSWORD_HASH: envField.string({ context: 'server', access: 'secret', optional: true }),
      SESSION_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      GITHUB_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      GITHUB_REPO: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});
