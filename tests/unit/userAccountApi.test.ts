import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getUserProfile,
  getUserSettings,
  linkUserAuthIdentity,
  patchUserProfile,
  patchUserSettings,
  UserAuthIdentityLinkError,
} from '@/lib/userAccountApi';
import { DEFAULT_SETTINGS } from '@/lib/store';

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe('user account API client', () => {
  it('returns the backend last-login timestamp from the authorized profile request', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            id: 'f0e26fc1-c03d-4855-83ce-9d6ca62f259d',
            email: 'analyst@example.com',
            username: 'analyst',
            displayName: null,
            avatarUrl: null,
            lastLoginAt: '2026-11-28T10:00:00Z',
            linkedProviders: ['google', 'microsoft'],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const profile = await getUserProfile('application-jwt');

    expect(profile).toMatchObject({
      id: 'f0e26fc1-c03d-4855-83ce-9d6ca62f259d',
      displayName: null,
      avatarUrl: null,
      lastLoginAt: '2026-11-28T10:00:00Z',
      linkedProviders: ['google', 'microsoft'],
    });
    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/user/profile');
    expect(options?.method).toBe('GET');
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer application-jwt');
    expect(options?.cache).toBe('no-store');
  });

  it('preserves a null last-login value from the backend', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ email: 'analyst@example.com', lastLoginAt: null }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      )
    );

    await expect(getUserProfile('application-jwt')).resolves.toMatchObject({
      lastLoginAt: null,
    });
  });

  it('surfaces profile loading failures instead of returning a fallback profile', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Unavailable', { status: 503 }))
    );

    await expect(getUserProfile('application-jwt')).rejects.toThrow(
      'User API request failed (503).'
    );
  });

  it('loads user settings from the backend and applies a successful settings patch response', async () => {
    const remoteSettings = {
      ...DEFAULT_SETTINGS,
      theme: 'light' as const,
      aiConfig: { ...DEFAULT_SETTINGS.aiConfig, speechVoiceGender: 'male' as const },
    };
    const fetchMock = vi
      .fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response())
      .mockResolvedValueOnce(
        new Response(JSON.stringify(remoteSettings), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(remoteSettings), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getUserSettings('application-jwt')).resolves.toMatchObject({
      theme: 'light',
      aiConfig: { speechVoiceGender: 'male' },
    });
    await expect(patchUserSettings('application-jwt', { theme: 'light' })).resolves.toMatchObject({
      theme: 'light',
    });

    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/user/settings');
    const patchOptions = fetchMock.mock.calls[1]?.[1];
    expect(patchOptions?.method).toBe('PATCH');
    expect(new Headers(patchOptions?.headers).get('authorization')).toBe('Bearer application-jwt');
    expect(new Headers(patchOptions?.headers).get('content-type')).toBe('application/json');
    expect(patchOptions?.body).toBe(JSON.stringify({ theme: 'light' }));
  });

  it('patches profile fields without sending the server-managed login timestamp', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            email: 'analyst@example.com',
            displayName: 'SQL Analyst',
            lastLoginAt: null,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    await patchUserProfile('application-jwt', {
      displayName: 'SQL Analyst',
      avatarUrl: null,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/profile',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ displayName: 'SQL Analyst', avatarUrl: null }),
      })
    );
  });

  it('links a provider identity with the application JWT and provider ID token only', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ provider: 'google', linked: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      linkUserAuthIdentity('application-jwt', 'google', 'provider-id-token')
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/auth-identities',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer application-jwt',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ provider: 'google', idToken: 'provider-id-token' }),
        cache: 'no-store',
      })
    );
  });

  it('preserves the backend identity-conflict code from a 409 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: 'OAUTH_IDENTITY_ALREADY_LINKED' }), {
            status: 409,
            headers: { 'content-type': 'application/json' },
          })
      )
    );

    await expect(
      linkUserAuthIdentity('application-jwt', 'microsoft', 'provider-id-token')
    ).rejects.toMatchObject({
      name: UserAuthIdentityLinkError.name,
      status: 409,
      code: 'OAUTH_IDENTITY_ALREADY_LINKED',
    });
  });
});
