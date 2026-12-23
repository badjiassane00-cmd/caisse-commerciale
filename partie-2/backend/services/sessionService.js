import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'femmes_espoir_session';
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signature(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function signSession(userId, secret, now = Math.floor(Date.now() / 1000)) {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ sub: userId, iat: now, exp: now + SESSION_MAX_AGE_SECONDS });
  const content = `${header}.${payload}`;
  return `${content}.${signature(content, secret)}`;
}

export function verifySession(token, secret, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || typeof secret !== 'string' || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const content = `${parts[0]}.${parts[1]}`;
  const expectedSignature = Buffer.from(signature(content, secret));
  const actualSignature = Buffer.from(parts[2]);
  if (expectedSignature.length !== actualSignature.length || !timingSafeEqual(expectedSignature, actualSignature)) return null;

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'HS256' || typeof payload.sub !== 'string' || !Number.isInteger(payload.exp) || payload.exp <= now) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

export function readSessionCookie(req) {
  const cookies = req.headers.cookie?.split(';') ?? [];
  const sessionCookie = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`));
  if (!sessionCookie) return '';
  try {
    return decodeURIComponent(sessionCookie.slice(SESSION_COOKIE.length + 1));
  } catch {
    return '';
  }
}

export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS * 1000,
  };
}
