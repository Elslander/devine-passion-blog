import { GITHUB_REPO, GITHUB_TOKEN } from 'astro:env/server';

/**
 * Reads and writes files in the repo through the GitHub Contents API. Every write is
 * a commit on the default branch, and the push makes Vercel rebuild the site.
 */

export interface RepoFile {
  content: string;
  /** Blob SHA of the version that was read. Pass it back when writing so edits never overwrite each other. */
  sha: string;
}

/** The file changed on GitHub since it was read (or already exists when creating). */
export class ConflictError extends Error {}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  if (!GITHUB_TOKEN || !GITHUB_REPO) throw new Error('GITHUB_TOKEN and GITHUB_REPO must be set');
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${encodedPath}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'malis-build-log',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

async function fail(res: Response, action: string): Promise<never> {
  // 409: the sha is stale. 422: creating a file that already exists (or a bad sha).
  if (res.status === 409 || res.status === 422) throw new ConflictError(await res.text());
  throw new Error(`GitHub ${action} failed (${res.status}): ${await res.text()}`);
}

/** The file's current content, or null if it doesn't exist. */
export async function readFile(path: string): Promise<RepoFile | null> {
  const res = await request(path);
  if (res.status === 404) return null;
  if (!res.ok) return fail(res, 'read');
  const data = (await res.json()) as { content?: string; sha: string; type: string };
  if (data.type !== 'file' || data.content === undefined) throw new Error(`${path} is not a file`);
  return { content: Buffer.from(data.content, 'base64').toString('utf8'), sha: data.sha };
}

/** Creates the file (no sha) or updates it (sha of the version being replaced). Returns the new sha. */
export async function writeFile(path: string, content: string, message: string, sha?: string): Promise<string> {
  const res = await request(path, {
    method: 'PUT',
    body: JSON.stringify({ message, content: Buffer.from(content, 'utf8').toString('base64'), ...(sha ? { sha } : {}) }),
  });
  if (!res.ok) return fail(res, 'write');
  const data = (await res.json()) as { content: { sha: string } };
  return data.content.sha;
}

export async function deleteFile(path: string, sha: string, message: string): Promise<void> {
  const res = await request(path, { method: 'DELETE', body: JSON.stringify({ message, sha }) });
  if (!res.ok) await fail(res, 'delete');
}
