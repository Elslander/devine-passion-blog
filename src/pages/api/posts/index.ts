import type { APIRoute } from 'astro';
import { isLoggedIn } from '../../../lib/auth';
import { ConflictError, readFile, writeFile } from '../../../lib/github';
import { githubDown, json, notLoggedIn } from '../../../lib/http';
import { oneLine, POSTS_DIR, readPostForm, serializePost } from '../../../lib/post-files';
import { slugify } from '../../../lib/posts';

export const prerender = false;

/** Creates a post: commits src/content/posts/<date>-<title>.md. */
export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isLoggedIn(cookies)) return notLoggedIn();

  const { fields, errors } = readPostForm(await request.formData());
  if (errors.length) return json({ error: errors.join(' ') }, 400);

  const base = `${fields.date}-${slugify(fields.title)}`.slice(0, 100).replace(/-+$/, '');
  try {
    // Never overwrite an existing post: append -2, -3, ... when the slug is taken.
    for (let n = 1; n <= 20; n++) {
      const id = n === 1 ? base : `${base}-${n}`;
      const path = `${POSTS_DIR}/${id}.md`;
      if (await readFile(path)) continue;
      try {
        await writeFile(path, serializePost(fields), `Add post: ${oneLine(fields.title)}\n\nWritten on the blog's /admin page.`);
        return json({ ok: true, id }, 201);
      } catch (error) {
        if (!(error instanceof ConflictError)) throw error; // created in the meantime: try the next slug
      }
    }
    return json({ error: 'Too many posts with this title and date.' }, 409);
  } catch (error) {
    console.error(error);
    return githubDown();
  }
};
