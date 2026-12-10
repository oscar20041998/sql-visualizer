'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Code2,
  Home,
  GitFork,
  BarChart3,
  Layers,
  Settings,
  Moon,
  Sun,
  Globe,
  Zap,
  BookOpen,
  Loader,
  ChevronLeft,
  Clock3,
  LogOut,
  UserRound,
  LockKeyhole,
  Database,
  History,
  Workflow,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { getT } from '@/lib/i18n';
import { trackedFetch } from '@/lib/apiActivity';
import {
  clearDemoAuthenticated,
  AI_SESSION_REFRESH_FAILED_EVENT,
  APPLICATION_AUTH_STORAGE_KEY,
  APPLICATION_SESSION_UPDATED_EVENT,
  getApplicationAuthSession,
  getApplicationSessionExpiry,
  getSocialSession,
  isApplicationSignOutInProgress,
  isDemoAuthenticated,
  isGuestSession,
  refreshApplicationSession,
  signOutApplication,
  type ApplicationAuthSession,
  type UserSession,
} from '@/lib/demoAuth';
import Icon from '@/components/ui/AppIcon';
import {
  getUserProfile,
  USER_PROFILE_UPDATED_EVENT,
  type UserProfileLoadState,
} from '@/lib/userAccountApi';

function SidebarLogo({ label }: { label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
    >
      <Database size={24} aria-hidden="true" />
    </span>
  );
}

const navItems = [
  { key: 'navQueryInput', href: '/query-input', icon: Code2, badge: null },
  { key: 'queryHistoryTitle', href: '/query-history', icon: History, badge: null },
  { key: 'navSqlLifecycle', href: '/sql-lifecycle', icon: Workflow, badge: null },
  // { key: 'navSmartEditor', href: '/smart-sql-editor', icon: Sparkles, badge: null },
  { key: 'navMetricsDashboard', href: '/sql-metrics-dashboard', icon: BarChart3, badge: null },
  { key: 'navGraphVisualizer', href: '/relationship-graph-visualizer', icon: GitFork, badge: null },
  { key: 'navDatabaseAssistant', href: '/database-ai-assistant', icon: Database, badge: null },
  { key: 'navGuideline', href: '/guideline', icon: BookOpen, badge: null },
  { key: 'navSettings', href: '/settings-preferences', icon: Settings, badge: null },
] as const;

/**
 * Pages that stand on their own; everything else needs an analysis result first. The Smart SQL
 * Editor belongs here — formatting and the AI explainer work straight from typed SQL.
 */
const NAV_WITHOUT_ANALYSIS = new Set<string>([
  'navHome',
  'navQueryInput',
  'queryHistoryTitle',
  'navSqlLifecycle',
  'navSmartEditor',
  'navDatabaseAssistant',
  'navGuideline',
  'navSettings',
]);

