import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxyBackendApi } from '@/lib/backendApi';
import { POST as postUserAuthIdentity } from '@/app/api/user/auth-identities/route';
import { POST as postRefresh } from '@/app/api/auth/refresh/route';
import { POST as postSignout } from '@/app/api/auth/signout/route';
import {
  DELETE as deleteHistory,
  GET as getHistory,
  POST as postHistory,
} from '@/app/api/history/route';
import { DELETE as deleteHistoryEntry } from '@/app/api/history/[id]/route';

const originalApiBaseUrl = process.env.API_BASE_URL;

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalApiBaseUrl === undefined) delete process.env.API_BASE_URL;
  else process.env.API_BASE_URL = originalApiBaseUrl;
});

describe('backend API proxy', () => {
  it('forwards signout to the backend without authorization and preserves a 204 response', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(null, { status: 204 })
    );
    vi.stubGlobal('fetch', fetchMock);
    const response = await postSignout(new Request('http://localhost/api/auth/signout', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer not-forwarded' },
      body: JSON.stringify({ refreshToken: 'old-refresh' }),
    }));
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://localhost:8080/api/auth/signout');
    expect(options?.body).toBe(JSON.stringify({ refreshToken: 'old-refresh' }));
    expect(new Headers(options?.headers).has('authorization')).toBe(false);
    expect(response.status).toBe(204);
  });

  it('forwards refresh without an application authorization header', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({ accessToken: 'new-access', refreshToken: 'rotated', expiresIn: 3600 })
    );
    vi.stubGlobal('fetch', fetchMock);
    const response = await postRefresh(
      new Request('http://localhost/api/auth/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: 'old-refresh' }),
      })
    );
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://localhost:8080/api/auth/refresh');
    expect(new Headers(options?.headers).has('authorization')).toBe(false);
    expect(options?.body).toBe(JSON.stringify({ refreshToken: 'old-refresh' }));
    expect(await response.json()).toMatchObject({
      accessToken: 'new-access',
      refreshToken: 'rotated',
    });
  });

  it('proxies authenticated history paging, saving, and deletion', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      return new Response(
        init?.method === 'GET'
          ? JSON.stringify({ items: [], page: 1, size: 50, totalItems: 0, totalPages: 0 })
          : null,
        { status: init?.method === 'POST' ? 201 : init?.method === 'GET' ? 200 : 204 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const headers = { Authorization: 'Bearer application-jwt' };
    const getRequest = new Request(
      'http://localhost/api/history?page=2&size=50&query=orders&ignored=bad',
      { headers }
    );
    const postBody = {
      sql: 'SELECT * FROM orders;',
      dialect: 'mysql',
      tableCount: 1,
      joinCount: 0,
      complexityLevel: 'LOW',
    };
    const postRequest = new Request('http://localhost/api/history', {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(postBody),
    });
    const deleteRequest = new Request('http://localhost/api/history', {
      method: 'DELETE',
      headers,
    });
    const deleteItemRequest = new Request('http://localhost/api/history/item-1', {
      method: 'DELETE',
      headers,
    });

    await getHistory(getRequest);
    await postHistory(postRequest);
    await deleteHistory(deleteRequest);
    await deleteHistoryEntry(deleteItemRequest, { params: Promise.resolve({ id: 'item-1' }) });

    const calls = fetchMock.mock.calls as Array<[RequestInfo | URL, RequestInit | undefined]>;
    expect(calls.map(([url, init]) => [String(url), init?.method])).toEqual([
      ['http://localhost:8080/api/history?page=2&size=50&query=orders', 'GET'],
      ['http://localhost:8080/api/history', 'POST'],
      ['http://localhost:8080/api/history', 'DELETE'],
      ['http://localhost:8080/api/history/item-1', 'DELETE'],
    ]);
    expect(new Headers(calls[0]?.[1]?.headers).get('authorization')).toBe('Bearer application-jwt');
    expect(calls[1]?.[1]?.body).toBe(JSON.stringify(postBody));
    expect(calls[2]?.[1]?.body).toBeUndefined();
    expect(calls[3]?.[1]?.body).toBeUndefined();
  });

  it('forwards email login and returns the backend login timestamp', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    let forwardedUrl: RequestInfo | URL | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      forwardedUrl = input;
      return new Response(
        JSON.stringify({
          token: 'application-jwt',
          refreshToken: 'refresh-token',
          lastLoginAt: '2025-01-02T03:04:05Z',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@example.com', password: 'password' }),
    });

    const response = await proxyBackendApi(request, 'auth/login', 'POST');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(forwardedUrl)).toBe('http://localhost:8080/api/auth/login');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      token: 'application-jwt',
      refreshToken: 'refresh-token',
      lastLoginAt: '2025-01-02T03:04:05Z',
    });
  });

  it('forwards registration to the configured Java API without adding authorization', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    let forwardedUrl: RequestInfo | URL | undefined;
    let forwardedInit: RequestInit | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      forwardedUrl = input;
      forwardedInit = init;
      return new Response(
        JSON.stringify({ userId: 'user-id', message: 'User registered successfully' }),
        { status: 201, headers: { 'content-type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('http://localhost/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        username: 'nguyenvana',
        email: 'a@example.com',
        password: 'password',
      }),
    });

    const response = await proxyBackendApi(request, 'auth/register', 'POST');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(forwardedUrl)).toBe('http://localhost:8080/api/auth/register');
    expect(forwardedInit?.method).toBe('POST');
    expect(new Headers(forwardedInit?.headers).get('accept')).toBe('application/json');
    expect(new Headers(forwardedInit?.headers).has('authorization')).toBe(false);
    expect(forwardedInit?.body).toBe(
      JSON.stringify({
        username: 'nguyenvana',
        email: 'a@example.com',
        password: 'password',
      })
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      userId: 'user-id',
      message: 'User registered successfully',
    });
  });

  it('proxies the provider ID-token exchange to the expected backend endpoint', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    let forwardedUrl: RequestInfo | URL | undefined;
    let forwardedInit: RequestInit | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      forwardedUrl = input;
      forwardedInit = init;
      return new Response(
        JSON.stringify({
          token: 'application-jwt',
          refreshToken: 'application-refresh-token',
          lastLoginAt: null,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const body = { provider: 'google', idToken: 'provider-id-token' };
    const request = new Request('http://localhost/api/auth/oauth', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    const response = await proxyBackendApi(request, 'auth/oauth', 'POST');

    expect(String(forwardedUrl)).toBe('http://localhost:8080/api/auth/oauth');
    expect(forwardedInit?.method).toBe('POST');
    expect(forwardedInit?.body).toBe(JSON.stringify(body));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ token: 'application-jwt', lastLoginAt: null });
  });

  it('proxies linked identity requests with the existing application bearer token', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    let forwardedUrl: RequestInfo | URL | undefined;
    let forwardedInit: RequestInit | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      forwardedUrl = input;
      forwardedInit = init;
      return new Response(JSON.stringify({ provider: 'google', linked: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('http://localhost:4028/api/user/auth-identities', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer application-jwt',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ provider: 'google', idToken: 'provider-id-token' }),
    });

    const response = await postUserAuthIdentity(request);

    expect(String(forwardedUrl)).toBe('http://localhost:8080/api/user/auth-identities');
    expect(forwardedInit?.method).toBe('POST');
    expect(new Headers(forwardedInit?.headers).get('authorization')).toBe('Bearer application-jwt');
    expect(forwardedInit?.body).toBe(
      JSON.stringify({ provider: 'google', idToken: 'provider-id-token' })
    );
    expect(await response.json()).toEqual({ provider: 'google', linked: true });
  });

  it('forwards the application bearer token when requesting the backend profile', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api/';
    let forwardedUrl: RequestInfo | URL | undefined;
    let forwardedInit: RequestInit | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      forwardedUrl = input;
      forwardedInit = init;
      return new Response(JSON.stringify({ lastLoginAt: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('http://localhost/api/user/profile', {
      headers: { Authorization: 'Bearer application-jwt' },
    });

    const response = await proxyBackendApi(request, 'user/profile', 'GET');

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(forwardedUrl)).toBe('http://localhost:8080/api/user/profile');
    expect(forwardedInit?.method).toBe('GET');
    expect(new Headers(forwardedInit?.headers).get('accept')).toBe('application/json');
    expect(new Headers(forwardedInit?.headers).get('authorization')).toBe('Bearer application-jwt');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ lastLoginAt: null });
  });

  it('forwards GET and PATCH requests for user settings to the Java API', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return new Response(JSON.stringify({ theme: 'light' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ theme: 'dark' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const getRequest = new Request('http://localhost/api/user/settings', {
      headers: { Authorization: 'Bearer application-jwt' },
    });
    const patchRequest = new Request('http://localhost/api/user/settings', {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer application-jwt',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ theme: 'light' }),
    });

    const getResponse = await proxyBackendApi(getRequest, 'user/settings', 'GET');
    const patchResponse = await proxyBackendApi(patchRequest, 'user/settings', 'PATCH');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('authorization')).toBe(
      'Bearer application-jwt'
    );
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('GET');
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ theme: 'light' }),
      })
    );
    expect(await getResponse.json()).toEqual({ theme: 'dark' });
    expect(await patchResponse.json()).toEqual({ theme: 'light' });
  });

  it('returns a clear service-unavailable response when API_BASE_URL is missing', async () => {
    delete process.env.API_BASE_URL;

    const response = await proxyBackendApi(
      new Request('http://localhost/api/auth/login', { method: 'POST' }),
      'auth/login',
      'POST'
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'Backend API is not configured.' });
  });

  it('returns a gateway error when the Java backend cannot be reached', async () => {
    process.env.API_BASE_URL = 'http://localhost:8080/api';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('connection refused');
      })
    );

    const response = await proxyBackendApi(
      new Request('http://localhost/api/auth/login', { method: 'POST' }),
      'auth/login',
      'POST'
    );

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Backend API is unavailable.' });
  });
});
