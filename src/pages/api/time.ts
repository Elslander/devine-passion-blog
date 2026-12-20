import type { APIRoute } from 'astro';
import { isLoggedIn } from '../../lib/auth';
import { ConflictError, readFile, writeFile } from '../../lib/github';
import { conflict, githubDown, json, notLoggedIn } from '../../lib/http';
import { entryHours, formatHours, serializeTimeLog, TIME_LOG_PATH, validateEntries, type TimeLog } from '../../lib/time';

export const prerender = false;

/** The live time log from GitHub, which can be newer than the last build. */
export const GET: APIRoute = async ({ cookies }) => {
  if (!isLoggedIn(cookies)) return notLoggedIn();
  try {
    const file = await readFile(TIME_LOG_PATH);
    const log: TimeLog = file ? JSON.parse(file.content) : { entries: [] };
    return json({ entries: log.entries ?? [], sha: file?.sha ?? null });
  } catch (error) {
    console.error(error);
    return githubDown();
  }
};

/** Replaces the whole log. `sha` is the version the page loaded; null if the file doesn't exist yet. */
export const PUT: APIRoute = async ({ request, cookies }) => {
  if (!isLoggedIn(cookies)) return notLoggedIn();

  const body = (await request.json().catch(() => null)) as { entries?: unknown; sha?: unknown } | null;
  if (!body) return json({ error: 'Invalid request.' }, 400);
  const { entries, error } = validateEntries(body.entries);
  if (error) return json({ error }, 400);
  const sha = typeof body.sha === 'string' ? body.sha : undefined;

  const total = entries.reduce((sum, entry) => sum + entryHours(entry), 0);
  try {
    const newSha = await writeFile(TIME_LOG_PATH, serializeTimeLog(entries), `Update time log (${formatHours(total)} total)`, sha);
    return json({ ok: true, sha: newSha });
  } catch (error) {
    if (error instanceof ConflictError) return conflict('The time log');
    console.error(error);
    return githubDown();
  }
};