export default function Sidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { settings, updateSettings, analysisResult, navigationTarget, beginNavigation } =
    useAppStore();
  const [applicationSession, setApplicationSession] = useState<ApplicationAuthSession | null>(null);
  const [applicationProfileState, setApplicationProfileState] = useState<UserProfileLoadState>({
    status: 'empty',
  });
  const [failedApplicationAvatarUrl, setFailedApplicationAvatarUrl] = useState<string | null>(null);
  const [socialSession, setSocialSession] = useState<UserSession | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [microsoftAvatarUrl, setMicrosoftAvatarUrl] = useState<string | null>(null);
  const [sessionNow, setSessionNow] = useState(() => Date.now());
  const [isSigningOut, setIsSigningOut] = useState(false);
  const refreshing = useRef(false);
  const signingOut = useRef(false);
  const t = getT(settings.locale);
  const applicationExpiry = applicationSession
    ? getApplicationSessionExpiry(applicationSession)
    : null;
  const expiry = applicationSession ? applicationExpiry : (socialSession?.expiry ?? null);
  const remainingSeconds =
    expiry !== null ? Math.max(0, Math.ceil((expiry - sessionNow) / 1000)) : 0;
  const sessionRemaining =
    remainingSeconds >= 60
      ? `${Math.floor(remainingSeconds / 60)}m ${remainingSeconds % 60}s`
      : `${remainingSeconds}s`;

  useEffect(() => {
    setApplicationSession(getApplicationAuthSession());
    setSocialSession(getSocialSession());
    setIsGuest(isGuestSession());
  }, []);

  useEffect(() => {
    const updateSession = () => setApplicationSession(getApplicationAuthSession());
    const onStorage = (event: StorageEvent) => {
      if (event.key !== APPLICATION_AUTH_STORAGE_KEY && event.key !== null) return;
      updateSession();
      if (
        applicationSession &&
        !getApplicationAuthSession() &&
        !isDemoAuthenticated() &&
        !isGuestSession()
      ) {
        beginNavigation('/login');
        router.replace('/login');
      }
    };
    const onAiFailure = () => toast.error(t.authSessionAiRefreshError);
    window.addEventListener(APPLICATION_SESSION_UPDATED_EVENT, updateSession);
    window.addEventListener('storage', onStorage);
    window.addEventListener(AI_SESSION_REFRESH_FAILED_EVENT, onAiFailure);
    return () => {
      window.removeEventListener(APPLICATION_SESSION_UPDATED_EVENT, updateSession);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(AI_SESSION_REFRESH_FAILED_EVENT, onAiFailure);
    };
  }, [applicationSession, beginNavigation, router, t.authSessionAiRefreshError]);

  useEffect(() => {
    if (!applicationSession || applicationExpiry === null) return;
    const updateClock = () => {
      const now = Date.now();
      setSessionNow((previous) =>
        Math.floor(previous / 1000) === Math.floor(now / 1000) ? previous : now
      );
      if (now < applicationExpiry || refreshing.current) return;
      refreshing.current = true;
      void refreshApplicationSession()
        .catch((error: unknown) => {
          if (isApplicationSignOutInProgress()) return;
          const current = getApplicationAuthSession();
          if (!current || current.refreshToken !== applicationSession.refreshToken) return;
          console.error('[Session] Unable to refresh application session', error);
          useAppStore.getState().setObjectSql('');
          void clearDemoAuthenticated({ reportCookieFailure: false }).then((cleared) => {
            if (!cleared) console.warn('[Session] Unable to clear session cookie');
          });
          setApplicationSession(null);
          toast.info(t.authSessionExpiredMessage);
          beginNavigation('/login');
          router.replace('/login');
        })
        .finally(() => {
          refreshing.current = false;
        });
    };
    updateClock();
    const interval = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(interval);
  }, [applicationSession, applicationExpiry, t.authSessionExpiredMessage, beginNavigation, router]);

  useEffect(() => {
    if (!applicationSession || (applicationExpiry !== null && applicationExpiry <= Date.now())) {
      setApplicationProfileState({ status: 'empty' });
      return;
    }

    let active = true;
    let profileController: AbortController | null = null;
    const loadProfile = () => {
      profileController?.abort();
      const controller = new AbortController();
      profileController = controller;
      setApplicationProfileState({ status: 'loading' });
      void getUserProfile(applicationSession.token, controller.signal)
        .then((profile) => {
          if (active && !controller.signal.aborted) {
            setApplicationProfileState({ status: 'loaded', profile });
          }
        })
        .catch(() => {
          if (active && !controller.signal.aborted) setApplicationProfileState({ status: 'error' });
        });
    };

    loadProfile();
    window.addEventListener(USER_PROFILE_UPDATED_EVENT, loadProfile);
    return () => {
      active = false;
      profileController?.abort();
      window.removeEventListener(USER_PROFILE_UPDATED_EVENT, loadProfile);
    };
  }, [applicationSession, applicationExpiry]);

  const applicationProfile =
    applicationProfileState.status === 'loaded' ? applicationProfileState.profile : null;
  const applicationDisplayName =
    applicationProfile?.displayName || applicationProfile?.username || applicationProfile?.email;
  const applicationAvatarUrl = applicationProfile?.avatarUrl?.trim() || null;
  const applicationInitial = applicationDisplayName
    ?.trim()
    .charAt(0)
    .toLocaleUpperCase(settings.locale === 'vi' ? 'vi-VN' : 'en-US');

  useEffect(() => {
    setMicrosoftAvatarUrl(null);
    if (!socialSession || socialSession.provider !== 'microsoft' || socialSession.avatarUrl) return;

    let active = true;
    let objectUrl: string | null = null;
    trackedFetch('https://graph.microsoft.com/v1.0/me/photo/$value', {
      headers: { Authorization: `Bearer ${socialSession.accessToken}` },
    })
      .then(async (response) => {
        if (!response.ok) return;
        const photo = await response.blob();
        if (!photo.type.startsWith('image/')) return;
        objectUrl = URL.createObjectURL(photo);
        if (active) setMicrosoftAvatarUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        // A missing Graph photo is expected for some accounts; keep the initials fallback.
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [socialSession]);

  useEffect(() => {
    if (!socialSession) return;

    const updateSessionClock = () => {
      const now = Date.now();
      setSessionNow(now);
      if (now < socialSession.expiry) return;

      useAppStore.getState().setObjectSql('');
      clearDemoAuthenticated();
      setApplicationSession(null);
      setSocialSession(null);
      toast.info(t.authSessionExpiredMessage);
      beginNavigation('/login');
      router.replace('/login');
    };

    updateSessionClock();
    const interval = window.setInterval(updateSessionClock, 1000);
    return () => window.clearInterval(interval);
  }, [socialSession, t.authSessionExpiredMessage, beginNavigation, router]);

  const toggleTheme = () => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  const toggleLocale = () => updateSettings({ locale: settings.locale === 'en' ? 'vi' : 'en' });

  const handleSignOut = async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    setIsSigningOut(true);
    useAppStore.getState().setObjectSql('');
    const result = await signOutApplication();
    setApplicationSession(null);
    setSocialSession(null);
    if (!result.revocationConfirmed) toast.warning(t.authSignOutUnconfirmed);
    if (!result.cookieCleared) toast.warning(t.authSignOutCookieUnconfirmed);
    if (result.revocationConfirmed && result.cookieCleared) toast.success(t.authSignOutSuccess);
    beginNavigation('/login');
    router.push('/login');
  };

  return (
    <aside
      className="relative m-3 flex min-h-0 flex-shrink-0 flex-col rounded-2xl border border-border bg-card shadow-[0_12px_30px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.08)] motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-in-out"
      style={{ width: isCollapsed ? 64 : 240 }}
    >
      {/* Logo & Toggle */}
      <div className="relative flex min-h-[72px] items-center border-b border-border px-3 py-4">
        {!isCollapsed && (
          <div className="flex items-center gap-3 flex-1">
            <div className="flex-shrink-0">
              <SidebarLogo label={t.appName} />
            </div>
            <div className="flex flex-col overflow-hidden">
              <span className="font-semibold text-sm text-foreground leading-tight truncate">
                {t.appName}
              </span>
              <span className="text-[10px] text-muted-foreground truncate leading-tight">
                {t.appTagline}
              </span>
            </div>
          </div>
        )}
        {isCollapsed && (
          <div className="flex justify-center w-full">
            <SidebarLogo label={t.appName} />
          </div>
        )}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          title={isCollapsed ? 'Expand' : 'Collapse'}
          aria-expanded={!isCollapsed}
          className="absolute -right-3 top-6 z-10 rounded-full border border-border bg-card p-1 text-muted-foreground shadow-md transition-colors hover:bg-muted hover:text-foreground active:bg-muted/70 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <ChevronLeft
            size={18}
            className={`motion-safe:transition-transform motion-safe:duration-300 ${isCollapsed ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Nav Items */}
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const label = t[item.key as keyof typeof t] as string;
          const isActive = pathname === item.href;
          // Lock navigation for analysis pages when no data
          const isLocked = !NAV_WITHOUT_ANALYSIS.has(item.key) && !analysisResult;

          return (
            <Link
              key={`nav-${item.href}`}
              href={isLocked ? '#' : item.href}
              aria-current={isActive ? 'page' : undefined}
              onClick={(e) => {
                if (isLocked) {
                  e.preventDefault();
                  return;
                }
                if (isActive) {
                  e.preventDefault();
                  return;
                }
                e.preventDefault();
                beginNavigation(item.href);
                router.push(item.href);
              }}
              title={isCollapsed ? label : isLocked ? 'Analyze query first' : undefined}
              className={`
                group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 active:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background
                ${isCollapsed ? 'justify-center' : ''}
                ${
                  isLocked
                    ? 'cursor-not-allowed opacity-40 text-muted-foreground'
                    : isActive
                      ? 'bg-primary/10 text-primary before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }
              `}
            >
              <Icon size={18} className={`flex-shrink-0 ${isActive ? 'text-primary' : ''}`} />
              {!isCollapsed && <span className="truncate">{label}</span>}
              {/* Loading indicator during navigation */}
              {!isCollapsed && navigationTarget === item.href && (
                <span className="ml-auto flex-shrink-0">
                  <Loader size={14} className="text-primary motion-safe:animate-spin" />
                </span>
              )}
              {/* Analysis indicator */}
              {!isCollapsed &&
                item.key !== 'navQueryInput' &&
                item.key !== 'navSettings' &&
                item.key !== 'navGuideline' &&
                item.key !== 'navDatabaseAssistant' &&
                analysisResult &&
                !navigationTarget && (
                  <span className="ml-auto flex-shrink-0">
                    <Zap size={10} className="text-primary opacity-60" />
                  </span>
                )}
              {/* Lock indicator for disabled items */}
              {isCollapsed && isLocked && (
                <LockKeyhole
                  aria-hidden="true"
                  size={12}
                  className="absolute text-muted-foreground/70"
                />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Controls */}
      <div className="flex-shrink-0 space-y-1 border-t border-border p-2">
        {/* Guest access (specs/013-guest-access-mode, FR-010): a guest is not a social session,
            so the avatar block above stays empty — this badge is what tells them why some
            features are unavailable. */}
        {isGuest && (
          <div
            title={t.guestAccessBadgeTitle}
            className={`mb-2 flex items-center gap-2 rounded-md border border-dashed border-border px-2 py-2 ${
              isCollapsed ? 'justify-center' : ''
            }`}
          >
            <UserRound
              size={16}
              aria-hidden="true"
              className="flex-shrink-0 text-muted-foreground"
            />
            {!isCollapsed && (
              <span className="truncate text-xs font-medium text-muted-foreground">
                {t.guestAccessBadge}
              </span>
            )}
          </div>
        )}
        {applicationSession && (
          <div
            title={applicationDisplayName || t.settingsAccount}
            className={`mb-2 flex items-center gap-2 px-2 py-2 ${isCollapsed ? 'justify-center' : ''}`}
          >
            {applicationAvatarUrl && failedApplicationAvatarUrl !== applicationAvatarUrl ? (
              <img
                src={applicationAvatarUrl}
                alt=""
                onError={() => setFailedApplicationAvatarUrl(applicationAvatarUrl)}
                className="h-8 w-8 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary"
              >
                {applicationInitial || <UserRound size={15} />}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0 leading-tight">
                <span className="block truncate text-xs font-semibold text-foreground">
                  {applicationDisplayName ||
                    (applicationProfileState.status === 'error'
                      ? t.settingsProfileLoadFailed
                      : t.settingsProfileLoading)}
                </span>
                {applicationProfile && (
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {applicationProfile.email}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
        {socialSession && (
          <div
            className={`mb-2 flex items-center gap-2 px-2 py-2 ${isCollapsed ? 'justify-center' : ''}`}
          >
            {socialSession.avatarUrl || microsoftAvatarUrl ? (
              <img
                src={socialSession.avatarUrl || microsoftAvatarUrl || undefined}
                alt=""
                className="h-8 w-8 rounded-full object-cover"
              />
            ) : (
              <div className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {socialSession.displayName.charAt(0).toUpperCase()}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1 text-xs font-semibold text-foreground">
                  <span className="truncate">{socialSession.displayName}</span>
                  <span className="flex-shrink-0 text-[9px] text-primary">
                    {socialSession.provider === 'google' ? 'G' : 'MS'}
                  </span>
                </div>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {socialSession.email}
                </span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {t.authSessionExpiresIn.replace('{time}', sessionRemaining)}
                </span>
              </div>
            )}
          </div>
        )}
        {applicationSession && (
          <div
            title={
              applicationExpiry === null
                ? t.authSessionExpiryUnknown
                : t.authSessionExpiresIn.replace('{time}', sessionRemaining)
            }
            className={`mb-2 flex items-center gap-2 rounded-md px-2 py-2 ${isCollapsed ? 'justify-center' : ''}`}
          >
            <Clock3 size={16} aria-hidden="true" className="flex-shrink-0 text-muted-foreground" />
            {!isCollapsed && (
              <span className="text-xs text-muted-foreground">
                {applicationExpiry === null
                  ? t.authSessionExpiryUnknown
                  : t.authSessionExpiresIn.replace('{time}', sessionRemaining)}
              </span>
            )}
          </div>
        )}
        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          title={settings.theme === 'dark' ? t.lightMode : t.darkMode}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 active:bg-muted/70 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${isCollapsed ? 'justify-center' : ''}`}
        >
          {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          {!isCollapsed && (
            <span className="truncate">{settings.theme === 'dark' ? t.lightMode : t.darkMode}</span>
          )}
        </button>

        {/* Language Toggle */}
        <button
          onClick={toggleLocale}
          title={settings.locale === 'en' ? 'Tiếng Việt' : 'English'}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 active:bg-muted/70 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${isCollapsed ? 'justify-center' : ''}`}
        >
          <Globe size={18} />
          {!isCollapsed && (
            <span className="truncate font-mono text-xs">
              {settings.locale === 'en' ? 'EN / VI' : 'VI / EN'}
            </span>
          )}
        </button>

        {/* Sign Out */}
        <button
          onClick={() => void handleSignOut()}
          disabled={isSigningOut}
          title={t.signOut}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-danger/10 hover:text-danger transition-colors duration-150 active:bg-danger/15 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${isCollapsed ? 'justify-center' : ''}`}
        >
          <LogOut size={18} />
          {!isCollapsed && <span className="truncate">{t.signOut}</span>}
        </button>
      </div>
    </aside>
  );
}
