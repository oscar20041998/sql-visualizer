'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { useAppStore } from '@/lib/store';
import { getT } from '@/lib/i18n';
import {
  loginWithOAuth,
  loginWithEmail,
  registerWithEmail,
  setGuestSession,
  OAuthLoginError,
  type AuthUIState,
} from '@/lib/demoAuth';
import { getMicrosoftIdToken, isMicrosoftOAuthCancelled } from '@/lib/oauthProviders';
import GuestAccessDialog from './GuestAccessDialog';
import GoogleOAuthButton from './GoogleOAuthButton';
import OAuthProviderLogo from './OAuthProviderLogo';
import LoadingOverlay from '@/components/ui/LoadingOverlay';
import { ArrowUpRight, Eye, EyeOff, KeyRound, Mail, ShieldAlert } from 'lucide-react';

/**
 * Sign-in form panel extracted from the former home-page sidebar.
 */
export default function SignInPanel() {
  const router = useRouter();
  const { settings, beginNavigation } = useAppStore();
  const t = getT(settings.locale as 'en' | 'vi');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [registerUsername, setRegisterUsername] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [authState, setAuthState] = useState<AuthUIState>('idle');
  const [authError, setAuthError] = useState('');
  // Guest access (specs/013-guest-access-mode): the link opens a disclosure, and only confirming it
  // starts a session — so dismissing must leave the visitor signed out with no partial state.
  const [guestDialogOpen, setGuestDialogOpen] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('mode') === 'register') {
      setMode('register');
    }
  }, []);

  const confirmGuestAccess = () => {
    setGuestDialogOpen(false);
    setGuestSession({ startedAt: Date.now(), locale: settings.locale });
    beginNavigation('/query-input');
    router.push('/query-input');
  };

  const finishOAuthLogin = async (provider: 'google' | 'microsoft', idToken: string) => {
    setAuthState('authenticating');
    setAuthError('');
    try {
      const result = await loginWithOAuth(provider, idToken);
      setAuthState('idle');
      toast.success(t.authLoginSuccess);
      if (!result.aiSessionLoaded) toast.error(t.authAiSessionSetupFailed);
      beginNavigation('/query-input');
      router.push('/query-input');
    } catch (error) {
      let message = t.authLoginFailed;
      if (error instanceof OAuthLoginError) {
        if (error.status === 401) message = t.authOAuthUnauthorized;
        else if (error.status === 409) message = t.authOAuthConflict;
        else if ([404, 501, 503].includes(error.status)) {
          message = t.authOAuthBackendUnavailable.replace(
            '{provider}',
            provider === 'google' ? 'Google' : 'Microsoft'
          );
        }
      }
      setAuthState('error');
      setAuthError(message);
      toast.error(message);
    }
  };

  const handleOAuthCancelled = () => {
    setAuthState('error');
    setAuthError(t.authSocialLoginCancelled);
    toast.info(t.authSocialLoginCancelled);
  };

  const handleOAuthProviderFailure = () => {
    setAuthState('error');
    setAuthError(t.authOAuthProviderFailed);
    toast.error(t.authOAuthProviderFailed);
  };

  const startMicrosoftLogin = async () => {
    const clientId = process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID?.trim();
    if (!clientId) {
      const message = t.authSocialLoginNotConfigured
        .replace('{provider}', 'Microsoft')
        .replace('{variable}', 'NEXT_PUBLIC_MICROSOFT_CLIENT_ID');
      setAuthState('error');
      setAuthError(message);
      toast.error(message);
      return;
    }

    setAuthState('authenticating');
    setAuthError('');
    try {
      const idToken = await getMicrosoftIdToken(clientId);
      await finishOAuthLogin('microsoft', idToken);
    } catch (error) {
      if (isMicrosoftOAuthCancelled(error)) {
        handleOAuthCancelled();
      } else {
        handleOAuthProviderFailure();
      }
    }
  };

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  const startGoogleLogin = () => {
    setAuthState('authenticating');
    setAuthError('');
  };
  const showOAuthClientIdError = (provider: 'google' | 'microsoft') => {
    const providerName = provider === 'google' ? 'Google' : 'Microsoft';
    const variableName =
      provider === 'google' ? 'NEXT_PUBLIC_GOOGLE_CLIENT_ID' : 'NEXT_PUBLIC_MICROSOFT_CLIENT_ID';
    const message = t.authSocialLoginNotConfigured
      .replace('{provider}', providerName)
      .replace('{variable}', variableName);
    setAuthState('error');
    setAuthError(message);
    toast.error(message);
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthState('authenticating');
    setAuthError('');

    try {
      const result = await loginWithEmail(email, password);
      if (!result.authenticated) {
        setAuthState('error');
        setAuthError(t.authLoginInvalidCredentials);
        toast.error(t.authLoginInvalidCredentials);
        return;
      }

      setAuthState('idle');
      toast.success(t.authLoginSuccess);
      if (!result.profileLoaded) toast.error(t.authProfileLoadFailed);
      if (!result.aiSessionLoaded) toast.error(t.authAiSessionSetupFailed);
      beginNavigation('/query-input');
      router.push('/query-input');
    } catch {
      setAuthState('error');
      setAuthError(t.authLoginFailed);
      toast.error(t.authLoginFailed);
    }
  };

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthState('authenticating');
    setAuthError('');

    try {
      const registered = await registerWithEmail(registerUsername, registerEmail, registerPassword);
      if (!registered) {
        setAuthState('error');
        setAuthError(t.authRegisterFailed);
        toast.error(t.authRegisterFailed);
        return;
      }

      setAuthState('idle');
      setEmail(registerEmail);
      setPassword('');
      setRegisterPassword('');
      setMode('login');
      toast.success(t.authRegisterSuccess);
    } catch {
      setAuthState('error');
      setAuthError(t.authRegisterFailed);
      toast.error(t.authRegisterFailed);
    }
  };

  const isBusy = authState === 'authenticating';

  const controlClass =
    'h-10 w-full rounded-md border border-muted-foreground bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:border-ring';

  const tabClass = (active: boolean) =>
    `h-10 flex-1 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
      active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
    }`;

  const socialButtonClass =
    'h-10 flex-1 inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background text-sm font-medium text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60';

  return (
    <section aria-labelledby="sign-in-heading" className="w-full max-w-md">
      <LoadingOverlay
        visible={isBusy}
        title={mode === 'register' ? t.authRegistering : t.authSigningIn}
      />
      {/* Mode tabs (behaviour preserved: login / register switch only) */}
      <div
        role="tablist"
        aria-label={t.authModeTabsLabel}
        className="mb-6 flex gap-1 rounded-lg border border-border bg-muted/40 p-1"
      >
        <button
          type="button"
          role="tab"
          id="tab-login"
          aria-selected={mode === 'login'}
          aria-controls="panel-login"
          className={tabClass(mode === 'login')}
          onClick={() => setMode('login')}
        >
          {t.authTabLogin}
        </button>
        <button
          type="button"
          role="tab"
          id="tab-register"
          aria-selected={mode === 'register'}
          aria-controls="panel-register"
          className={tabClass(mode === 'register')}
          onClick={() => setMode('register')}
        >
          {t.authTabRegister}
        </button>
      </div>

      <h1 id="sign-in-heading" className="text-2xl font-semibold tracking-tight text-foreground">
        {t.authWorkspaceAccessTitle}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">{t.authWorkspaceAccessSubtitle}</p>

      {mode === 'login' ? (
        <div id="panel-login" role="tabpanel" aria-labelledby="tab-login">
          <form onSubmit={handleLogin} noValidate>
            <div className="mt-8 space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-sm font-medium text-foreground">
                  {t.authEmailLabel}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">
                    <Mail size={15} aria-hidden="true" />
                  </span>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder={t.authEmailPlaceholder}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={`${controlClass} pl-9`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-foreground"
                >
                  {t.authPasswordLabel}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">
                    <KeyRound size={15} aria-hidden="true" />
                  </span>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder={t.authPasswordPlaceholder}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={`${controlClass} pl-9 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? t.authHidePassword : t.authShowPassword}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? (
                      <EyeOff size={15} aria-hidden="true" />
                    ) : (
                      <Eye size={15} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {authState === 'error' && authError ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <ShieldAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{authError}</span>
                </p>
              ) : null}

              <button
                type="submit"
                disabled={isBusy}
                className="h-11 w-full rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t.authLoginButton}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div id="panel-register" role="tabpanel" aria-labelledby="tab-register">
          <form onSubmit={handleRegister} noValidate>
            <div className="mt-8 space-y-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="register-username"
                  className="block text-sm font-medium text-foreground"
                >
                  {t.authUsernameLabel}
                </label>
                <input
                  id="register-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder={t.authUsernamePlaceholder}
                  value={registerUsername}
                  onChange={(event) => setRegisterUsername(event.target.value)}
                  className={controlClass}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="register-email"
                  className="block text-sm font-medium text-foreground"
                >
                  {t.authEmailLabel}
                </label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={t.authEmailPlaceholder}
                  value={registerEmail}
                  onChange={(event) => setRegisterEmail(event.target.value)}
                  className={controlClass}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="register-password"
                  className="block text-sm font-medium text-foreground"
                >
                  {t.authCreatePasswordLabel}
                </label>
                <input
                  id="register-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={t.authCreatePasswordPlaceholder}
                  value={registerPassword}
                  onChange={(event) => setRegisterPassword(event.target.value)}
                  className={controlClass}
                />
              </div>
              {authState === 'error' && authError ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <ShieldAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{authError}</span>
                </p>
              ) : null}
              <button
                type="submit"
                disabled={isBusy}
                className="h-11 w-full rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {t.authRegisterButton}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OAuth UI stays available, but an application JWT requires backend verification support. */}
      <div className="my-6 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">{t.authOrContinueWith}</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <div className="flex gap-3">
        {googleClientId ? (
          <GoogleOAuthProvider clientId={googleClientId}>
            <GoogleOAuthButton
              clientId={googleClientId}
              className={socialButtonClass}
              children={
                <>
                  <OAuthProviderLogo provider="google" />
                  Google
                </>
              }
              disabled={isBusy}
              onStart={startGoogleLogin}
              onIdToken={(idToken) => void finishOAuthLogin('google', idToken)}
              onCancelled={handleOAuthCancelled}
              onFailure={handleOAuthProviderFailure}
            />
          </GoogleOAuthProvider>
        ) : (
          <button
            type="button"
            className={socialButtonClass}
            disabled={isBusy}
            onClick={() => showOAuthClientIdError('google')}
          >
            <OAuthProviderLogo provider="google" />
            {t.authGoogleButton}
          </button>
        )}
        <button
          type="button"
          className={socialButtonClass}
          disabled={isBusy}
          onClick={() => void startMicrosoftLogin()}
        >
          <OAuthProviderLogo provider="microsoft" />
          {t.authMicrosoftButton}
        </button>
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
        <ArrowUpRight size={13} aria-hidden="true" />
        {t.authSignInPrompt}
      </p>

      {/* Guest access (specs/013-guest-access-mode). A button, not a link: it opens the disclosure
          dialog in place rather than navigating, and dismissing leaves the visitor signed out. */}
      <button
        type="button"
        onClick={() => setGuestDialogOpen(true)}
        className="mt-4 w-full whitespace-nowrap rounded-md border border-dashed border-border px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {t.guestAccessLink}
      </button>

      {guestDialogOpen && (
        <GuestAccessDialog
          t={t}
          onConfirm={confirmGuestAccess}
          onDismiss={() => setGuestDialogOpen(false)}
        />
      )}
    </section>
  );
}
