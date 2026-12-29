import * as Clipboard from 'expo-clipboard';

/**
 * The browser's share sheet where there is one, else the link copied.
 * Resolves with a note to show ('' for none), or null when the share sheet
 * was closed without sharing (the same as the phone's, shareOutside.ts).
 */
export async function shareOutside(title: string, url: string): Promise<string | null> {
  if (navigator.share) {
    try { await navigator.share({ title, text: title, url }); return ''; }
    catch (error) { if ((error as Error).name === 'AbortError') return null; }
  }
  // (An app's own browser, Instagram's say, may refuse to copy: the link is shown instead.)
  if (await copyLink(url)) return 'Link copied. Paste it into any app to share.';
  return `Share this link: ${url}`;
}

/** The link on the clipboard (the browser's own, or its older way where that one is refused). Resolves true once it is there. */
export async function copyLink(url: string): Promise<boolean> {
  try { return await Clipboard.setStringAsync(url); } catch { return false; }
}

/** WhatsApp's web link with the words ready to send, in a new tab (a phone's browser hands it to the app). */
export async function shareToWhatsApp(text: string): Promise<void> {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}
