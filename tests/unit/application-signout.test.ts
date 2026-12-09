import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APPLICATION_AUTH_STORAGE_KEY,
  getApplicationAuthSession,
  refreshApplicationSession,
  signOutApplication,
} from '@/lib/demoAuth';
import { dismissApiError, getApiActivity } from '@/lib/apiActivity';

const now = Date.parse('2026-11-29T00:00:00Z');
const jwt = (exp: number) => `header.${btoa(JSON.stringify({ exp }))}.signature`;

function storeSession(token = jwt(now / 1000 + 3600)) {
  localStorage.setItem(APPLICATION_AUTH_STORAGE_KEY, JSON.stringify({
    token,
    refreshToken: 'old-refresh',
    lastLoginAt: null,
  }));
}

beforeEach(() => {
  localStorage.clear();
  dismissApiError();
  vi.spyOn(Date, 'now').mockReturnValue(now);
  let queue = Promise.resolve();
  vi.stubGlobal('navigator', {
    locks: {
      request: (_name: string, callback: () => Promise<unknown>) => {
        const result = queue.then(callback);
        queue = result.then(() => undefined, () => undefined);
        return result;
      },
    },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('application sign out', () => {
  it('calls the configured backend signout endpoint directly', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:8080/api');
    storeSession();
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchMock);
    await signOutApplication();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:8080/api/auth/signout');
    vi.unstubAllEnvs();
  });

  it('sends the refresh token without authorization and clears the local session after 204', async () => {
    storeSession();
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn((url: string) => url === '/api/auth/signout'
      ? new Promise<Response>((resolve) => { finish = resolve; })
      : Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchMock);
    const pending = signOutApplication();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(options.method).toBe('POST');
    expect(new Headers(options.headers).has('authorization')).toBe(false);
    expect(JSON.parse(String(options.body))).toEqual({ refreshToken: 'old-refresh' });
    expect(getApplicationAuthSession()).not.toBeNull();
    finish(new Response(null, { status: 204 }));
    expect(await pending).toEqual({ revocationConfirmed: true, cookieCleared: true });
    expect(getApplicationAuthSession()).toBeNull();
  });

  it.each([400, 500, 200])('clears local state and reports unconfirmed revocation on %s', async (status: number) => {
    storeSession();
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url === '/api/auth/signout'
        ? new Response(null, { status })
        : new Response(null, { status: 204 })));
    expect(await signOutApplication()).toEqual({ revocationConfirmed: false, cookieCleared: true });
    expect(getApplicationAuthSession()).toBeNull();
    expect(getApiActivity()).toEqual({ pending: 0, failed: false });
    expect(await refreshApplicationSession()).toBeNull();
  });

  it('clears local credentials and reports an unreachable server without leaking the token', async () => {
    storeSession();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/auth/signout') throw new Error('network failure');
      return new Response(null, { status: 204 });
    }));
    expect(await signOutApplication()).toEqual({ revocationConfirmed: false, cookieCleared: true });
    expect(getApplicationAuthSession()).toBeNull();
  });

  it('deduplicates repeated signout while the request is pending', async () => {
    storeSession();
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn((url: string) => url === '/api/auth/signout'
      ? new Promise<Response>((resolve) => { finish = resolve; })
      : Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchMock);
    const first = signOutApplication();
    const second = signOutApplication();
    expect(second).toBe(first);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    finish(new Response(null, { status: 204 }));
    await Promise.all([first, second]);
    expect(fetchMock.mock.calls.filter(([url]: [string]) => url === '/api/auth/signout')).toHaveLength(1);
  });

  it('waits for an in-flight rotation and revokes its latest token without starting another refresh', async () => {
    storeSession(jwt(now / 1000 - 1));
    let finishRefresh!: (response: Response) => void;
    const fetchMock = vi.fn((url: string, _init?: RequestInit) => {
      if (url === '/api/auth/refresh') {
        return new Promise<Response>((resolve) => { finishRefresh = resolve; });
      }
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const refresh = refreshApplicationSession();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const signout = signOutApplication();
    expect(await refreshApplicationSession()).toBeNull();
    finishRefresh(Response.json({
      accessToken: jwt(now / 1000 + 3600),
      refreshToken: 'rotated-refresh',
      expiresIn: 3600,
    }));
    await refresh;
    expect(await signout).toEqual({ revocationConfirmed: true, cookieCleared: true });
    const signoutCall = fetchMock.mock.calls.find(([url]: [string, RequestInit?]) => url === '/api/auth/signout');
    expect(JSON.parse(String(signoutCall?.[1]?.body))).toEqual({ refreshToken: 'rotated-refresh' });
    expect(getApplicationAuthSession()).toBeNull();
    expect(fetchMock.mock.calls.filter(([url]: [string, RequestInit?]) => url === '/api/auth/refresh')).toHaveLength(1);
  });

  it('re-reads the token after another tab completes its locked refresh', async () => {
    storeSession();
    let release!: () => void;
    const locks = navigator.locks;
    const otherTab = locks.request('sqlvisualizer-application-refresh', async () => {
      await new Promise<void>((resolve) => { release = resolve; });
      storeSession();
      const current = getApplicationAuthSession()!;
      localStorage.setItem(APPLICATION_AUTH_STORAGE_KEY, JSON.stringify({
        ...current,
        refreshToken: 'other-tab-rotated',
      }));
    });
    await vi.waitFor(() => expect(release).toBeDefined());
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const pending = signOutApplication();
    expect(fetchMock).not.toHaveBeenCalled();
    release();
    await otherTab;
    expect(await pending).toEqual({ revocationConfirmed: true, cookieCleared: true });
    const call = fetchMock.mock.calls.find(([url]: [string, RequestInit?]) => url === '/api/auth/signout');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ refreshToken: 'other-tab-rotated' });
  });

  it('reports an unconfirmed rotation even if revoking the old token returns 204', async () => {
    storeSession(jwt(now / 1000 - 1));
    let failRefresh!: (error: Error) => void;
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url === '/api/auth/refresh') {
        return new Promise<Response>((_resolve, reject) => { failRefresh = reject; });
      }
      return Promise.resolve(new Response(null, { status: 204 }));
    }));
    const refresh = refreshApplicationSession();
    const observedRefresh = refresh.catch(() => null);
    await vi.waitFor(() => expect(failRefresh).toBeDefined());
    const signout = signOutApplication();
    failRefresh(new Error('network failure'));
    await observedRefresh;
    expect(await signout).toEqual({ revocationConfirmed: false, cookieCleared: true });
    expect(getApplicationAuthSession()).toBeNull();
  });

  it('reports a failed server cookie clear even after successful token revocation', async () => {
    storeSession();
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      new Response(null, { status: url === '/api/session' ? 500 : 204 })));
    expect(await signOutApplication()).toEqual({ revocationConfirmed: true, cookieCleared: false });
    expect(getApplicationAuthSession()).toBeNull();
    expect(getApiActivity()).toEqual({ pending: 0, failed: false });
  });
});
