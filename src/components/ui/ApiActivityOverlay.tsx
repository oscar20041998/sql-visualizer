'use client';

import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Database } from 'lucide-react';
import { getT } from '@/lib/i18n';
import { useAppStore } from '@/lib/store';
import {
  dismissApiError,
  getApiActivity,
  getServerApiActivity,
  subscribeApiActivity,
} from '@/lib/apiActivity';

export default function ApiActivityOverlay() {
  const { pending, failed } = useSyncExternalStore(
    subscribeApiActivity,
    getApiActivity,
    getServerApiActivity
  );
  const t = getT(useAppStore((state) => state.settings.locale));
  const dismissRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const visible = pending > 0 || failed;

  useEffect(() => {
    if (!visible) return;
    const previous = document.activeElement;
    overlayRef.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [visible]);

  useEffect(() => {
    if (failed && pending === 0) dismissRef.current?.focus();
  }, [failed, pending]);

  if (!visible || typeof document === 'undefined') return null;
  const showingError = failed && pending === 0;
  return createPortal(
    <div
      ref={overlayRef}
      tabIndex={-1}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-[color:color-mix(in_srgb,var(--background)_85%,transparent)] px-4 backdrop-blur-sm"
      role={showingError ? 'alertdialog' : 'status'}
      aria-modal={showingError ? true : undefined}
      aria-live="polite"
      aria-label={showingError ? t.apiActivityFailed : t.apiActivityLoading}
    >
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        {!showingError && (
          <div className="relative flex h-16 w-16 items-center justify-center">
            <div
              className="absolute inset-0 rounded-full border border-border"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 rounded-full border border-transparent border-t-primary motion-safe:animate-spin"
              aria-hidden="true"
            />
            <Database className="h-6 w-6 text-primary" aria-hidden="true" />
          </div>
        )}
        <p className="text-sm font-semibold text-foreground">
          {showingError ? t.apiActivityFailed : t.apiActivityLoading}
        </p>
        {showingError && (
          <>
            <p className="text-sm text-muted-foreground">{t.apiActivityRetryManually}</p>
            <button
              ref={dismissRef}
              type="button"
              onClick={dismissApiError}
              className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.apiActivityDismiss}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
