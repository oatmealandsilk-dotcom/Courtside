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

/**
 * The link on the clipboard (the browser's own way, or its older one where that is refused). Resolves true only once
 * it is there. (Not expo-clipboard: its older way says yes even when the browser said no.)
 */
export async function copyLink(url: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(url); return true; } catch { /* missing or refused: the older way */ }
  const box = document.createElement('textarea');
  box.value = url;
  box.readOnly = true;
  box.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(box);
  // Something that holds the focus (an open dialog) took it back: nothing would be copied.
  try { box.focus({ preventScroll: true }); if (document.activeElement !== box) return false; box.select(); box.setSelectionRange(0, url.length); return document.execCommand('copy'); } catch { return false; } finally { box.remove(); }
}

/** WhatsApp's web link with the words ready to send, in a new tab (a phone's browser hands it to the app). */
export async function shareToWhatsApp(text: string): Promise<void> {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}
