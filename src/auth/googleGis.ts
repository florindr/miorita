// src/auth/googleGis.ts — Google Identity Services (GIS) OAuth wrapper for Parent Sign-In

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          prompt: (
            listener?: (notification: {
              isNotDisplayed?: () => boolean;
              isSkippedMoment?: () => boolean;
              isDismissedMoment?: () => boolean;
              getNotDisplayedReason?: () => string;
              getSkippedReason?: () => string;
            }) => void
          ) => void;
          renderButton?: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function getGoogleClientId(): string {
  try {
    const env = (import.meta as any).env;
    if (env?.VITE_GOOGLE_CLIENT_ID) {
      return String(env.VITE_GOOGLE_CLIENT_ID).trim();
    }
    const gProcess = (globalThis as any).process;
    return String(gProcess?.env?.VITE_GOOGLE_CLIENT_ID || '').trim();
  } catch {
    return '';
  }
}

export function isGoogleGisAvailable(): boolean {
  return (
    Boolean(getGoogleClientId()) &&
    typeof window !== 'undefined' &&
    Boolean(window.google?.accounts?.id)
  );
}

/**
 * Triggers Google Identity Services credential prompt and resolves with the signed RS256 ID token.
 * Rejects cleanly if GIS is unconfigured, unavailable, or dismissed.
 */
export function requestGoogleIdToken(timeoutMs = 60000): Promise<string> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    return Promise.reject(new Error('VITE_GOOGLE_CLIENT_ID is not configured'));
  }
  const gsi = typeof window !== 'undefined' ? window.google?.accounts?.id : undefined;
  if (!gsi) {
    return Promise.reject(new Error('Google Identity Services script is not loaded yet'));
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Google sign-in timed out'));
      }
    }, timeoutMs);

    gsi.initialize({
      client_id: clientId,
      callback: (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (res?.credential) {
          resolve(res.credential);
        } else {
          reject(new Error('No Google credential returned'));
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    gsi.prompt((notification) => {
      if (settled) return;
      if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
        settled = true;
        clearTimeout(timer);
        const reason =
          notification.getNotDisplayedReason?.() ||
          notification.getSkippedReason?.() ||
          'prompt_unavailable';
        reject(new Error(`Google prompt unavailable (${reason})`));
      }
    });
  });
}
