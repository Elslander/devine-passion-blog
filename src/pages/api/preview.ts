import type { APIRoute } from 'astro';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import { isLoggedIn } from '../../lib/auth';

export const prerender = false;

const MAX_LENGTH = 200_000;

// Same processor and defaults Astro uses to build posts (GFM, smart quotes,
// Shiki highlighting), so the preview matches the published page. Created once
// per function instance because loading the highlighter is slow.
let processor: ReturnType<typeof createSatteriMarkdownProcessor> | undefined;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

// Astro swaps relative images for optimised ones at build time and leaves only a
// marker attribute in the HTML. Put the src back so the preview still shows them.
const restoreImages = (html: string) =>
  html.replace(/__ASTRO_IMAGE_="([^"]*)"/g, (_, encoded: string) => {
    try {
      const { src, alt, title } = JSON.parse(encoded.replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
      const attr = (name: string, value: unknown) =>
        typeof value === 'string' ? ` ${name}="${value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : '';
      return `${attr('src', src)}${attr('alt', alt)}${attr('title', title)}`.trim();
    } catch {
      return '';
    }
  });

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isLoggedIn(cookies)) return json({ error: 'You are not logged in.' }, 401);

  const body = (await request.text()).replace(/\r\n/g, '\n');
  if (body.length > MAX_LENGTH) return json({ error: 'Post is too long to preview.' }, 413);

  try {
    processor ??= createSatteriMarkdownProcessor();
    const { code } = await (await processor).render(body);
    return json({ html: restoreImages(code) });
  } catch (error) {
    processor = undefined; // don't keep a failed setup around for the next request
    console.error('Preview failed', error);
    return json({ error: 'Could not render the preview.' }, 500);
  }
};
