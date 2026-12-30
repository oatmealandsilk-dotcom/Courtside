import type { ID, User } from '@/data/types';
import { keepsUnsent } from '@/features/navigation/writing';

/**
 * Your name, bio and town as you wrote them, when they did not save (no connection, say): kept while the app is open, so
 * Edit profile opens with them typed instead of the old ones (a bio can be 300 letters). By whose they are: another
 * account on this phone never sees them. Only until Edit profile has opened with them, or a later save went through.
 */
export type ProfileWords = Partial<Pick<User, 'name' | 'bio' | 'location'>> & { cityAt?: { lat: number; lng: number } | null };

let kept: { who: ID; words: ProfileWords } | null = null;
keepsUnsent(() => !!kept, (me) => { if (kept?.who === me) kept = null; });

export function keepUnsavedWords(who: ID, words: ProfileWords) { kept = { who, words }; }
export function peekUnsavedWords(who?: ID | null): ProfileWords | null { return kept && kept.who === who ? kept.words : null; }
export function clearUnsavedWords(who?: ID | null) { if (kept?.who === who) kept = null; }
