import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APPLICATION_AUTH_STORAGE_KEY,
  currentSessionOwner,
  getApplicationAuthSession,
  getApplicationSessionExpiry,
  refreshApplicationSession,
} from '@/lib/demoAuth';

const now = Date.parse('2026-11-29T00:00:00Z');
const jwt = (exp: number) => `header.${btoa(JSON.stringify({ exp }))}.signature`;
const expired = jwt(now / 1000 - 1);
const fresh = jwt(now / 1000 + 3600);

function storeSession(token = expired, refreshToken = 'old-refresh') {
  window.localStorage.setItem(
    APPLICATION_AUTH_STORAGE_KEY,
    JSON.stringify({ token, refreshToken, lastLoginAt: null })
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(Date, 'now').mockReturnValue(now);
  vi.stubGlobal('navigator', {
    locks: { request: (_name: string, callback: () => Promise<unknown>) => callback() },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('application session refresh', () => {
  it('rotates tokens with only the refresh token and preserves workspace ownership', async () => {
    storeSession();
    const owner = currentSessionOwner();
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
      url === '/api/auth/refresh'
        ? Response.json({
            accessToken: fresh,
            token: fresh,
            refreshToken: 'rotated',
            expiresIn: 3600,
          })
        : Response.json({ ok: true })
    );
    vi.stubGlobal('fetch', fetchMock);

    await refreshApplicationSession();

    const request = fetchMock.mock.calls[0];
    expect(request[0]).toBe('/api/auth/refresh');
    const options = request[1] as unknown as RequestInit;
    expect(JSON.parse(String(options.body))).toEqual({ refreshToken: 'old-refresh' });
    expect(new Headers(options.headers).has('authorization')).toBe(false);
    expect(getApplicationAuthSession()).toMatchObject({ token: fresh, refreshToken: 'rotated' });
    expect(currentSessionOwner()).toBe(owner);
    expect(getApplicationSessionExpiry(getApplicationAuthSession()!)).toBe(now + 3600 * 1000);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/session');
  });

  it('deduplicates concurrent refresh requests', async () => {
    storeSession();
    let resolve: (value: Response) => void = () => {};
    const fetchMock = vi.fn((url: string) =>
      url === '/api/auth/refresh'
        ? new Promise<Response>((done) => {
            resolve = done;
          })
        : Promise.resolve(Response.json({ ok: true }))
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = refreshApplicationSession();
    const second = refreshApplicationSession();
    expect(first).toBe(second);
    resolve(Response.json({ accessToken: fresh, refreshToken: 'rotated', expiresIn: 3600 }));
    await Promise.all([first, second]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not restore a signed-out session after a delayed response', async () => {
    storeSession();
    let resolve: (value: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((done) => {
            resolve = done;
          })
      )
    );
    const pending = refreshApplicationSession();
    window.localStorage.removeItem(APPLICATION_AUTH_STORAGE_KEY);
    resolve(Response.json({ accessToken: fresh, refreshToken: 'rotated', expiresIn: 3600 }));
    expect(await pending).toBeNull();
    expect(getApplicationAuthSession()).toBeNull();
  });

  it('reports refresh rejection and invalid responses without overwriting the session', async () => {
    storeSession();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ accessToken: fresh, expiresIn: 3600 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(refreshApplicationSession()).rejects.toThrow('Session refresh failed (401)');
    await expect(refreshApplicationSession()).rejects.toThrow('invalid response');
    expect(getApplicationAuthSession()?.refreshToken).toBe('old-refresh');
  });

  it('rechecks the stored token after waiting for another tab to finish refreshing', async () => {
    storeSession();
    let enter: () => void = () => {};
    vi.stubGlobal('navigator', {
      locks: {
        request: (_name: string, callback: () => Promise<unknown>) =>
          new Promise((resolve, reject) => {
            enter = () => {
              void callback().then(resolve, reject);
            };
          }),
      },
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const pending = refreshApplicationSession();
    storeSession(fresh, 'rotated-by-another-tab');
    enter();
    expect(await pending).toMatchObject({ refreshToken: 'rotated-by-another-tab' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the refreshed session and reports when the AI cookie cannot be renewed', async () => {
    storeSession();
    const onAiFailure = vi.fn();
    window.addEventListener('sqlvisualizer-ai-session-refresh-failed', onAiFailure);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/auth/refresh'
          ? Response.json({ accessToken: fresh, refreshToken: 'rotated', expiresIn: 3600 })
          : new Response(null, { status: 503 })
      )
    );
    await refreshApplicationSession();
    window.removeEventListener('sqlvisualizer-ai-session-refresh-failed', onAiFailure);
    expect(getApplicationAuthSession()?.refreshToken).toBe('rotated');
    expect(onAiFailure).toHaveBeenCalledOnce();
  });

  it('reports missing expiry without inventing a deadline', () => {
    storeSession('not-a-jwt');
    expect(getApplicationSessionExpiry(getApplicationAuthSession()!)).toBeNull();
  });
});
