import { trackedFetch } from '@/lib/apiActivity';

// Temporary client-side session management.
export const DEMO_AUTH_STORAGE_KEY = 'sqlvisualizer-demo-authenticated';
export const SOCIAL_AUTH_STORAGE_KEY = 'sqlvisualizer-user-session';
export const APPLICATION_AUTH_STORAGE_KEY = 'sqlvisualizer-application-auth';

export interface ApplicationAuthSession {
  token: string;
  refreshToken: string;
  lastLoginAt: string | null;
  owner?: string;
  expiresAt?: number;
}

export const APPLICATION_SESSION_UPDATED_EVENT = 'sqlvisualizer-application-session-updated';
export const AI_SESSION_REFRESH_FAILED_EVENT = 'sqlvisualizer-ai-session-refresh-failed';

export type EmailLoginResult =
  | { authenticated: false }
  | {
      authenticated: true;
      lastLoginAt: string | null;
      profileLoaded: boolean;
      aiSessionLoaded: boolean;
    };

export interface OAuthLoginResult {
  lastLoginAt: string | null;
  aiSessionLoaded: boolean;
}

export class OAuthLoginError extends Error {
  constructor(readonly status: number) {
    super(`OAuth login request failed (${status}).`);
    this.name = 'OAuthLoginError';
  }
}

function isApplicationAuthSession(value: unknown): value is ApplicationAuthSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<ApplicationAuthSession>;
  return (
    typeof session.token === 'string' &&
    typeof session.refreshToken === 'string' &&
    (typeof session.lastLoginAt === 'string' || session.lastLoginAt === null) &&
    (session.owner === undefined || typeof session.owner === 'string') &&
    (session.expiresAt === undefined ||
      (typeof session.expiresAt === 'number' && Number.isFinite(session.expiresAt)))
  );
}

export function getApplicationSessionExpiry(session: ApplicationAuthSession): number | null {
  try {
    const payload = session.token.split('.')[1];
    if (payload) {
      const decoded: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
      if (isRecord(decoded) && typeof decoded.exp === 'number' && Number.isFinite(decoded.exp)) {
        const expiry = decoded.exp * 1000;
        if (Number.isFinite(expiry)) return expiry;
      }
    }
  } catch {
    // Tokens without a readable expiry can still use the server-provided expiresIn.
  }
  return session.expiresAt ?? null;
}

