'use client';

import React, { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import AppLayout from '@/components/AppLayout';
import ApiActivityOverlay from '@/components/ui/ApiActivityOverlay';
import { getApiActivity, getServerApiActivity, subscribeApiActivity } from '@/lib/apiActivity';

const WORKSPACE_ROUTES = new Set([
  '/query-input',
  '/query-history',
  '/sql-lifecycle',
  '/smart-sql-editor',
  '/sql-metrics-dashboard',
  '/relationship-graph-visualizer',
  '/cte-analysis',
  '/database-ai-assistant',
  '/guideline',
  '/settings-preferences',
]);

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { pending, failed } = useSyncExternalStore(
    subscribeApiActivity,
    getApiActivity,
    getServerApiActivity
  );

  return (
    <>
      <div className="contents" inert={pending > 0 || failed}>
        {WORKSPACE_ROUTES.has(pathname) ? <AppLayout>{children}</AppLayout> : children}
      </div>
      <ApiActivityOverlay />
    </>
  );
}
