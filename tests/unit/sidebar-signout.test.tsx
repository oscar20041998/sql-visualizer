import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '@/components/Sidebar';
import { APPLICATION_AUTH_STORAGE_KEY } from '@/lib/demoAuth';
import { DEFAULT_SETTINGS, useAppStore } from '@/lib/store';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, prefetch: vi.fn() }),
  usePathname: () => '/query-input',
}));
vi.mock('sonner', () => ({
  toast: { success: mocks.success, warning: mocks.warning, error: vi.fn(), info: vi.fn() },
}));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  useAppStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'en' } });
  localStorage.setItem(APPLICATION_AUTH_STORAGE_KEY, JSON.stringify({
    token: 'access-token',
    refreshToken: 'refresh-token',
    lastLoginAt: null,
  }));
  vi.stubGlobal('navigator', {
    locks: { request: (_name: string, callback: () => Promise<unknown>) => callback() },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sidebar sign out', () => {
  it.each([
    [204, true],
    [500, false],
  ])('clears local state and navigates to login for server status %s', async (status: number, confirmed: boolean) => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/auth/signout') return new Response(null, { status });
      if (url === '/api/user/profile') return Response.json({ username: 'test' });
      return new Response(null, { status: 204 });
    }));
    render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/login'));
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBeNull();
    if (confirmed) {
      expect(mocks.success).toHaveBeenCalledWith('Successfully signed out.');
      expect(mocks.warning).not.toHaveBeenCalled();
    } else {
      expect(mocks.warning).toHaveBeenCalledWith(
        'Signed out locally, but the server did not confirm session revocation.'
      );
      expect(mocks.success).not.toHaveBeenCalled();
    }
  });

  it('warns when the server session cookie cannot be cleared', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/auth/signout') return new Response(null, { status: 204 });
      if (url === '/api/session') return new Response(null, { status: 500 });
      return Response.json({ username: 'test' });
    }));
    render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/login'));
    expect(mocks.warning).toHaveBeenCalledWith(
      'Signed out locally, but the server session cookie could not be cleared.'
    );
    expect(mocks.success).not.toHaveBeenCalled();
  });
});
