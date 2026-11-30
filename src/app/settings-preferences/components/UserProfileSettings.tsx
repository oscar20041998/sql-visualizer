'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { toast } from 'sonner';
import { getT, type Locale } from '@/lib/i18n';
import GoogleOAuthButton from '@/components/auth/GoogleOAuthButton';
import OAuthProviderLogo from '@/components/auth/OAuthProviderLogo';
import { getMicrosoftIdToken, isMicrosoftOAuthCancelled } from '@/lib/oauthProviders';
import {
  UserAuthIdentityLinkError,
  type AuthIdentityProvider,
  type UserProfileLoadState,
  type UserProfilePatch,
} from '@/lib/userAccountApi';

interface UserProfileSettingsProps {
  locale: Locale;
  profileState: UserProfileLoadState;
  onRetry: () => void;
  onSave: (patch: UserProfilePatch) => Promise<void>;
  onLinkIdentity: (provider: AuthIdentityProvider, idToken: string) => Promise<void>;
}

export default function UserProfileSettings({
  locale,
  profileState,
  onRetry,
  onSave,
  onLinkIdentity,
}: UserProfileSettingsProps) {
  const t = getT(locale);
  const [isEditing, setIsEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [linkingProvider, setLinkingProvider] = useState<AuthIdentityProvider | null>(null);
  const activeLinkRef = useRef<AuthIdentityProvider | null>(null);
  const identityRequestInFlight = useRef(false);
  const linkedProviders =
    profileState.status === 'loaded' ? (profileState.profile.linkedProviders ?? []) : [];
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  const microsoftClientId = process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID?.trim();

  useEffect(() => {
    if (profileState.status !== 'loaded') return;
    setDisplayName(profileState.profile.displayName || profileState.profile.username || '');
    setAvatarUrl(profileState.profile.avatarUrl || '');
  }, [profileState]);

  const formatLastLogin = (value: string | null | undefined): string => {
    if (value == null) return t.authLastLoginNoRecord;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return t.authLastLoginUnavailable;
    return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  };

  const submitProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedName = displayName.trim();
    if (!normalizedName) {
      setSaveError(true);
      return;
    }

    setIsSaving(true);
    setSaveError(false);
    try {
      await onSave({
        displayName: normalizedName,
        avatarUrl: avatarUrl.trim() || null,
      });
      setIsEditing(false);
      toast.success(t.settingsProfileSaved);
    } catch {
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const providerName = (provider: AuthIdentityProvider) =>
    provider === 'google' ? 'Google' : 'Microsoft';

  const startLinking = (provider: AuthIdentityProvider) => {
    if (linkedProviders.includes(provider) || activeLinkRef.current !== null) return false;
    activeLinkRef.current = provider;
    setLinkingProvider(provider);
    return true;
  };

  const stopLinking = (provider: AuthIdentityProvider) => {
    if (activeLinkRef.current !== provider) return;
    activeLinkRef.current = null;
    setLinkingProvider(null);
  };

  const showProviderNotConfigured = (provider: AuthIdentityProvider) => {
    const name = providerName(provider);
    const variable =
      provider === 'google' ? 'NEXT_PUBLIC_GOOGLE_CLIENT_ID' : 'NEXT_PUBLIC_MICROSOFT_CLIENT_ID';
    toast.error(
      t.authSocialLoginNotConfigured.replace('{provider}', name).replace('{variable}', variable)
    );
  };

  const completeIdentityLink = async (provider: AuthIdentityProvider, idToken: string) => {
    if (linkedProviders.includes(provider)) {
      stopLinking(provider);
      return;
    }
    if (activeLinkRef.current !== provider || identityRequestInFlight.current) return;

    identityRequestInFlight.current = true;
    try {
      await onLinkIdentity(provider, idToken);
      toast.success(t.settingsLinkedAccountSuccess.replace('{provider}', providerName(provider)));
    } catch (error) {
      if (
        error instanceof UserAuthIdentityLinkError &&
        error.status === 409 &&
        error.code === 'OAUTH_IDENTITY_ALREADY_LINKED'
      ) {
        toast.error(t.settingsLinkedAccountConflict.replace('{provider}', providerName(provider)));
      } else {
        toast.error(t.settingsLinkedAccountFailed.replace('{provider}', providerName(provider)));
      }
    } finally {
      identityRequestInFlight.current = false;
      stopLinking(provider);
    }
  };

  const handleMicrosoftLink = async () => {
    if (linkedProviders.includes('microsoft') || activeLinkRef.current !== null) return;
    if (!microsoftClientId) {
      showProviderNotConfigured('microsoft');
      return;
    }

    if (!startLinking('microsoft')) return;
    try {
      const idToken = await getMicrosoftIdToken(microsoftClientId);
      await completeIdentityLink('microsoft', idToken);
    } catch (error) {
      stopLinking('microsoft');
      if (isMicrosoftOAuthCancelled(error)) {
        toast.info(
          t.settingsLinkedAccountCancelled.replace('{provider}', providerName('microsoft'))
        );
      } else {
        toast.error(
          t.settingsLinkedAccountProviderFailed.replace('{provider}', providerName('microsoft'))
        );
      }
    }
  };

  const handleGoogleLinkCancelled = () => {
    stopLinking('google');
    toast.info(t.settingsLinkedAccountCancelled.replace('{provider}', providerName('google')));
  };

  const handleGoogleLinkFailure = () => {
    stopLinking('google');
    toast.error(
      t.settingsLinkedAccountProviderFailed.replace('{provider}', providerName('google'))
    );
  };

  if (profileState.status === 'loading') {
    return (
      <div className="py-5" aria-busy="true">
        <p className="sr-only" role="status">
          {t.settingsProfileLoading}
        </p>
        <div aria-hidden="true" className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-40 max-w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div className="h-3 w-56 max-w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
          </div>
        </div>
        <div className="mt-5 space-y-4" aria-hidden="true">
          <div className="h-4 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-4 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  if (profileState.status === 'empty') {
    return (
      <div className="flex flex-col items-start gap-3 py-5">
        <p className="text-sm text-muted-foreground">{t.settingsProfileSignInRequired}</p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:brightness-110 active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {t.settingsProfileGoToLogin}
        </Link>
      </div>
    );
  }

  if (profileState.status === 'error') {
    return (
      <div className="flex flex-col items-start gap-3 py-5" role="alert">
        <p className="text-sm text-muted-foreground">{t.settingsProfileLoadFailed}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-muted active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {t.settingsProfileRetry}
        </button>
      </div>
    );
  }

  const { profile } = profileState;
  const displayNameLabel = profile.displayName || profile.username || profile.email;
  const profileAvatarUrl = profile.avatarUrl?.trim() || null;
  const initial = displayNameLabel
    .trim()
    .charAt(0)
    .toLocaleUpperCase(locale === 'vi' ? 'vi-VN' : 'en-US');

  return (
    <div aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-5">
        <div className="flex min-w-0 items-center gap-3">
          {profileAvatarUrl && failedAvatarUrl !== profileAvatarUrl ? (
            <img
              src={profileAvatarUrl}
              alt=""
              onError={() => setFailedAvatarUrl(profileAvatarUrl)}
              className="h-12 w-12 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary"
            >
              {initial}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="break-words text-base font-semibold text-foreground">
              {displayNameLabel}
            </h3>
          </div>
        </div>
        {!isEditing && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t.settingsProfileEdit}
          </button>
        )}
      </div>

      {isEditing ? (
        <form className="space-y-4 py-5" onSubmit={submitProfile}>
          <div className="space-y-1.5">
            <label
              htmlFor="settings-profile-display-name"
              className="text-sm font-medium text-foreground"
            >
              {t.settingsProfileDisplayName}
            </label>
            <input
              id="settings-profile-display-name"
              type="text"
              autoComplete="name"
              maxLength={100}
              required
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="min-h-11 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="settings-profile-avatar-url"
              className="text-sm font-medium text-foreground"
            >
              {t.settingsProfileAvatarUrl}
            </label>
            <input
              id="settings-profile-avatar-url"
              type="url"
              value={avatarUrl}
              onChange={(event) => setAvatarUrl(event.target.value)}
              className="min-h-11 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <p className="text-xs text-muted-foreground">{t.settingsProfileAvatarHint}</p>
          </div>
          {saveError && (
            <p className="text-sm text-destructive" role="alert">
              {t.settingsProfileSaveFailed}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setIsEditing(false);
                setSaveError(false);
              }}
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:brightness-110 active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isSaving ? t.settingsProfileSaving : t.save}
            </button>
          </div>
        </form>
      ) : (
        <dl className="divide-y divide-border">
          {profile.username && profile.username !== displayNameLabel && (
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <dt className="text-sm font-medium text-foreground">{t.settingsProfileUsername}</dt>
              <dd className="break-all text-sm text-muted-foreground">{profile.username}</dd>
            </div>
          )}
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <dt className="text-sm font-medium text-foreground">{t.settingsProfileEmail}</dt>
            <dd className="break-all text-sm text-muted-foreground">{profile.email}</dd>
          </div>
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <dt className="text-sm font-medium text-foreground">{t.settingsProfileLastLogin}</dt>
            <dd className="text-sm text-muted-foreground">
              {formatLastLogin(profile.lastLoginAt)}
            </dd>
          </div>
        </dl>
      )}

      <section className="space-y-3 border-t border-border py-5" aria-labelledby="linked-accounts">
        <h4 id="linked-accounts" className="text-sm font-semibold text-foreground">
          {t.settingsLinkedAccounts}
        </h4>
        <div className="flex flex-wrap gap-2">
          {linkedProviders.includes('google') ? (
            <button
              type="button"
              disabled
              aria-label={`Google: ${t.settingsProviderLinked}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-70"
            >
              <OAuthProviderLogo provider="google" />
              <span>{t.settingsProviderLinked}</span>
            </button>
          ) : googleClientId ? (
            <GoogleOAuthProvider clientId={googleClientId}>
              <GoogleOAuthButton
                clientId={googleClientId}
                disabled={linkingProvider !== null || linkedProviders.includes('google')}
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
                onStart={() => {
                  startLinking('google');
                }}
                onIdToken={(idToken) => void completeIdentityLink('google', idToken)}
                onCancelled={handleGoogleLinkCancelled}
                onFailure={handleGoogleLinkFailure}
              >
                {linkingProvider === 'google'
                  ? t.settingsLinkingProvider.replace('{provider}', providerName('google'))
                  : t.settingsConnectGoogle}
              </GoogleOAuthButton>
            </GoogleOAuthProvider>
          ) : (
            <button
              type="button"
              disabled={linkingProvider !== null}
              onClick={() => showProviderNotConfigured('google')}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
            >
              {t.settingsConnectGoogle}
            </button>
          )}
          {linkedProviders.includes('microsoft') ? (
            <button
              type="button"
              disabled
              aria-label={`Microsoft: ${t.settingsProviderLinked}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-70"
            >
              <OAuthProviderLogo provider="microsoft" />
              <span>{t.settingsProviderLinked}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={linkingProvider !== null}
              aria-busy={linkingProvider === 'microsoft'}
              onClick={() => void handleMicrosoftLink()}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55"
            >
              {linkingProvider === 'microsoft'
                ? t.settingsLinkingProvider.replace('{provider}', providerName('microsoft'))
                : t.settingsConnectMicrosoft}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
