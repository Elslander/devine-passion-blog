import type { APIRoute } from 'astro';
import { checkPassword, createSession } from '../../lib/auth';
import { isAuthConfigured } from '../../lib/config';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  if (!isAuthConfigured()) return redirect('/admin', 303);

  const form = await request.formData();
  const password = String(form.get('password') ?? '');
  if (!password || !checkPassword(password)) return redirect('/admin?error=invalid', 303);

  createSession(cookies);
  return redirect('/admin', 303);
};
