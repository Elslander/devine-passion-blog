import type { APIRoute } from 'astro';
import { STATUSES } from '../../site';
import { isLoggedIn } from '../../lib/auth';
import { dispatchNewPost } from '../../lib/github';
import { slugify } from '../../lib/posts';

export const prerender = false;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isLoggedIn(cookies)) return json({ error: 'You are not logged in.' }, 401);

  const form = await request.formData();
  const title = String(form.get('title') ?? '').trim();
  const description = String(form.get('description') ?? '').trim();
  const date = String(form.get('date') ?? '').trim();
  const status = String(form.get('status') ?? 'in-progress');
  const body = String(form.get('body') ?? '').replace(/\r\n/g, '\n').trim();
  const tags = [
    ...new Set(
      String(form.get('tags') ?? '')
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];

  const errors: string[] = [];
  if (!title) errors.push('Title is required.');
  if (title.length > 200) errors.push('Title must be 200 characters or fewer.');
  if (description.length > 300) errors.push('Description must be 300 characters or fewer.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) errors.push('Date is invalid.');
  if (!(STATUSES as readonly string[]).includes(status)) errors.push('Status is invalid.');
  if (!body) errors.push('Content is required.');
  if (body.length > 50_000) errors.push('Content is too long (max 50,000 characters).');
  if (tags.length > 10) errors.push('Use at most 10 tags.');

  const titleSlug = slugify(title);
  if (title && !titleSlug) errors.push('Title must contain at least one letter or number.');
  if (errors.length) return json({ error: errors.join(' ') }, 400);

  const slug = `${date}-${titleSlug}`.slice(0, 100).replace(/-+$/, '');

  try {
    await dispatchNewPost({ slug, title, description, date, status, tags, body });
  } catch (error) {
    console.error(error);
    return json({ error: 'Could not reach GitHub. Please try again later.' }, 502);
  }

  return json({ ok: true, slug }, 202);
};
