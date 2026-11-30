import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SettingsContent from '@/app/settings-preferences/components/SettingsContent';
import { APPLICATION_AUTH_STORAGE_KEY } from '@/lib/demoAuth';
import { DEFAULT_SETTINGS, useAppStore } from '@/lib/store';
import { resetTestStorage } from '../utils/test-setup';

const oauthMocks = vi.hoisted(() => ({
  getMicrosoftIdToken: vi.fn(),
  isMicrosoftOAuthCancelled: vi.fn(),
}));

vi.mock('@/lib/oauthProviders', () => oauthMocks);

beforeEach(() => {
  resetTestStorage();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', '');
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', 'test-microsoft-client-id');
  oauthMocks.getMicrosoftIdToken.mockResolvedValue('provider-id-token');
  oauthMocks.isMicrosoftOAuthCancelled.mockReturnValue(false);
});

describe('SettingsContent account-backed data', () => {
  it('loads settings and profile from the backend, then PATCHes settings changes', async () => {
    window.localStorage.setItem(
      APPLICATION_AUTH_STORAGE_KEY,
      JSON.stringify({
        token: 'application-jwt',
        refreshToken: 'refresh-token',
        lastLoginAt: '2026-11-28T10:00:00Z',
      })
    );
    useAppStore.setState((state) => ({
      settings: { ...state.settings, theme: 'dark' },
    }));

    const backendSettings = { ...DEFAULT_SETTINGS, theme: 'light' as const };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path === '/api/user/profile') {
        return new Response(
          JSON.stringify({
            username: 'analyst',
            email: 'analyst@example.com',
            displayName: 'SQL Analyst',
            lastLoginAt: '2026-11-28T10:00:00Z',
            linkedProviders: ['google'],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (init?.method === 'PATCH') {
        const patch = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(JSON.stringify({ ...backendSettings, ...patch }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }

      return new Response(JSON.stringify(backendSettings), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SettingsContent />);

    const themeSwitch = await screen.findByRole('switch');
    expect(themeSwitch).toHaveAttribute('aria-checked', 'false');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/settings',
      expect.objectContaining({ method: 'GET' })
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/profile',
      expect.objectContaining({ method: 'GET' })
    );

    fireEvent.click(themeSwitch);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/user/settings',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ theme: 'dark' }),
        })
      )
    );

    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(await screen.findByText('SQL Analyst')).toBeInTheDocument();
    expect(screen.getByText('Last login')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Google: Linked' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Connect Microsoft' })).toBeInTheDocument();
  });

  it('blocks settings controls and offers retry if backend settings cannot be loaded', async () => {
    window.localStorage.setItem(
      APPLICATION_AUTH_STORAGE_KEY,
      JSON.stringify({ token: 'application-jwt', refreshToken: 'refresh-token', lastLoginAt: null })
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ email: 'analyst@example.com' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(new Response('Unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ email: 'analyst@example.com' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(DEFAULT_SETTINGS), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<SettingsContent />);

    expect(
      await screen.findByText('Could not load your account settings. Try again.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('switch')).toBeInTheDocument();
  });

  it('replaces a provider connect button with its logo after the backend confirms linking', async () => {
    const applicationSession = JSON.stringify({
      token: 'application-jwt',
      refreshToken: 'refresh-token',
      lastLoginAt: null,
    });
    window.localStorage.setItem(APPLICATION_AUTH_STORAGE_KEY, applicationSession);
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path === '/api/user/profile') {
        return new Response(
          JSON.stringify({
            username: 'analyst',
            email: 'analyst@example.com',
            avatarUrl: null,
            linkedProviders: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (path === '/api/user/auth-identities') {
        return new Response(JSON.stringify({ provider: 'microsoft', linked: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }

      if (init?.method === 'PATCH') {
        return new Response(JSON.stringify(DEFAULT_SETTINGS), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }

      return new Response(JSON.stringify(DEFAULT_SETTINGS), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<SettingsContent />);

    await screen.findByRole('switch');
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Microsoft' }));

    expect(await screen.findByRole('button', { name: 'Microsoft: Linked' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Connect Microsoft' })).not.toBeInTheDocument();
    expect(oauthMocks.getMicrosoftIdToken).toHaveBeenCalledWith('test-microsoft-client-id');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/auth-identities',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer application-jwt' }),
        body: JSON.stringify({ provider: 'microsoft', idToken: 'provider-id-token' }),
      })
    );
    expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/oauth', expect.anything());
    expect(window.localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBe(applicationSession);
  });
});
