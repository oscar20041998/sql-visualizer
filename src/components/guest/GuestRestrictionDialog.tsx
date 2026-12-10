'use client';

import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { Translations } from '@/lib/i18n';

interface GuestRestrictionDialogProps {
  t: Translations;
  featureName: string;
  onCreateAccount: () => void;
  onSignIn: () => void;
  onContinue: () => void;
  onClose: () => void;
}

export default function GuestRestrictionDialog({
  t,
  featureName,
  onCreateAccount,
  onSignIn,
  onContinue,
  onClose,
}: GuestRestrictionDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const createAccountRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    createAccountRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const buttons = Array.from(
        dialogRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      );
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-base font-bold text-foreground">
            {featureName}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.guestRestrictionClose}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div id={descriptionId} className="mt-4 space-y-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t.guestAccessLockedReason}
          </p>
          <p className="text-xs leading-relaxed text-foreground">
            {t.guestAccessLockedLocalAiNote}
          </p>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <button
            type="button"
            onClick={onContinue}
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t.guestRestrictionContinue}
          </button>
          <button
            type="button"
            onClick={onSignIn}
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t.guestRestrictionSignIn}
          </button>
          <button
            ref={createAccountRef}
            type="button"
            onClick={onCreateAccount}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {t.guestRestrictionCreateAccount}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
