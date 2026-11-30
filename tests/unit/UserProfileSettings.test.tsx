import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import UserProfileSettings from '@/app/settings-preferences/components/UserProfileSettings';
import {
  UserAuthIdentityLinkError,
  type AuthIdentityProvider,
  type UserProfile,
  type UserProfileLoadState,
  type UserProfilePatch,
} from '@/lib/userAccountApi';
import { APPLICATION_AUTH_STORAGE_KEY } from '@/lib/demoAuth';
import { resetTestStorage } from '../utils/test-setup';

const oauthMocks = vi.hoisted(() => ({
  getMicrosoftIdToken: vi.fn(),
  isMicrosoftOAuthCancelled: vi.fn(),
}));
const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock('@react-oauth/google', async () => {
  const React = await import('react');
  return {
    GoogleOAuthProvider: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

vi.mock('@/components/auth/GoogleOAuthButton', async () => {
  const React = await import('react');
  return {
    default: ({
      children,
      onStart,
      onIdToken,
    }: {
      children: ReactNode;
      onStart(): void;
      onIdToken(idToken: string): void;
    }) =>
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: () => {
            onStart();
            onIdToken('provider-id-token');
            onIdToken('provider-id-token');
          },
        },
        children
      ),
  };
});

vi.mock('@/lib/oauthProviders', () => oauthMocks);
vi.mock('sonner', () => ({ toast: toastMocks }));

beforeEach(() => {
  resetTestStorage();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', 'test-google-client-id');
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', 'test-microsoft-client-id');
  oauthMocks.isMicrosoftOAuthCancelled.mockReturnValue(false);
});

function renderProfile(
  profileState: UserProfileLoadState,
  onRetry = vi.fn(),
  onSave = vi.fn(async (_patch: UserProfilePatch) => {}),
  onLinkIdentity = vi.fn(async (_provider: 'google' | 'microsoft', _idToken: string) => {})
) {
  render(
    <UserProfileSettings
      locale="en"
      profileState={profileState}
      onRetry={onRetry}
      onSave={onSave}
      onLinkIdentity={onLinkIdentity}
    />
  );
  return { onRetry, onSave, onLinkIdentity };
}

const profile: UserProfile = {
  id: 'user-id',
  username: 'analyst',
  email: 'analyst@example.com',
  displayName: 'SQL Analyst',
  avatarUrl: null,
};

const linkedProviderCases: Array<{
  label: string;
  linkedProviders?: AuthIdentityProvider[];
}> = [
  { label: 'no providers linked', linkedProviders: [] },
  { label: 'only Google linked', linkedProviders: ['google'] },
  { label: 'only Microsoft linked', linkedProviders: ['microsoft'] },
  { label: 'both providers linked', linkedProviders: ['google', 'microsoft'] },
  { label: 'linkedProviders is absent' },
];

describe('UserProfileSettings', () => {
  it('displays the backend last-login timestamp using the user locale', () => {
    const lastLoginAt = '2026-11-28T10:00:00Z';
    renderProfile({
      status: 'loaded',
      profile: { ...profile, lastLoginAt },
    });

    expect(screen.getByText('SQL Analyst')).toBeInTheDocument();
    expect(screen.getByText('analyst@example.com')).toBeInTheDocument();
    expect(screen.getByText('analyst')).toBeInTheDocument();
    expect(screen.getByText('Last login')).toBeInTheDocument();
    expect(
      screen.getByText(
        new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(lastLoginAt)
        )
      )
    ).toBeInTheDocument();
  });

  it('shows an explicit message when the backend reports no login timestamp', () => {
    renderProfile({ status: 'loaded', profile: { ...profile, lastLoginAt: null } });

    expect(screen.getByText('No previous login recorded')).toBeInTheDocument();
  });

  it('falls back to the username when the backend display name is null', () => {
    renderProfile({ status: 'loaded', profile: { ...profile, displayName: null } });

    expect(screen.getByText('analyst')).toBeInTheDocument();
  });

  it('displays the backend avatar URL in profile details and the edit form', async () => {
    const avatarUrl = 'https://example.com/avatar.png';
    const { container } = render(
      <UserProfileSettings
        locale="en"
        profileState={{ status: 'loaded', profile: { ...profile, avatarUrl } }}
        onRetry={vi.fn()}
        onSave={vi.fn(async (_patch: UserProfilePatch) => {})}
        onLinkIdentity={vi.fn(async () => {})}
      />
    );

    expect(container.querySelector(`img[src="${avatarUrl}"]`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    await waitFor(() => expect(screen.getByLabelText('Avatar URL')).toHaveValue(avatarUrl));
  });

  it('offers retry when loading the backend profile fails', () => {
    const { onRetry } = renderProfile({ status: 'error' });

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('sends profile edits to its save callback without changing server-managed fields', async () => {
    const onSave = vi.fn(async (_patch: UserProfilePatch) => {});
    renderProfile(
      { status: 'loaded', profile: { ...profile, lastLoginAt: null } },
      vi.fn(),
      onSave
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'SQL Explorer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ displayName: 'SQL Explorer', avatarUrl: null })
    );
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty('lastLoginAt');
  });

  it('links Google without replacing the current application session or showing a saved status', async () => {
    const applicationSession = JSON.stringify({
      token: 'application-jwt',
      refreshToken: 'application-refresh-token',
      lastLoginAt: null,
    });
    localStorage.setItem(APPLICATION_AUTH_STORAGE_KEY, applicationSession);
    const onLinkIdentity = vi.fn(async (_provider: 'google' | 'microsoft', _idToken: string) => {});
    renderProfile({ status: 'loaded', profile }, vi.fn(), undefined, onLinkIdentity);

    fireEvent.click(screen.getByRole('button', { name: 'Connect Google' }));

    await waitFor(() => {
      expect(onLinkIdentity).toHaveBeenCalledWith('google', 'provider-id-token');
      expect(onLinkIdentity).toHaveBeenCalledTimes(1);
    });
    expect(toastMocks.success).toHaveBeenCalledWith('Google account linked successfully.');
    expect(localStorage.getItem(APPLICATION_AUTH_STORAGE_KEY)).toBe(applicationSession);
  });

  it.each(linkedProviderCases)(
    'reflects the backend profile when $label',
    ({ linkedProviders }: (typeof linkedProviderCases)[number]) => {
      const linked = linkedProviders ?? [];
      renderProfile({
        status: 'loaded',
        profile: { ...profile, ...(linkedProviders ? { linkedProviders } : {}) },
      });

      for (const provider of ['google', 'microsoft'] as const) {
        const name = provider === 'google' ? 'Google' : 'Microsoft';
        if (linked.includes(provider)) {
          expect(screen.getByRole('button', { name: `${name}: Linked` })).toBeDisabled();
          expect(screen.getByTestId(`${provider}-logo`)).toBeInTheDocument();
          expect(screen.queryByRole('button', { name: `Connect ${name}` })).not.toBeInTheDocument();
        } else {
          expect(screen.getByRole('button', { name: `Connect ${name}` })).toBeInTheDocument();
        }
      }
    }
  );

  it('explains a 409 identity conflict without claiming the identity was linked', async () => {
    oauthMocks.getMicrosoftIdToken.mockResolvedValue('microsoft-id-token');
    const onLinkIdentity = vi.fn(async (_provider: 'google' | 'microsoft', _idToken: string) => {
      throw new UserAuthIdentityLinkError(409, 'OAUTH_IDENTITY_ALREADY_LINKED');
    });
    renderProfile({ status: 'loaded', profile }, vi.fn(), undefined, onLinkIdentity);

    fireEvent.click(screen.getByRole('button', { name: 'Connect Microsoft' }));

    await waitFor(() =>
      expect(toastMocks.error).toHaveBeenCalledWith(
        'This Microsoft identity is already linked to another account.'
      )
    );
    expect(onLinkIdentity).toHaveBeenCalledWith('microsoft', 'microsoft-id-token');
  });

  it('does not call the linking API when Microsoft OAuth is cancelled', async () => {
    oauthMocks.getMicrosoftIdToken.mockRejectedValue(new Error('user_cancelled'));
    oauthMocks.isMicrosoftOAuthCancelled.mockReturnValue(true);
    const onLinkIdentity = vi.fn(async (_provider: 'google' | 'microsoft', _idToken: string) => {});
    renderProfile({ status: 'loaded', profile }, vi.fn(), undefined, onLinkIdentity);

    fireEvent.click(screen.getByRole('button', { name: 'Connect Microsoft' }));

    await waitFor(() =>
      expect(toastMocks.info).toHaveBeenCalledWith('Microsoft account linking was cancelled.')
    );
    expect(onLinkIdentity).not.toHaveBeenCalled();
  });

  it('shows a recoverable error when the linking API request fails', async () => {
    oauthMocks.getMicrosoftIdToken.mockResolvedValue('microsoft-id-token');
    const onLinkIdentity = vi.fn(async (_provider: 'google' | 'microsoft', _idToken: string) => {
      throw new TypeError('Failed to fetch');
    });
    renderProfile({ status: 'loaded', profile }, vi.fn(), undefined, onLinkIdentity);

    fireEvent.click(screen.getByRole('button', { name: 'Connect Microsoft' }));

    await waitFor(() =>
      expect(toastMocks.error).toHaveBeenCalledWith(
        'Could not link Microsoft account. Check your connection and try again.'
      )
    );
    expect(screen.getByRole('button', { name: 'Connect Microsoft' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Microsoft: Linked' })).not.toBeInTheDocument();
  });

  it('keeps the provider action busy and sends only one link request while the API is pending', async () => {
    let resolveRequest!: () => void;
    const request = new Promise<void>((resolve) => {
      resolveRequest = resolve;
    });
    const onLinkIdentity = vi.fn(
      async (_provider: 'google' | 'microsoft', _idToken: string) => request
    );
    oauthMocks.getMicrosoftIdToken.mockResolvedValue('microsoft-id-token');
    renderProfile({ status: 'loaded', profile }, vi.fn(), undefined, onLinkIdentity);

    fireEvent.click(screen.getByRole('button', { name: 'Connect Microsoft' }));

    const pendingButton = await screen.findByRole('button', {
      name: 'Connecting Microsoft…',
    });
    await waitFor(() => expect(onLinkIdentity).toHaveBeenCalledOnce());
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(pendingButton);
    expect(onLinkIdentity).toHaveBeenCalledOnce();

    resolveRequest();
    await waitFor(() => expect(toastMocks.success).toHaveBeenCalled());
  });
});
