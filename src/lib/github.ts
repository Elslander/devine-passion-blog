import { GITHUB_REPO, GITHUB_TOKEN } from 'astro:env/server';

export interface NewPostPayload {
  slug: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  status: string;
  tags: string[];
  body: string;
}

/**
 * Fires the `new-post` repository_dispatch event. .github/workflows/new-post.yml
 * writes the Markdown file, commits and pushes, and Vercel redeploys.
 */
export async function dispatchNewPost(payload: NewPostPayload): Promise<void> {
  if (!GITHUB_TOKEN || !GITHUB_REPO) throw new Error('GITHUB_TOKEN and GITHUB_REPO must be set');
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/dispatches`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'jarvis-build-log',
    },
    body: JSON.stringify({ event_type: 'new-post', client_payload: payload }),
  });

  // GitHub answers 204 No Content on success.
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`GitHub dispatch failed (${res.status}): ${detail}`);
  }
}
