/**
 * The @handle being typed at the caret, if any.
 *
 * Looks back from the caret for an "@" that starts a word and has only
 * handle characters between it and the caret. "hey @mi|" gives "mi";
 * "email me@x|" gives nothing because the @ is mid-word.
 */
export function activeMention(text: string, caret: number): { start: number; query: string } | null {
  const upTo = text.slice(0, Math.max(0, Math.min(caret, text.length)));
  // Handle characters only: a handle never has a dot in it, so "@sam." has finished being typed.
  const match = /(^|[\s(])@([a-z0-9_]*)$/i.exec(upTo);
  if (!match) return null;
  const start = upTo.length - match[2].length - 1;
  return { start, query: match[2] };
}

/**
 * Whether an "@" right after these words starts a name. Not in the middle of an address: "info@carytennis.com" lit up
 * @carytennis, a member who had nothing to do with it (sweep Dec 29). A full stop is fine: no address has one right
 * before its @, and people do write "Nice one.@sam". The database goes by the same rule (step 296).
 */
export const nameMayStart = (before: string): boolean => !/[a-z0-9_-]$/i.test(before);

/** Everyone written as @handle in some words, lower-cased, each once: by the same rule. */
export const handlesIn = (text: string): string[] => [...new Set([...text.matchAll(/(?:^|[^a-z0-9_-])@([a-z0-9_]+)/gi)].map((m) => m[1].toLowerCase()))];

/** Replaces the partial @handle at the caret with the chosen one, plus a space. */
export function applyMention(text: string, start: number, caret: number, handle: string): { text: string; caret: number } {
  const before = text.slice(0, start);
  const after = text.slice(caret);
  const inserted = `@${handle} `;
  return { text: `${before}${inserted}${after}`, caret: before.length + inserted.length };
}
