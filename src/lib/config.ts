import { ADMIN_PASSWORD_HASH, GITHUB_REPO, GITHUB_TOKEN, SESSION_SECRET } from 'astro:env/server';

/**
 * The stored password hash, forgiving the usual copy-paste slips from .env
 * (a leading `ADMIN_PASSWORD_HASH=` or wrapping quotes).
 */
export function getPasswordHash(): string | undefined {
  if (!ADMIN_PASSWORD_HASH) return undefined;
  let value = ADMIN_PASSWORD_HASH.trim().replace(/^ADMIN_PASSWORD_HASH=/, '');
  if (/^(['"]).*\1$/s.test(value)) value = value.slice(1, -1);
  return value;
}

/** Human-readable problems with the env vars that login/posting need. */
export function getConfigProblems(): string[] {
  const vars = { ADMIN_PASSWORD_HASH, SESSION_SECRET, GITHUB_TOKEN, GITHUB_REPO };
  const missing = Object.entries(vars)
    .filter(([, value]) => !value)
    .map(([name]) => name);

  const problems = missing.length ? [`Missing environment variables: ${missing.join(', ')}.`] : [];
  const hash = getPasswordHash();
  if (hash && !/^scrypt:[0-9a-f]+:[0-9a-f]+$/.test(hash)) {
    problems.push('ADMIN_PASSWORD_HASH must be the "scrypt:…" output of npm run hash-password.');
  }
  if (GITHUB_REPO && !/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPO)) problems.push('GITHUB_REPO must look like owner/repo.');
  return problems;
}

export const isAuthConfigured = () => Boolean(SESSION_SECRET) && Boolean(getPasswordHash()?.startsWith('scrypt:'));
