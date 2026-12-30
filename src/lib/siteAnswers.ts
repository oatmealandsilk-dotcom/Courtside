/**
 * The website. Whether the site can be reached right now, asked before its address is opened again: with no connection that
 * would swap the page, and all that is on it, for the browser's own "No internet".
 */
export async function siteAnswers(): Promise<boolean> {
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), 10_000);
  try {
    return (await fetch(`${(process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '')}/`, { cache: 'no-store', signal: stop.signal })).ok;
  } catch { return false; } finally { clearTimeout(limit); }
}
