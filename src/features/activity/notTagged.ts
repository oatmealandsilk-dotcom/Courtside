import type { ID } from '@/data/types';
import { showNext } from '@/lib/toast';
import { andList } from './sessionTags';

/** Who the server turned away when players were put on a session (setSessionPlayers), and why. */
type Refused = { id: ID; why: string }[];

/** All of them in one note: "Cora wasn’t tagged" and why, or "Cora and Ben weren’t tagged". Null when nobody was turned away. */
export function notTagged(refused: Refused, firstOf: (id: ID) => string): { title: string; body: string } | null {
  if (!refused.length) return null;
  const names = refused.map((r) => firstOf(r.id));
  const same = refused.every((r) => r.why === refused[0].why);
  return {
    title: `${andList(names)} ${names.length > 1 || names[0] === 'They' ? 'weren’t' : 'wasn’t'} tagged`,
    body: same ? refused[0].why : refused.map((r, i) => `${names[i]}: ${r.why}`).join(' '),
  };
}

/** Said once "Logged" or "Posted" has been read: in the same moment, that note took its place and nobody saw it (sweep Dec 29). */
export function sayNotTagged(refused: Refused, firstOf: (id: ID) => string) {
  const note = notTagged(refused, firstOf);
  if (note) showNext({ ...note, icon: 'pricetag-outline', long: true });
}
