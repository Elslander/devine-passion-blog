/** JSON response helper for the API routes. Never cached: it's always per-user or live data. */
export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export const notLoggedIn = () => json({ error: 'You are not logged in.' }, 401);
export const conflict = (what: string) =>
  json({ error: `${what} changed since you opened it (maybe in another tab). Reload the page to get the latest version.` }, 409);
export const githubDown = () => json({ error: 'Could not reach GitHub. Please try again later.' }, 502);
