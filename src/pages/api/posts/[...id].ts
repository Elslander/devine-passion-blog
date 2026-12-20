import type { APIRoute } from 'astro';
import { isLoggedIn } from '../../../lib/auth';
import { ConflictError, deleteFile, writeFile } from '../../../lib/github';
import { conflict, githubDown, json, notLoggedIn } from '../../../lib/http';
import { isValidPostId, oneLine, postPath, readPostForm, serializePost } from '../../../lib/post-files';

export const prerender = false;

/** Saves an edited post. The file keeps its name, so the post's URL doesn't change. */
export const PUT: APIRoute = async ({ params, request, cookies }) => {
  if (!isLoggedIn(cookies)) return notLoggedIn();
  const id = params.id ?? '';
  if (!isValidPostId(id)) return json({ error: 'Unknown post.' }, 404);

  const form = await request.formData();
  const sha = String(form.get('sha') ?? '');
  const { fields, errors } = readPostForm(form);
  if (!sha) errors.push('Missing version, reload the page.');
  if (errors.length) return json({ error: errors.join(' ') }, 400);

  try {
    const newSha = await writeFile(await postPath(id), serializePost(fields), `Edit post: ${oneLine(fields.title)}`, sha);
    return json({ ok: true, id, sha: newSha });
  } catch (error) {
    if (error instanceof ConflictError) return conflict('This post');
    console.error(error);
    return githubDown();
  }
};

export const DELETE: APIRoute = async ({ params, request, cookies }) => {
  if (!isLoggedIn(cookies)) return notLoggedIn();
  const id = params.id ?? '';
  if (!isValidPostId(id)) return json({ error: 'Unknown post.' }, 404);

  const { sha } = (await request.json().catch(() => ({}))) as { sha?: string };
  if (!sha) return json({ error: 'Missing version, reload the page.' }, 400);

  try {
    await deleteFile(await postPath(id), sha, `Delete post: ${id}`);
    return json({ ok: true });
  } catch (error) {
    if (error instanceof ConflictError) return conflict('This post');
    console.error(error);
    return githubDown();
  }
};
