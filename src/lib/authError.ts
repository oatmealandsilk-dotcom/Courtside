import { Platform } from 'react-native';

/*
 * What the server put on the address when an emailed link, or Google's login, didn't go through ("#error_description=…").
 * Kept for this tab as the page loads (AppShell), as the pages the link passes through clear the address, and said once:
 * by the sign-in page, by Account center, or as a toast when it was opened while logged in and lands anywhere else.
 */
const KEY = 'courtside-auth-error';

/** Reads the address the page loaded on, once. */
export function keepAuthError(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const message = hash.get('error_description') || new URLSearchParams(window.location.search).get('error_description');
    if (message) sessionStorage.setItem(KEY, message);
  } catch { /* Nothing to carry forward. */ }
}

/** The words kept, still to be said; none on a phone, or when all went well. */
export function authErrorKept(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try { return sessionStorage.getItem(KEY); } catch { return null; }
}

/** Said: left behind, another page said it another day. */
export function forgetAuthError(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ }
}

/** What it means to someone who is logged in anyway. */
export const authErrorWords = (said: string): string => (/already (linked|registered|exists)/i.test(said) ? 'That Google account is already used by another CourtSide account.'
  : /email link|otp/i.test(said) ? 'That email link has expired or was used already.'
    : 'That didn’t go through. Try again.');