function applicationOwner(token: string): string {
  let hash = 2166136261;
  for (let index = 0; index < token.length; index += 1) {
    hash = Math.imul(hash ^ token.charCodeAt(index), 16777619) >>> 0;
  }
  return `application:${hash.toString(36)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function hasLastLoginAt(value: unknown): value is { lastLoginAt: string | null } {
  return (
    isRecord(value) &&
    Object.prototype.hasOwnProperty.call(value, 'lastLoginAt') &&
    (typeof value.lastLoginAt === 'string' || value.lastLoginAt === null)
  );
}

export function getApplicationAuthSession(): ApplicationAuthSession | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isApplicationAuthSession(parsed)) return parsed;
  } catch {
    // Treat malformed session storage as signed out.
  }

  window.localStorage.removeItem(APPLICATION_AUTH_STORAGE_KEY);
  window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
  return null;
}

function storeApplicationAuthSession(session: ApplicationAuthSession): void {
  window.localStorage.setItem(APPLICATION_AUTH_STORAGE_KEY, JSON.stringify(session));
  window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
}

let refreshInFlight: Promise<ApplicationAuthSession | null> | null = null;
interface SignOutResult {
  revocationConfirmed: boolean;
  cookieCleared: boolean;
}

let signOutInFlight: Promise<SignOutResult> | null = null;

export function isApplicationSignOutInProgress(): boolean {
  return signOutInFlight !== null;
}

/** Rotate the refresh token once, without reviving a session that changed during the request. */
export function refreshApplicationSession(): Promise<ApplicationAuthSession | null> {
  if (signOutInFlight) return Promise.resolve(null);
  if (refreshInFlight) return refreshInFlight;
  const refresh = async (): Promise<ApplicationAuthSession | null> => {
    if (signOutInFlight) return null;
    const session = getApplicationAuthSession();
    if (!session) return null;
    const expiry = getApplicationSessionExpiry(session);
    if (expiry !== null && expiry > Date.now()) return session;

    const response = await trackedFetch(
      '/api/auth/refresh',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      },
      { reportFailure: () => !isApplicationSignOutInProgress() }
    );
    if (!response.ok) throw new Error(`Session refresh failed (${response.status}).`);
    const payload: unknown = await response.json();
    if (
      !isRecord(payload) ||
      typeof payload.accessToken !== 'string' ||
      !payload.accessToken ||
      typeof payload.refreshToken !== 'string' ||
      !payload.refreshToken ||
      typeof payload.expiresIn !== 'number' ||
      !Number.isFinite(payload.expiresIn) ||
      payload.expiresIn <= 0
    ) {
      throw new Error('The refresh API returned an invalid response.');
    }
    const current = getApplicationAuthSession();
    if (
      !current ||
      current.token !== session.token ||
      current.refreshToken !== session.refreshToken
    ) {
      return current;
    }
    const updated: ApplicationAuthSession = {
      token: payload.accessToken,
      refreshToken: payload.refreshToken,
      lastLoginAt: session.lastLoginAt,
      owner: session.owner ?? applicationOwner(session.token),
      expiresAt: Date.now() + payload.expiresIn * 1000,
    };
    const updatedExpiry = getApplicationSessionExpiry(updated);
    if (updatedExpiry === null || !Number.isFinite(updatedExpiry) || updatedExpiry <= Date.now()) {
      throw new Error('The refresh API returned an expired token.');
    }
    window.localStorage.setItem(APPLICATION_AUTH_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(APPLICATION_SESSION_UPDATED_EVENT));
    if (
      !(await persistApplicationSessionCookie(
        updated.token,
        () => !isApplicationSignOutInProgress()
      )) &&
      !isApplicationSignOutInProgress()
    ) {
      window.dispatchEvent(new Event(AI_SESSION_REFRESH_FAILED_EVENT));
    }
    if (!getApplicationAuthSession()) await clearSessionCookie();
    return getApplicationAuthSession();
  };
  const run = async () => {
    if (!navigator.locks)
      throw new Error('Automatic session refresh is not supported by this browser.');
    return navigator.locks.request('sqlvisualizer-application-refresh', refresh);
  };
  refreshInFlight = run().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export function signOutApplication(): Promise<SignOutResult> {
  if (signOutInFlight) return signOutInFlight;

  const pendingRefresh = refreshInFlight;
  const run = async (): Promise<SignOutResult> => {
    let refreshFailed = false;
    if (pendingRefresh) {
      try {
        await pendingRefresh;
      } catch {
        refreshFailed = true;
      }
    }

    let revocationConfirmed = !refreshFailed;
    let cookieCleared = false;
    const revokeAndClear = async () => {
      const session = getApplicationAuthSession();
      try {
        if (session) {
          const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
          const signOutEndpoint = apiBaseUrl
            ? new URL('auth/signout', `${apiBaseUrl.replace(/\/+$/, '')}/`).toString()
            : '/api/auth/signout';
          const response = await trackedFetch(
            signOutEndpoint,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ refreshToken: session.refreshToken }),
              cache: 'no-store',
              signal: AbortSignal.timeout(15000),
            },
            { discardBody: true, reportFailure: false }
          );
          revocationConfirmed = revocationConfirmed && response.status === 204;
        }
      } catch {
        revocationConfirmed = false;
      } finally {
        cookieCleared = await clearDemoAuthenticated({ reportCookieFailure: false });
      }
    };

    try {
      if (navigator.locks) {
        await navigator.locks.request('sqlvisualizer-application-refresh', revokeAndClear);
      } else {
        await revokeAndClear();
      }
    } catch {
      revocationConfirmed = false;
      cookieCleared = await clearDemoAuthenticated({ reportCookieFailure: false });
    }
    return { revocationConfirmed, cookieCleared };
  };
  signOutInFlight = run().finally(() => {
    signOutInFlight = null;
  });
  return signOutInFlight;
}

/** Authenticates with the application API and keeps its JWTs in the existing session manager. */
export async function loginWithEmail(email: string, password: string): Promise<EmailLoginResult> {
  const response = await trackedFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  });
  if (!response.ok) return { authenticated: false };

  const loginPayload: unknown = await response.json();
  if (
    !isRecord(loginPayload) ||
    typeof loginPayload.token !== 'string' ||
    typeof loginPayload.refreshToken !== 'string'
  ) {
    throw new Error('The login API returned an invalid response.');
  }

  const token = loginPayload.token;
  const refreshToken = loginPayload.refreshToken;
  let lastLoginAt: string | null = null;
  let profileLoaded = true;

  if (hasLastLoginAt(loginPayload)) {
    lastLoginAt = loginPayload.lastLoginAt;
  } else {
    try {
      const profileResponse = await trackedFetch('/api/user/profile', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!profileResponse.ok) {
        profileLoaded = false;
      } else {
        const profile: unknown = await profileResponse.json();
        if (hasLastLoginAt(profile)) lastLoginAt = profile.lastLoginAt;
        else profileLoaded = false;
      }
    } catch {
      profileLoaded = false;
    }
  }

  clearSocialSession();
  window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
  window.localStorage.removeItem(GUEST_AUTH_STORAGE_KEY);
  await clearSessionCookie();
  const aiSessionLoaded = await persistApplicationSessionCookie(token);
  storeApplicationAuthSession({
    token,
    refreshToken,
    lastLoginAt,
  });
  return { authenticated: true, lastLoginAt, profileLoaded, aiSessionLoaded };
}

/** Exchanges a provider ID token for application-owned tokens before creating an app session. */
export async function loginWithOAuth(
  provider: 'google' | 'microsoft',
  idToken: string
): Promise<OAuthLoginResult> {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!apiBaseUrl) throw new Error('Public API base URL is not configured.');

  const oauthEndpoint = new URL('auth/oauth', `${apiBaseUrl.replace(/\/+$/, '')}/`).toString();
  const response = await trackedFetch(oauthEndpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider, idToken }),
    cache: 'no-store',
  });
  if (!response.ok) throw new OAuthLoginError(response.status);

  const loginPayload: unknown = await response.json();
  if (
    !isRecord(loginPayload) ||
    typeof loginPayload.token !== 'string' ||
    typeof loginPayload.refreshToken !== 'string' ||
    (typeof loginPayload.lastLoginAt !== 'string' && loginPayload.lastLoginAt !== null)
  ) {
    throw new Error('The OAuth login API returned an invalid response.');
  }

  const session: ApplicationAuthSession = {
    token: loginPayload.token,
    refreshToken: loginPayload.refreshToken,
    lastLoginAt: loginPayload.lastLoginAt,
  };
  clearSocialSession();
  window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
  window.localStorage.removeItem(GUEST_AUTH_STORAGE_KEY);
  await clearSessionCookie();
  const aiSessionLoaded = await persistApplicationSessionCookie(session.token);
  storeApplicationAuthSession(session);
  return { lastLoginAt: session.lastLoginAt, aiSessionLoaded };
}

/** Registers an account without treating the registration response as an authenticated session. */
export async function registerWithEmail(
  username: string,
  email: string,
  password: string
): Promise<boolean> {
  const response = await trackedFetch(
    '/api/auth/register',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
      cache: 'no-store',
    },
    { discardBody: true }
  );
  return response.status === 201;
}

export interface UserSession {
  provider: 'google' | 'microsoft';
  displayName: string;
  email: string;
  avatarUrl?: string;
  accessToken: string;
  expiry: number; // Unix timestamp in ms
}

export type AuthUIState = 'idle' | 'authenticating' | 'error';

function isUserSession(value: unknown): value is UserSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<UserSession>;
  return (
    (session.provider === 'google' || session.provider === 'microsoft') &&
    typeof session.displayName === 'string' &&
    typeof session.email === 'string' &&
    typeof session.accessToken === 'string' &&
    typeof session.expiry === 'number' &&
    Number.isFinite(session.expiry)
  );
}

/**
 * Whether the application API or legacy demo session is authenticated.
 *
 * Deliberately excludes guests and provider OAuth sessions. A provider token is not an application
 * JWT; OAuth cannot authenticate the application until its backend exposes an official exchange API.
 */
export function isDemoAuthenticated(): boolean {
  if (typeof window === 'undefined') return false;

  if (getApplicationAuthSession()) return true;

  // 1. Check legacy admin
  if (window.localStorage.getItem(DEMO_AUTH_STORAGE_KEY) === 'true') {
    return true;
  }

  return false;
}

// ─── Guest access ──────────────────────────────────────────────────────────────
// A guest is a marker on the existing session rather than a new session type, so it adds no
// lifecycle of its own and is cleared by the same sign-out path. It deliberately carries no
// identity fields — there is no account behind it.

export const GUEST_AUTH_STORAGE_KEY = 'sqlvisualizer-guest-session';
export const SESSION_IDENTITY_CHANGED_EVENT = 'sqlvisualizer-session-identity-changed';

export interface GuestSession {
  /** Epoch ms when the guest session began. */
  startedAt: number;
  /** Display language at the moment the session started. */
  locale: 'en' | 'vi';
}

function isGuestSessionValue(value: unknown): value is GuestSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<GuestSession>;
  return (
    typeof session.startedAt === 'number' &&
    Number.isFinite(session.startedAt) &&
    (session.locale === 'en' || session.locale === 'vi')
  );
}

export function getGuestSession(): GuestSession | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(GUEST_AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isGuestSessionValue(parsed)) return parsed;
  } catch {
    // Treat malformed storage as "no guest session" rather than throwing.
  }
  clearGuestSession();
  return null;
}

export function setGuestSession(session: GuestSession): void {
  // A guest and a real identity are mutually exclusive: starting one discards the other, so a
  // stale social session is never silently restored alongside a guest marker.
  clearSocialSession();
  window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
  window.localStorage.setItem(GUEST_AUTH_STORAGE_KEY, JSON.stringify(session));
  window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
  // Fire-and-forget: the marker is what the interface reads, the cookie is what the server verifies.
  void persistGuestSessionCookie(session.startedAt);
}

export function clearGuestSession(options?: { reportCookieFailure?: boolean }): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const hadSession = window.localStorage.getItem(GUEST_AUTH_STORAGE_KEY) !== null;
  window.localStorage.removeItem(GUEST_AUTH_STORAGE_KEY);
  if (hadSession) window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
  return clearSessionCookie(options);
}

/**
 * True only for a guest: an authenticated user is never a guest.
 *
 * Naming avoids colliding with the `isGuest` boolean a component holds, so importing both is
 * unambiguous at the call site.
 */
export function isGuestSession(): boolean {
  return getSocialSession() === null && getGuestSession() !== null;
}

/**
 * Starts a demo session.
 *
 * The password is sent to the server because the server is what verifies it: a client-side check
 * would leave the cookie forgeable by anyone who read the source (research.md R6, R8).
 *
 * Resolves to whether the server accepted the credentials, so the caller can surface a real failure
 * instead of appearing signed in with no AI access.
 */
export function setDemoAuthenticated(password: string): Promise<boolean> {
  return persistDemoSessionCookie(password, Date.now()).then((granted) => {
    // The marker is written only when the server agreed. Writing it first would show a signed-in UI
    // for credentials the server never accepted.
    if (granted) {
      window.localStorage.setItem(DEMO_AUTH_STORAGE_KEY, 'true');
      window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
    }
    return granted;
  });
}

/**
 * Asks the server to mint the session cookie, and clears it on sign-out.
 *
 * The cookie is `HttpOnly` and signed, so it cannot be written from the browser any more — this
 * request is the only way to obtain one. The localStorage marker still records that a session was
 * started; the cookie is what the AI routes verify.
 *
 * Returns whether the server issued a session. A `false` result is not an error to hide: the local
 * session remains valid for the workspace, only the AI capability is unavailable.
 */
async function requestSession(
  body: Record<string, unknown>,
  reportFailure?: () => boolean
): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  try {
    const response = await trackedFetch(
      '/api/session',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // The cookie is HttpOnly, so it must be stored by the browser itself.
        credentials: 'same-origin',
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      },
      { discardBody: true, reportFailure }
    );
    return response.ok;
  } catch {
    // Offline or the route is unavailable: the workspace still works, the AI gate stays shut.
    return false;
  }
}

/** Starts a guest session: the browser marker plus a server-issued cookie. */
export async function persistGuestSessionCookie(startedAt: number): Promise<boolean> {
  return requestSession({ kind: 'guest', startedAt });
}

/**
 * Starts a demo session. The password is verified by the server, which is the only reason the cookie
 * means anything (research.md R6, R8).
 */
export async function persistDemoSessionCookie(
  password: string,
  startedAt: number
): Promise<boolean> {
  return requestSession({ kind: 'demo', password, startedAt });
}

/** Exchanges a backend-verified application JWT for the signed AI session cookie. */
export async function persistApplicationSessionCookie(
  token: string,
  reportFailure?: () => boolean
): Promise<boolean> {
  return requestSession({ kind: 'application', token }, reportFailure);
}

/** Starts a social session, after the server has confirmed the provider token. */
export async function persistSocialSessionCookie(
  provider: 'google' | 'microsoft',
  accessToken: string,
  startedAt: number
): Promise<boolean> {
  return requestSession({ kind: 'social', provider, accessToken, startedAt });
}

/** Removes the session cookie on sign-out. The browser cannot clear it, so the server must. */
export async function clearSessionCookie(options?: {
  reportCookieFailure?: boolean;
}): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  try {
    const response = await trackedFetch(
      '/api/session',
      { method: 'DELETE', credentials: 'same-origin', signal: AbortSignal.timeout(15000) },
      { discardBody: true, reportFailure: options?.reportCookieFailure }
    );
    return response.ok;
  } catch {
    return false;
  }
}

export function clearDemoAuthenticated(options?: {
  reportCookieFailure?: boolean;
}): Promise<boolean> {
  const hadDemoSession = window.localStorage.getItem(DEMO_AUTH_STORAGE_KEY) !== null;
  const hadApplicationSession = window.localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY) !== null;
  window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
  window.localStorage.removeItem(APPLICATION_AUTH_STORAGE_KEY);
  clearSocialSession();
  // Sign-out ends a guest session too — it is the same session, not a parallel one (FR-019).
  const cookieCleared = clearGuestSession(options);
  if (hadDemoSession || hadApplicationSession) {
    window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
  }
  return cookieCleared;
}

export function getSocialSession(): UserSession | null {
  if (typeof window === 'undefined') return null;

  const sessionStr = window.localStorage.getItem(SOCIAL_AUTH_STORAGE_KEY);
  if (!sessionStr) return null;

  try {
    const parsed: unknown = JSON.parse(sessionStr);
    if (isUserSession(parsed) && Date.now() < parsed.expiry) return parsed;
  } catch {
    // Treat malformed local storage as an unauthenticated session.
  }

  clearSocialSession();
  return null;
}

export function clearSocialSession(): void {
  if (typeof window === 'undefined') return;
  const hadSession = window.localStorage.getItem(SOCIAL_AUTH_STORAGE_KEY) !== null;
  window.localStorage.removeItem(SOCIAL_AUTH_STORAGE_KEY);
  if (hadSession) window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
}

/**
 * Starts a social session, after the server has confirmed the provider token.
 *
 * Resolves to whether the server accepted it. The token is verified server-side, so a hand-written
 * localStorage entry cannot produce a working AI cookie.
 */
export async function setSocialSession(session: UserSession): Promise<boolean> {
  const granted = await persistSocialSessionCookie(
    session.provider,
    session.accessToken,
    Date.now()
  );
  if (granted) {
    window.localStorage.setItem(SOCIAL_AUTH_STORAGE_KEY, JSON.stringify(session));
    window.dispatchEvent(new Event(SESSION_IDENTITY_CHANGED_EVENT));
  }
  return granted;
}

export function currentSessionOwner(): string {
  if (
    typeof window !== 'undefined' &&
    window.localStorage.getItem(DEMO_AUTH_STORAGE_KEY) === 'true'
  ) {
    return 'demo';
  }
  const applicationSession = getApplicationAuthSession();
  if (applicationSession) {
    return applicationSession.owner ?? applicationOwner(applicationSession.token);
  }
  const social = getSocialSession();
  if (social) return `social:${social.provider}:${social.email.toLowerCase()}`;
  const guest = getGuestSession();
  if (guest) return `guest:${guest.startedAt}`;
  return 'anonymous';
}
