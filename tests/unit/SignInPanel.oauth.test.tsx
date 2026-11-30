import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SignInPanel from '@/components/auth/SignInPanel';
import { APPLICATION_AUTH_STORAGE_KEY, isDemoAuthenticated } from '@/lib/demoAuth';
import { resetTestStorage } from '../utils/test-setup';

const OAUTH_API_URL = 'http://localhost:8080/api/auth/oauth';

const oauthMocks = vi.hoisted(() => ({
  push: vi.fn(),
  getMicrosoftIdToken: vi.fn(),
  isMicrosoftOAuthCancelled: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: oauthMocks.push, replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@react-oauth/google', async () => {
  const React = await import('react');
  return {
    GoogleOAuthProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    useGoogleOAuth: () => ({
      clientId: 'test-google-client-id',
      scriptLoadedSuccessfully: true,
    }),
  };
});

vi.mock('@/lib/oauthProviders', () => ({
  getMicrosoftIdToken: oauthMocks.getMicrosoftIdToken,
  isMicrosoftOAuthCancelled: oauthMocks.isMicrosoftOAuthCancelled,
}));

type GooglePromptNotification = {
  isNotDisplayed(): boolean;
  isSkippedMoment(): boolean;
  isDismissedMoment(): boolean;
};

let googleCredentialCallback: ((response: { credential?: string }) => void) | undefined;
let googlePromptCallback: ((notification: GooglePromptNotification) => void) | undefined;
const googleInitialize = vi.fn(
  (config: { client_id: string; callback(response: { credential?: string }): void }) => {
    googleCredentialCallback = config.callback;
  }
);
const googlePrompt = vi.fn((callback: (notification: GooglePromptNotification) => void) => {
  googlePromptCallback = callback;
});

function installGoogleSdk() {
  Object.defineProperty(window, 'google', {
    configurable: true,
    value: { accounts: { id: { initialize: googleInitialize, prompt: googlePrompt } } },
  });
}

function stubOAuthBackend(status = 200) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) === OAUTH_API_URL) {
      return new Response(
        JSON.stringify({
          token: 'application-jwt',
          refreshToken: 'application-refresh-token',
          lastLoginAt: '2026-11-29T10:31:58.586537Z',
        }),
        { status, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function submitGoogleCredential(idToken: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Google' }));
  await waitFor(() => expect(googlePrompt).toHaveBeenCalled());
  await act(async () => {
    googleCredentialCallback?.({ credential: idToken });
  });
}

beforeEach(() => {
  resetTestStorage();
  vi.restoreAllMocks();
  oauthMocks.push.mockClear();
  oauthMocks.getMicrosoftIdToken.mockReset();
  oauthMocks.isMicrosoftOAuthCancelled.mockReset();
  oauthMocks.isMicrosoftOAuthCancelled.mockReturnValue(false);
  googleInitialize.mockClear();
  googlePrompt.mockClear();
  googleCredentialCallback = undefined;
  googlePromptCallback = undefined;
  vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', 'test-google-client-id');
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', 'test-microsoft-client-id');
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:8080/api');
  installGoogleSdk();
});

describe('Google and Microsoft sign-in', () => {
  it('exchanges Google ID token and stores only backend-issued application tokens', async () => {
    const fetchMock = stubOAuthBackend();
    render(<SignInPanel />);

    await waitFor(() => expect(googleInitialize).toHaveBeenCalledOnce());
    await submitGoogleCredential('google-id-token');

    await waitFor(() => expect(oauthMocks.push).toHaveBeenCalledWith('/query-input'));
    expect(fetchMock).toHaveBeenCalledWith(
      OAUTH_API_URL,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ provider: 'google', idToken: 'google-id-token' }),
      })
    );
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBe(
      JSON.stringify({
        token: 'application-jwt',
        refreshToken: 'application-refresh-token',
        lastLoginAt: '2026-11-29T10:31:58.586537Z',
      })
    );
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).not.toContain('google-id-token');
    expect(isDemoAuthenticated()).toBe(true);
  });

  it.each([
    [401, 'The provider could not be verified.'],
    [409, 'This provider identity conflicts with an existing account.'],
    [404, 'Google sign-in is unavailable because the backend does not yet verify OAuth'],
  ])(
    'does not authenticate when the backend responds %s',
    async (status: number, message: string) => {
      const fetchMock = stubOAuthBackend(status);
      render(<SignInPanel />);

      await waitFor(() => expect(googleInitialize).toHaveBeenCalledOnce());
      await submitGoogleCredential('google-id-token');

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBeNull();
      expect(isDemoAuthenticated()).toBe(false);
      expect(oauthMocks.push).not.toHaveBeenCalled();
      if (status === 409) {
        expect(fetchMock).toHaveBeenCalledWith(
          OAUTH_API_URL,
          expect.objectContaining({
            body: JSON.stringify({ provider: 'google', idToken: 'google-id-token' }),
          })
        );
      }
    }
  );

  it('reports a dismissed Google prompt without calling the backend', async () => {
    const fetchMock = stubOAuthBackend();
    render(<SignInPanel />);

    await waitFor(() => expect(googleInitialize).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    await waitFor(() => expect(googlePrompt).toHaveBeenCalledOnce());
    act(() => {
      googlePromptCallback?.({
        isNotDisplayed: () => false,
        isSkippedMoment: () => false,
        isDismissedMoment: () => true,
      });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Authentication cancelled or rejected by the provider.'
    );
    expect(fetchMock).not.toHaveBeenCalledWith(OAUTH_API_URL, expect.anything());
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBeNull();
  });

  it('uses the Microsoft SDK ID token and does not authenticate when the user cancels', async () => {
    const fetchMock = stubOAuthBackend();
    oauthMocks.getMicrosoftIdToken.mockRejectedValue(new Error('user_cancelled'));
    oauthMocks.isMicrosoftOAuthCancelled.mockReturnValue(true);
    render(<SignInPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Microsoft' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Authentication cancelled or rejected by the provider.'
    );
    expect(oauthMocks.getMicrosoftIdToken).toHaveBeenCalledWith('test-microsoft-client-id');
    expect(fetchMock).not.toHaveBeenCalledWith(OAUTH_API_URL, expect.anything());
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBeNull();
  });

  it('exchanges the Microsoft SDK ID token with the OAuth backend', async () => {
    const fetchMock = stubOAuthBackend();
    oauthMocks.getMicrosoftIdToken.mockResolvedValue('microsoft-id-token');
    render(<SignInPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Microsoft' }));

    await waitFor(() => expect(oauthMocks.push).toHaveBeenCalledWith('/query-input'));
    expect(fetchMock).toHaveBeenCalledWith(
      OAUTH_API_URL,
      expect.objectContaining({
        body: JSON.stringify({ provider: 'microsoft', idToken: 'microsoft-id-token' }),
      })
    );
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toContain('application-jwt');
  });
});
