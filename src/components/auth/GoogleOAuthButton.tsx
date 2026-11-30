'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useGoogleOAuth } from '@react-oauth/google';

interface GooglePromptNotification {
  isNotDisplayed(): boolean;
  isSkippedMoment(): boolean;
  isDismissedMoment(): boolean;
}

interface GoogleIdentitySdk {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback(response: { credential?: string }): void;
      }): void;
      prompt(callback: (notification: GooglePromptNotification) => void): void;
    };
  };
}

function getGoogleIdentitySdk(): GoogleIdentitySdk | null {
  return (window as Window & { google?: GoogleIdentitySdk }).google ?? null;
}

interface GoogleOAuthButtonProps {
  clientId: string;
  disabled: boolean;
  className: string;
  children: ReactNode;
  onStart(): void;
  onIdToken(idToken: string): void;
  onCancelled(): void;
  onFailure(): void;
}

export default function GoogleOAuthButton({
  clientId,
  disabled,
  className,
  children,
  onStart,
  onIdToken,
  onCancelled,
  onFailure,
}: GoogleOAuthButtonProps) {
  const { scriptLoadedSuccessfully } = useGoogleOAuth();
  const [isInitialized, setIsInitialized] = useState(false);
  const callbacks = useRef({ onIdToken, onFailure, onCancelled });
  callbacks.current = { onIdToken, onFailure, onCancelled };

  useEffect(() => {
    if (!scriptLoadedSuccessfully) return;
    const sdk = getGoogleIdentitySdk();
    if (!sdk) return;
    try {
      sdk.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) callbacks.current.onIdToken(response.credential);
          else callbacks.current.onFailure();
        },
      });
      setIsInitialized(true);
    } catch {
      setIsInitialized(false);
    }
  }, [clientId, scriptLoadedSuccessfully]);

  const start = () => {
    if (disabled) return;
    onStart();
    const sdk = getGoogleIdentitySdk();
    if (!scriptLoadedSuccessfully || !isInitialized || !sdk) {
      onFailure();
      return;
    }

    try {
      sdk.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed()) {
          callbacks.current.onFailure();
        } else if (notification.isSkippedMoment() || notification.isDismissedMoment()) {
          callbacks.current.onCancelled();
        }
      });
    } catch {
      onFailure();
    }
  };

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      aria-busy={disabled}
      onClick={start}
    >
      {children}
    </button>
  );
}
