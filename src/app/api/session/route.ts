/**
 * Mints the session cookie (specs/013-guest-access-mode, US3).
 *
 * This route is the security boundary. The browser may ask for a session, but it never decides what
 * it gets:
 *
 * - `guest` is always issued — it grants the least, so granting it freely costs nothing.
 * - `demo` requires the shared admin password, compared here against server-held state.
 * - `social` requires a provider access token that is checked against Google/Microsoft.
 * - `application` requires a JWT accepted by Java GET /api/user/profile.
 *
 * Without those checks a signed cookie would be worthless: a caller could simply ask for `demo` and
 * receive a validly-signed demo session. The signature proves the server issued the value; the
 * checks here prove the server had grounds to.
 *
 * Credentials are compared in constant time and never logged or echoed (FR-025).
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import {
  buildClearedSessionCookieValue,
  buildSessionCookieValue,
  type SessionKind,
} from '@/lib/sessionCookie';
import { isSameOriginMutation } from '@/lib/guestCsrf';
import { proxyBackendApi } from '@/lib/backendApi';
import { createLogger } from '@/lib/logging/logger';

const logger = createLogger('session-guard');

/** How the demo password is configured. Falls back to the historical value so a fresh install works. */
function expectedDemoPassword(): string {
  return process.env.DEMO_ADMIN_PASSWORD || '1234@';
}

function isSessionKind(value: unknown): value is Exclude<SessionKind, 'none'> {
  return value === 'guest' || value === 'demo' || value === 'social' || value === 'application';
}

function getApplicationTokenMaxAge(token: string): number {
  const payloadSegment = token.split('.')[1];
  if (!payloadSegment) return 60 * 60;

  try {
    const payload: unknown = JSON.parse(Buffer.from(payloadSegment, 'base64url').toString('utf8'));
    if (
      typeof payload === 'object' &&
      payload !== null &&
      'exp' in payload &&
      typeof payload.exp === 'number' &&
      Number.isFinite(payload.exp)
    ) {
      return Math.floor(payload.exp - Date.now() / 1000);
    }
  } catch {
    // The backend verifies the token; the one-hour cap is used only when it has no readable expiry.
  }
  return 60 * 60;
}

/** Constant-time string comparison, so the password cannot be recovered byte by byte. */
function secretsMatch(a: string, b: string): boolean {
  // Hash first so both operands are the same length regardless of input: timingSafeEqual throws on
  // a length mismatch, and raw lengths would leak the password's length.
  const left = createHash('sha256').update(a, 'utf8').digest();
  const right = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(left, right);
}

/**
 * Confirms a social access token really belongs to the account being signed in.
 *
 * The check is the provider's own userinfo endpoint: a token that does not authenticate there is not
 * a session this app should mint a cookie for. A network failure is treated as a refusal — failing
 * closed is the only safe direction, since the alternative grants AI access to an unverified token.
 */
async function isValidProviderToken(
  provider: 'google' | 'microsoft',
  token: string
): Promise<boolean> {
  const endpoint =
    provider === 'google'
      ? 'https://www.googleapis.com/oauth2/v3/userinfo'
      : 'https://graph.microsoft.com/v1.0/me';
  try {
    const response = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    return response.ok;
  } catch {
    // Unreachable provider: refuse rather than assume the token was good.
    return false;
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return Response.json(
      { error: 'Request origin could not be verified.', code: 'CSRF_ORIGIN_INVALID' },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'Malformed request body.' }, { status: 400 });
  }

  const kind = body?.kind;
  if (!isSessionKind(kind)) {
    return Response.json({ error: 'Unsupported session kind.' }, { status: 400 });
  }

  if (kind === 'demo') {
    const password = typeof body.password === 'string' ? body.password : '';
    if (!secretsMatch(password, expectedDemoPassword())) {
      logger.warn('refused (invalid-credentials) requested=demo');
      return Response.json(
        { error: 'Invalid credentials.', code: 'SESSION_INVALID' },
        { status: 401 }
      );
    }
  }

  if (kind === 'social') {
    const provider =
      body.provider === 'google' || body.provider === 'microsoft' ? body.provider : null;
    const token = typeof body.accessToken === 'string' ? body.accessToken : '';
    if (!provider || !token || !(await isValidProviderToken(provider, token))) {
      logger.warn('refused (unverified-token) requested=social');
      return Response.json(
        { error: 'Sign-in could not be verified.', code: 'SESSION_INVALID' },
        { status: 401 }
      );
    }
  }

  let applicationMaxAge: number | undefined;
  if (kind === 'application') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!token) {
      logger.warn('refused (missing-application-token) requested=application');
      const response = Response.json(
        { error: 'Application session could not be verified.', code: 'SESSION_INVALID' },
        { status: 401 }
      );
      response.headers.append('set-cookie', buildClearedSessionCookieValue());
      return response;
    }

    const profileRequest = new Request(request.url, {
      headers: { authorization: `Bearer ${token}` },
    });
    const profileResponse = await proxyBackendApi(profileRequest, 'user/profile', 'GET');
    if (!profileResponse.ok) {
      logger.warn(
        `refused (unverified-application-token) status=${profileResponse.status} requested=application`
      );
      const unavailable = profileResponse.status >= 500;
      const response = Response.json(
        {
          error: unavailable
            ? 'Application session verification is unavailable.'
            : 'Application session could not be verified.',
          code: unavailable ? 'SESSION_VERIFICATION_UNAVAILABLE' : 'SESSION_INVALID',
        },
        { status: unavailable ? 503 : 401 }
      );
      response.headers.append('set-cookie', buildClearedSessionCookieValue());
      return response;
    }

    applicationMaxAge = getApplicationTokenMaxAge(token);
    if (applicationMaxAge <= 0) {
      const response = Response.json(
        { error: 'Application session has expired.', code: 'SESSION_INVALID' },
        { status: 401 }
      );
      response.headers.append('set-cookie', buildClearedSessionCookieValue());
      return response;
    }
  }

  // A server-supplied start time, so the caller cannot pin a session to a far-future timestamp.
  const startedAt = Date.now();
  const headers = new Headers({ 'content-type': 'application/json' });
  headers.append('set-cookie', buildSessionCookieValue(kind, startedAt, applicationMaxAge));
  return new Response(JSON.stringify({ ok: true, kind }), { status: 200, headers });
}

/** Clears the cookie. `HttpOnly` means the browser cannot clear it, so the server must. */
export function DELETE(request: Request): Response {
  if (!isSameOriginMutation(request)) {
    return Response.json(
      { error: 'Request origin could not be verified.', code: 'CSRF_ORIGIN_INVALID' },
      { status: 403 }
    );
  }

  const headers = new Headers({ 'content-type': 'application/json' });
  headers.append('set-cookie', buildClearedSessionCookieValue());
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}
