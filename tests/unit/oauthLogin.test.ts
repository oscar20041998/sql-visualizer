import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APPLICATION_AUTH_STORAGE_KEY,
  isDemoAuthenticated,
  loginWithOAuth,
  OAuthLoginError,
} from '@/lib/demoAuth';
import { resetTestStorage } from '../utils/test-setup';

const OAUTH_API_URL = 'http://localhost:8080/api/auth/oauth';

beforeEach(() => {
  resetTestStorage();
  vi.restoreAllMocks();
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:8080/api');
});

describe('application OAuth token exchange', () => {
  it('exchanges only the provider ID token and stores the backend application tokens', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === OAUTH_API_URL) {
        return new Response(
          JSON.stringify({
            token: 'application-jwt',
            refreshToken: 'application-refresh-token',
            lastLoginAt: null,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loginWithOAuth('google', 'provider-id-token')).resolves.toEqual({
      lastLoginAt: null,
      aiSessionLoaded: true,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      OAUTH_API_URL,
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider: 'google', idToken: 'provider-id-token' }),
        cache: 'no-store',
      })
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/session',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: JSON.stringify({ kind: 'application', token: 'application-jwt' }),
      })
    );
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBe(
      JSON.stringify({
        token: 'application-jwt',
        refreshToken: 'application-refresh-token',
        lastLoginAt: null,
      })
    );
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).not.toContain('provider-id-token');
    expect(isDemoAuthenticated()).toBe(true);
  });

  it.each([401, 409])(
    'does not create an app session when the backend responds %s',
    async (status: number) => {
      const fetchMock = vi.fn(async () => new Response('{}', { status }));
      vi.stubGlobal('fetch', fetchMock);

      await expect(loginWithOAuth('microsoft', 'provider-id-token')).rejects.toMatchObject({
        name: OAuthLoginError.name,
        status,
      });

      expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBeNull();
      expect(isDemoAuthenticated()).toBe(false);
    }
  );

  it('rejects a malformed success response without storing a partial session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ token: 'application-jwt', refreshToken: 'refresh' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      )
    );

    await expect(loginWithOAuth('google', 'provider-id-token')).rejects.toThrow(
      'The OAuth login API returned an invalid response.'
    );
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBeNull();
  });

  it('keeps the application login but reports when the AI session cannot be established', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === OAUTH_API_URL) {
        return new Response(
          JSON.stringify({
            token: 'application-jwt',
            refreshToken: 'application-refresh-token',
            lastLoginAt: null,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (String(input) === '/api/session' && init?.method === 'POST') {
        return new Response('{}', { status: 503 });
      }
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loginWithOAuth('google', 'provider-id-token')).resolves.toMatchObject({
      aiSessionLoaded: false,
    });
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toContain('application-jwt');
  });
});
