import React, { useEffect, useRef, useState } from 'react';
import { useAuthConfigQuery } from '@/api/authApi';

/** The small part of Google Identity Services (accounts.google.com/gsi/client) this app uses. */
interface GoogleIdApi {
  initialize(config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    ux_mode?: 'popup' | 'redirect';
    use_fedcm_for_button?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with';
      shape?: 'rectangular' | 'pill';
      logo_alignment?: 'left' | 'center';
      width?: number;
    },
  ): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } };
  }
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';
let scriptPromise: Promise<GoogleIdApi> | null = null;

/** Loads Google's script once per page, only when a login screen is actually shown. */
function loadGoogleScript(): Promise<GoogleIdApi> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GSI_SRC;
    script.async = true;
    script.onload = () =>
      window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('GSI missing'));
    script.onerror = () => {
      scriptPromise = null; // allow a retry next time the modal opens
      reject(new Error('Could not load Google sign-in'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/*
 * initialize() should run once per page. The latest callback is kept in a module variable, so a
 * re-rendered modal still receives the credential.
 */
let initializedFor: string | null = null;
let onCredential: (credential: string) => void = () => {};

interface Props {
  onCredential: (credential: string) => void;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
}

/**
 * Google's own "Continue with Google" button (required by Google's branding rules; it also handles the
 * account picker). Renders nothing when the API has no Google client ID configured.
 */
export const GoogleSignInButton: React.FC<Props> = ({ onCredential: handler, text = 'continue_with' }) => {
  const { data: config } = useAuthConfigQuery();
  const clientId = config?.googleClientId;
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onCredential = handler;
  });

  useEffect(() => {
    if (!clientId || !ref.current) return;
    let cancelled = false;
    loadGoogleScript()
      .then(gsi => {
        if (cancelled || !ref.current) return;
        if (initializedFor !== clientId) {
          gsi.initialize({
            client_id: clientId,
            callback: r => onCredential(r.credential),
            ux_mode: 'popup',
            use_fedcm_for_button: true,
          });
          initializedFor = clientId;
        }
        // Google's button takes a pixel width (200–400). Match the form's width.
        const width = Math.max(200, Math.min(400, Math.floor(ref.current.offsetWidth || 320)));
        gsi.renderButton(ref.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'pill',
          logo_alignment: 'center',
          width,
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [clientId, text]);

  if (!clientId) return null;
  if (failed) {
    return (
      <p className="text-[11px] text-gray-500 text-center">
        Google sign-in couldn't load (blocked by the browser or an extension). Use email instead.
      </p>
    );
  }
  // Fixed height avoids a layout jump while Google's iframe loads.
  return <div ref={ref} className="w-full flex justify-center min-h-[44px]" data-testid="google-signin" />;
};
