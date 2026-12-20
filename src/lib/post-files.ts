import { getEntry } from 'astro:content';
import { parse as parseYaml } from 'yaml';
import { STATUSES } from '../site';
import { slugify } from './posts';

/** Reading, writing and validating the Markdown files behind posts (server only). */

export const POSTS_DIR = 'src/content/posts';

export interface PostFields {
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  status: string;
  tags: string[];
  body: string;
}

/** A post id as the content collection makes them: `2026-12-07-the-logs` or `folder/name`. */
export const isValidPostId = (id: string) => /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(id);

/**
 * The repo path of a post's file. Hand-written files may be named differently from
 * their id (e.g. `My Post.md` → `my-post`), so ask the collection first. Posts added
 * since the last build aren't in it yet, but those were named by this site.
 */
export async function postPath(id: string): Promise<string> {
  const entry = await getEntry('posts', id);
  return entry?.filePath ?? `${POSTS_DIR}/${id}.md`;
}

/** Reads the post form (new or edit) and checks it. */
export function readPostForm(form: FormData): { fields: PostFields; errors: string[] } {
  const fields: PostFields = {
    title: String(form.get('title') ?? '').trim(),
    description: String(form.get('description') ?? '').trim(),
    date: String(form.get('date') ?? '').trim(),
    status: String(form.get('status') ?? 'in-progress'),
    body: String(form.get('body') ?? '').replace(/\r\n/g, '\n').trim(),
    tags: [
      ...new Set(
        String(form.get('tags') ?? '')
          .split(',')
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean),
      ),
    ],
  };

  const { title, description, date, status, body, tags } = fields;
  const errors: string[] = [];
  if (!title) errors.push('Title is required.');
  if (title.length > 200) errors.push('Title must be 200 characters or fewer.');
  if (title && !slugify(title)) errors.push('Title must contain at least one letter or number.');
  if (description.length > 300) errors.push('Description must be 300 characters or fewer.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) errors.push('Date is invalid.');
  if (!(STATUSES as readonly string[]).includes(status)) errors.push('Status is invalid.');
  if (!body) errors.push('Content is required.');
  if (body.length > 50_000) errors.push('Content is too long (max 50,000 characters).');
  if (tags.length > 10) errors.push('Use at most 10 tags.');
  return { fields, errors };
}

// JSON strings are valid YAML, so user input can never break the frontmatter.
const yamlString = (value: string) => JSON.stringify(value.trim());

export function serializePost({ title, description, date, status, tags, body }: PostFields): string {
  const frontmatter = [
    '---',
    `title: ${yamlString(title)}`,
    ...(description ? [`description: ${yamlString(description)}`] : []),
    `date: ${date}`,
    `status: ${status}`,
    `tags: [${tags.map(yamlString).join(', ')}]`,
    '---',
  ].join('\n');
  return `${frontmatter}\n\n${body.trim()}\n`;
}

/** Parses a post file, whether it was written by this site or by hand. */
export function parsePost(raw: string): PostFields {
  const match = raw.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const data = (match ? parseYaml(match[1]) : {}) ?? {};
  const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date ?? '').slice(0, 10);
  return {
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    date,
    status: String(data.status ?? 'in-progress'),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    body: (match ? match[2] : raw).replace(/\r\n/g, '\n').trim(),
  };
}

/** Commit message subject, on one line. */
export const oneLine = (text: string) => text.trim().replace(/\s+/g, ' ');
