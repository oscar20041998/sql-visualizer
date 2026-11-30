import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Sidebar from '@/components/Sidebar';
import { DEFAULT_SETTINGS, useAppStore } from '@/lib/store';
import { APPLICATION_AUTH_STORAGE_KEY } from '@/lib/demoAuth';
import { USER_PROFILE_UPDATED_EVENT } from '@/lib/userAccountApi';
import { resetTestStorage } from '../utils/test-setup';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/query-input',
}));

beforeEach(() => {
  vi.unstubAllGlobals();
  resetTestStorage();
  useAppStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'en' } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('counts down the application token and renews it at expiry', async () => {
  const now = Date.parse('2026-11-29T00:00:00Z');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  const jwt = (exp: number) => `header.${btoa(JSON.stringify({ exp }))}.signature`;
  window.localStorage.setItem(
    APPLICATION_AUTH_STORAGE_KEY,
    JSON.stringify({ token: jwt(now / 1000 + 2), refreshToken: 'old', lastLoginAt: null })
  );
  vi.stubGlobal('navigator', {
    locks: { request: (_name: string, callback: () => Promise<unknown>) => callback() },
  });
  const fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/auth/refresh') {
      return Response.json({
        accessToken: jwt(now / 1000 + 3602),
        refreshToken: 'new',
        expiresIn: 3600,
      });
    }
    if (url === '/api/session') return Response.json({ ok: true });
    return Response.json({ email: 'analyst@example.com' });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<Sidebar />);

  expect(screen.getByText('Session expires in 2s')).toBeInTheDocument();
  clock.mockReturnValue(now + 1000);
  await waitFor(() => expect(screen.getByText('Session expires in 1s')).toBeInTheDocument(), {
    timeout: 3000,
  });
  clock.mockReturnValue(now + 2000);
  await waitFor(() => expect(screen.getByText('Session expires in 60m 0s')).toBeInTheDocument(), {
    timeout: 3000,
  });
  expect(
    fetchMock.mock.calls.filter((call: [string]) => call[0] === '/api/auth/refresh')
  ).toHaveLength(1);
});

it('signs out if the expired application session cannot be renewed', async () => {
  const token = `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 1 }))}.signature`;
  window.localStorage.setItem(
    APPLICATION_AUTH_STORAGE_KEY,
    JSON.stringify({ token, refreshToken: 'expired', lastLoginAt: null })
  );
  vi.stubGlobal('navigator', {
    locks: { request: (_name: string, callback: () => Promise<unknown>) => callback() },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 401 }))
  );
  render(<Sidebar />);
  await waitFor(() => expect(window.localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBeNull());
});

it('keeps navigation available while collapsing and expanding the sidebar', () => {
  render(<Sidebar />);
  expect(screen.getByRole('link', { name: 'Query Input' })).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));
  expect(screen.getByRole('link', { name: 'Query Input' })).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
  expect(screen.getByRole('link', { name: 'Query Input' })).toBeVisible();
});

it('announces whether the sidebar is expanded', () => {
  render(<Sidebar />);
  expect(screen.getByRole('button', { name: 'Collapse' })).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));
  expect(screen.getByRole('button', { name: 'Expand' })).toHaveAttribute('aria-expanded', 'false');
});

it.each(['2026-11-28T07:15:00Z', null])(
  'does not show the last login in the sidebar for %s',
  (lastLoginAt: string | null) => {
    window.localStorage.setItem(
      APPLICATION_AUTH_STORAGE_KEY,
      JSON.stringify({ token: 'token', refreshToken: 'refresh', lastLoginAt })
    );
    render(<Sidebar />);

    expect(screen.queryByText('Last login')).not.toBeInTheDocument();
    expect(screen.queryByText('No previous login recorded')).not.toBeInTheDocument();
    expect(screen.getByText('Session expiry unavailable')).toBeInTheDocument();
  }
);

it('loads the backend avatar and refreshes account details after a profile update', async () => {
  const firstAvatarUrl = 'https://example.com/first-avatar.png';
  const updatedAvatarUrl = 'https://example.com/updated-avatar.png';
  const profileResponse = (avatarUrl: string) =>
    new Response(
      JSON.stringify({
        username: 'analyst',
        email: 'analyst@example.com',
        displayName: 'SQL Analyst',
        avatarUrl,
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(profileResponse(firstAvatarUrl))
    .mockResolvedValueOnce(profileResponse(updatedAvatarUrl));
  vi.stubGlobal('fetch', fetchMock);
  window.localStorage.setItem(
    APPLICATION_AUTH_STORAGE_KEY,
    JSON.stringify({ token: 'application-jwt', refreshToken: 'refresh-token', lastLoginAt: null })
  );

  render(<Sidebar />);

  expect(await screen.findByText('SQL Analyst')).toBeInTheDocument();
  expect(document.querySelector(`img[src="${firstAvatarUrl}"]`)).toBeInTheDocument();
  const options = fetchMock.mock.calls[0]?.[1];
  expect(new Headers(options?.headers).get('authorization')).toBe('Bearer application-jwt');

  window.dispatchEvent(new Event(USER_PROFILE_UPDATED_EVENT));

  await waitFor(() =>
    expect(document.querySelector(`img[src="${updatedAvatarUrl}"]`)).toBeInTheDocument()
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
