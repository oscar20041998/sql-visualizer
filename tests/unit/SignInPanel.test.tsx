import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SignInPanel from '@/components/auth/SignInPanel';
import { APPLICATION_AUTH_STORAGE_KEY, isDemoAuthenticated } from '@/lib/demoAuth';
import { resetTestStorage } from '../utils/test-setup';

// jsdom renders outside the App Router context, so the router hook is mocked.
const pushMock = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  resetTestStorage();
  pushMock.mockClear();
});

function stubApplicationApi(
  loginPayload: unknown,
  options: { loginStatus?: number; profileStatus?: number; profilePayload?: unknown } = {}
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/auth/login') {
      return new Response(JSON.stringify(loginPayload), {
        status: options.loginStatus ?? 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url === '/api/user/profile') {
      return new Response(JSON.stringify(options.profilePayload ?? { lastLoginAt: null }), {
        status: options.profileStatus ?? 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });
  globalThis.fetch = fetchMock as typeof fetch;
  return fetchMock;
}

describe('SignInPanel (specs/006-login-ui-redesign T016 regression guard)', () => {
  it('renders the login/register tablist with login selected by default', () => {
    render(<SignInPanel />);

    expect(screen.getByRole('tablist', { name: 'Authentication mode' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Login' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Register' })).toHaveAttribute('aria-selected', 'false');
  });

  it('keeps the login form fields labelled and switches to the register panel on tab click', () => {
    render(<SignInPanel />);

    expect(screen.getByLabelText('Email address')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Register' }));

    expect(screen.getByRole('tab', { name: 'Register' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Create password')).toBeInTheDocument();
  });

  it('registers with username, email, and password and returns to login without authenticating', async () => {
    const fetchMock = stubApplicationApi({}, { loginStatus: 200 });
    fetchMock.mockImplementation(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === '/api/auth/register') {
        return new Response(
          JSON.stringify({ userId: 'new-user-id', message: 'User registered successfully' }),
          { status: 201, headers: { 'content-type': 'application/json' } }
        );
      }
      if (String(input) === '/api/session') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    render(<SignInPanel />);

    fireEvent.click(screen.getByRole('tab', { name: 'Register' }));
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'nguyenvana' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'a@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Create password'), {
      target: { value: 'your-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Register account' }));

    await vi.waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Login' })).toHaveAttribute('aria-selected', 'true')
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register',
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          username: 'nguyenvana',
          email: 'a@example.com',
          password: 'your-password',
        }),
      })
    );
    expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
    expect(screen.getByLabelText('Email address')).toHaveValue('a@example.com');
    expect(isDemoAuthenticated()).toBe(false);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('shows an error and stays in the registration tab when registration is not created', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 400 }));
    globalThis.fetch = fetchMock as typeof fetch;
    render(<SignInPanel />);

    fireEvent.click(screen.getByRole('tab', { name: 'Register' }));
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'nguyenvana' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'a@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Create password'), {
      target: { value: 'your-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Register account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to create your account.');
    expect(screen.getByRole('tab', { name: 'Register' })).toHaveAttribute('aria-selected', 'true');
    expect(isDemoAuthenticated()).toBe(false);
  });

  it('toggles password visibility with the labelled eye button', () => {
    render(<SignInPanel />);

    const password = screen.getByLabelText('Password') as HTMLInputElement;
    const toggle = screen.getByRole('button', { name: 'Show password' });

    expect(password.type).toBe('password');
    fireEvent.click(toggle);

    expect(password.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('renders the Google and Microsoft brand marks on their sign-in buttons', () => {
    render(<SignInPanel />);

    expect(screen.getByTestId('google-logo').querySelectorAll('path')).toHaveLength(4);
    expect(screen.getByTestId('microsoft-logo').querySelectorAll('rect')).toHaveLength(4);
  });
});

describe('SignInPanel interaction states (T029)', () => {
  it('surfaces a visible alert when the server rejects the credentials', async () => {
    stubApplicationApi({ error: 'Invalid credentials.' }, { loginStatus: 401 });
    render(<SignInPanel />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'wrong@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The email or password is incorrect.'
    );
    expect(isDemoAuthenticated()).toBe(false);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('stores the backend tokens and login time, and navigates to the workspace', async () => {
    const loginTime = '2026-11-28T07:15:00Z';
    const fetchMock = stubApplicationApi({
      token: 'application-jwt',
      refreshToken: 'application-refresh-token',
      lastLoginAt: loginTime,
    });
    render(<SignInPanel />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '1234@' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await vi.waitFor(() => expect(isDemoAuthenticated()).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'user@example.com', password: '1234@' }),
      })
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/session',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ kind: 'application', token: 'application-jwt' }),
      })
    );
    expect(JSON.parse(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY) || '{}')).toEqual({
      token: 'application-jwt',
      refreshToken: 'application-refresh-token',
      lastLoginAt: loginTime,
    });
    expect(fetchMock).not.toHaveBeenCalledWith('/api/user/profile', expect.anything());
    expect(pushMock).toHaveBeenCalledWith('/query-input');
  });

  it('preserves a null login time returned by the backend without requesting a profile', async () => {
    const fetchMock = stubApplicationApi({
      token: 'application-jwt',
      refreshToken: 'application-refresh-token',
      lastLoginAt: null,
    });
    render(<SignInPanel />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'first@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await vi.waitFor(() => expect(pushMock).toHaveBeenCalledWith('/query-input'));
    expect(JSON.parse(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY) || '{}').lastLoginAt).toBe(
      null
    );
    expect(fetchMock).not.toHaveBeenCalledWith('/api/user/profile', expect.anything());
  });

  it('loads the login time from the authenticated profile when login omits it', async () => {
    const fetchMock = stubApplicationApi(
      { token: 'application-jwt', refreshToken: 'application-refresh-token' },
      { profilePayload: { lastLoginAt: '2026-11-27T18:30:00Z' } }
    );
    render(<SignInPanel />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await vi.waitFor(() => expect(pushMock).toHaveBeenCalledWith('/query-input'));
    expect(JSON.parse(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY) || '{}').lastLoginAt).toBe(
      '2026-11-27T18:30:00Z'
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/profile',
      expect.objectContaining({ headers: { Authorization: 'Bearer application-jwt' } })
    );
  });

  it('reports a profile loading failure when login does not include lastLoginAt', async () => {
    const fetchMock = stubApplicationApi(
      { token: 'application-jwt', refreshToken: 'application-refresh-token' },
      { profileStatus: 503 }
    );
    render(<SignInPanel />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await vi.waitFor(() => expect(pushMock).toHaveBeenCalledWith('/query-input'));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/profile',
      expect.objectContaining({
        headers: { Authorization: 'Bearer application-jwt' },
      })
    );
    expect(JSON.parse(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY) || '{}').lastLoginAt).toBe(
      null
    );
    expect(isDemoAuthenticated()).toBe(true);
  });

  it('explains which OAuth client ID is missing instead of opening a fake login popup', () => {
    const originalClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    delete process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    const openSpy = vi.spyOn(window, 'open');

    try {
      render(<SignInPanel />);
      fireEvent.click(screen.getByRole('button', { name: 'Google' }));

      expect(screen.getByRole('alert')).toHaveTextContent('NEXT_PUBLIC_GOOGLE_CLIENT_ID');
      expect(openSpy).not.toHaveBeenCalled();
    } finally {
      openSpy.mockRestore();
      if (originalClientId !== undefined)
        process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = originalClientId;
    }
  });
});
