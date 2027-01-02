import { Platform } from 'react-native';

/*
 * What the server put on the address when an emailed link, or Google's login, didn't go through ("#error_description=…").
 * Kept for this tab as the page loads (AppShell), as the pages the link passes through clear the address, and said once:
 * by the sign-in page, by Account center, or as a toast anywhere else it lands, logged in or not.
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

/** Off the address too, once said on a page that keeps it there (the start page and the Feed share one): a reload would read it again. */
export function clearAuthErrorAddress(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const at = new URL(window.location.href);
    if (!at.hash.includes('error') && !at.searchParams.has('error_description')) return;
    ['error', 'error_code', 'error_description'].forEach((key) => at.searchParams.delete(key));
    window.history.replaceState(window.history.state, '', `${at.pathname}${at.search}`);
  } catch { /* It stays, and is said once more after a reload. */ }
}

/** An emailed link's error, which has words of its own. */
const fromEmail = (said: string) => /email link|otp/i.test(said);
const linkedAlready = (said: string) => /already (been )?(linked|registered|exists)/i.test(said);

/**
 * Whether someone logged in needs to hear it. A Google login that failed with nothing more to say is not news to them: they
 * are in. (Back to Google's page during setup comes back with one, which then waited for the end of setup and showed over
 * the map as "That didn't go through. Try again.", with nothing to try again: Dec 30.)
 */
export const authErrorMatters = (said: string): boolean => fromEmail(said) || linkedAlready(said);

/** What it means, wherever it is read. */
export const authErrorWords = (said: string): string => (linkedAlready(said) ? 'That Google account is already used by another CourtSide account.'
  : fromEmail(said) ? 'That email link has expired or was used already.'
    : 'That didn’t go through. Try again.');

/** What a visitor can do about it, beside a button to the login page: an account's own link asks for a new one from there. */
export const authErrorNext = (said: string): string => (fromEmail(said) ? 'You can log in as usual. For a new password link, tap “Forgot password?” there.'
  : 'You can log in with your email too.');
