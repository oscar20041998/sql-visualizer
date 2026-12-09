'use client';

import { LifecycleWorkbench } from './components/LifecycleWorkbench';
import { useAppStore } from '@/lib/store';

export default function SqlLifecyclePage() {
  const sql = useAppStore((state) => state.rawSql);
  const dialect = useAppStore((state) => state.dialect);
  return <LifecycleWorkbench sql={sql} dialect={dialect} />;
}
