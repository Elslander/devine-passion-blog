import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { SESSION_SECRET } from 'astro:env/server';
import { getPasswordHash, isAuthConfigured } from './config';

export const SESSION_COOKIE = 'malis_session';
/**
 * Readable by page scripts, so static pages can show edit controls to the author.
 * It grants nothing: every write still checks the signed, httpOnly session cookie.
 */
export const ADMIN_HINT_COOKIE = 'malis_admin';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, key] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'hex');
  const actual = scryptSync(password, Buffer.from(salt, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

export function checkPassword(password: string): boolean {
  const hash = getPasswordHash();
  return isAuthConfigured() && Boolean(hash) && verifyPassword(password, hash!);
}

// The password hash is part of what gets signed, so changing the password logs out every session.
function sign(value: string): string {
  if (!SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
  return createHmac('sha256', SESSION_SECRET).update(`${value}.${getPasswordHash()}`).digest('base64url');
}

export function createSession(cookies: AstroCookies): void {
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS);
  cookies.set(SESSION_COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  cookies.set(ADMIN_HINT_COOKIE, '1', {
    secure: import.meta.env.PROD,
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function destroySession(cookies: AstroCookies): void {
  cookies.delete(SESSION_COOKIE, { path: '/' });
  cookies.delete(ADMIN_HINT_COOKIE, { path: '/' });
}

export function isLoggedIn(cookies: AstroCookies): boolean {
  if (!isAuthConfigured()) return false;
  const raw = cookies.get(SESSION_COOKIE)?.value;
  if (!raw) return false;

  const [expires, signature] = raw.split('.');
  if (!expires || !signature) return false;

  const expected = Buffer.from(sign(expires));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  return Number(expires) >= Date.now() / 1000;
}
