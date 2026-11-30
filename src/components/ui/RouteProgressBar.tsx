'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Database } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { getT } from '@/lib/i18n';
import { getApiActivity, getServerApiActivity, subscribeApiActivity } from '@/lib/apiActivity';
import {
  hasLoadingOverlay,
  hasServerLoadingOverlay,
  subscribeLoadingOverlays,
} from '@/lib/loadingOverlayActivity';

/** Suppress flicker on fast transitions while showing a backdrop for slower navigation. */

/** Delay before the indicator appears, so an instant navigation never flashes it. */
const APPEAR_DELAY = 120;
/** Lower bound on how long the indicator stays up, so a fast navigation is still perceivable. */
const MIN_VISIBLE = 400;
/** Safety net: the indicator cannot stay up longer than this, whatever the route does. */
const MAX_VISIBLE = 10_000;

export default function RouteProgressBar({ active }: { active: boolean }) {
  const locale = useAppStore((s) => s.settings.locale);
  const t = getT(locale);
  const { pending, failed } = useSyncExternalStore(
    subscribeApiActivity,
    getApiActivity,
    getServerApiActivity
  );
  const hasOverlay = useSyncExternalStore(
    subscribeLoadingOverlays,
    hasLoadingOverlay,
    hasServerLoadingOverlay
  );

  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    // Navigation in flight.
    if (active) {
      // Already on screen: do not restart the appear timer, or the minimum-visible window would
      // keep re-measuring from now and the indicator could never retire while a route hangs.
      if (visible) return;

      const appearTimer = setTimeout(() => {
        shownAtRef.current = Date.now();
        setVisible(true);
      }, APPEAR_DELAY);
      return () => clearTimeout(appearTimer);
    }

    // Navigation finished. Honour the minimum-visible window before retiring, so the bar does not
    // blink for a single frame on a fast route change.
    if (!visible) return;

    const elapsed = shownAtRef.current ? Date.now() - shownAtRef.current : 0;
    const hideTimer = setTimeout(
      () => {
        shownAtRef.current = null;
        setVisible(false);
      },
      Math.max(0, MIN_VISIBLE - elapsed)
    );
    return () => clearTimeout(hideTimer);
  }, [active, visible]);

  // Safety net, independent of `active`: a route that never settles must not pin the bar forever.
  useEffect(() => {
    if (!visible) return;

    const safety = setTimeout(() => {
      shownAtRef.current = null;
      setVisible(false);
    }, MAX_VISIBLE);
    return () => clearTimeout(safety);
  }, [visible]);

  if (!visible || pending > 0 || failed || hasOverlay) return null;

  return (
    <div
      role="progressbar"
      aria-label={t.routeLoading}
      aria-busy="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[color:color-mix(in_srgb,var(--background)_85%,transparent)] backdrop-blur-sm"
    >
      <div className="relative flex h-16 w-16 items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-border" aria-hidden="true" />
        <div
          className="absolute inset-0 rounded-full border border-transparent border-t-primary motion-safe:animate-spin"
          aria-hidden="true"
        />
        <Database className="h-6 w-6 text-primary" aria-hidden="true" />
      </div>
    </div>
  );
}
