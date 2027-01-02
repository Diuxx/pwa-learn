import { IDENTITY_APP_ID, identityOrigin } from '../config/identity.js';

export function loginUrl(href) {
  const returnTo = new URL(href);
  returnTo.searchParams.delete('auth');
  const url = new URL('/auth/google/start', identityOrigin(returnTo.hostname));
  url.searchParams.set('app', IDENTITY_APP_ID);
  url.searchParams.set('return_to', returnTo.href);
  return url.href;
}

function googlePhoto(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.endsWith('.googleusercontent.com')
      && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

// Only Identity's session response establishes the profile, never a redirect parameter.
export function parseSession(payload) {
  if (payload?.authenticated === false) return null;
  const user = payload?.user;
  const id = user?.id;
  const validId = typeof id === 'string' ? !!id.trim() : Number.isSafeInteger(id) && id > 0;
  if (payload?.authenticated !== true || !validId || typeof user.email !== 'string' || !user.email.trim()) {
    throw new TypeError('Invalid Identity session');
  }
  return {
    id, email: user.email.trim(), name: typeof user.name === 'string' ? user.name.trim() : '',
    photo: googlePhoto(user.picture),
  };
}

async function request(path, method, signal) {
  const url = new URL(path, identityOrigin(location.hostname));
  const response = await fetch(url, {
    method, credentials: 'include', cache: 'no-store', redirect: 'error', signal,
  });
  if (!response.ok) throw new Error('Identity HTTP ' + response.status);
  return response.json();
}

export async function getSession(signal) {
  return parseSession(await request('/api/session', 'GET', signal));
}

export async function logout() {
  const result = await request('/api/logout', 'POST', AbortSignal.timeout(15000));
  if (result?.ok !== true) throw new TypeError('Invalid Identity logout response');
}
