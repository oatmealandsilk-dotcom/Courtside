import { looksEmpty } from '@/lib/looksEmpty';

const EMAIL = /[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]{2,}/gu;

/** Whether what is typed as a name has an email address in it. */
export const hasEmail = (name: string): boolean => name.search(EMAIL) >= 0;

/** Said by a Name box with an email address in it. */
export const NAME_NOT_EMAIL = 'Use your name here, not your email.';

/** What a Name box can't be saved with: nothing that shows, or an email address. */
export const badName = (name: string): boolean => looksEmpty(name) || hasEmail(name);

/** A name made from the username, as the server makes one for a new account: "jo_reed" → "Jo Reed". */
export const standInName = (handle: string): string =>
  handle.replace(/_/g, ' ').toLowerCase().replace(/(^|[^a-z0-9])([a-z])/g, (_m, before: string, letter: string) => before + letter.toUpperCase());

/** Words the server made from a name ("Jo joined the chat"): an email address in them reads "A player". */
export const withoutEmail = (text: string): string => text.replace(EMAIL, 'A player');

/** A person's name as the app shows it: without an email address, and made from their username when nothing else is left. */
export function shownName(name: string, handle: string | null | undefined): string {
  if (typeof name !== 'string' || !hasEmail(name)) return name;
  const rest = name.replace(EMAIL, ' ').replace(/[<>()[\]]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:|/·–—-]+|[\s,;:|/·–—-]+$/gu, '');
  return looksEmpty(rest) ? standInName(handle ?? '') || 'Player' : rest;
}
