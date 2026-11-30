'use client';

import { Loader2 } from 'lucide-react';

export default function OAuthCallbackPage() {
  return (
    <main
      role="status"
      aria-live="polite"
      className="grid min-h-screen place-items-center bg-background text-sm text-foreground"
    >
      <span className="flex items-center gap-3">
        <Loader2 size={16} className="motion-safe:animate-spin text-primary" aria-hidden="true" />
        Completing sign in…
      </span>
    </main>
  );
}
