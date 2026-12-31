import type { Conversation, HitRequest, Post, User } from '@/data/types';
import { mapPeopleOn } from '@/features/players/mapPeople';
import type { Facts } from './whereTo';

/**
 * What the app holds, for a tap that comes from outside its pages: a phone
 * alert, a pop-up, the posting strip. The store hands it over once, as a
 * question to ask at the moment of the tap (AppContext), so nothing here
 * redraws when anything changes.
 */
export interface Held extends Facts {
  currentUser?: User | null;
  posts?: Post[];
  /** Whose own posts are all here, not only the newest (AppContext). */
  ownPostsIn?: string;
  hitRequests?: HitRequest[];
  conversations?: Conversation[];
  followedCourts?: { courtId: string; name?: string; lat: number; lng: number }[] | null;
  courtRings?: { courtId: string; name?: string; lat: number; lng: number }[];
}

let ask: (() => Held) | null = null;

/** The store's own; returns the way to take it back. */
export function keepHeld(read: () => Held): () => void {
  ask = read;
  return () => { if (ask === read) ask = null; };
}

/** Everything the app holds right now; nothing at all before it has started. */
export const held = (): Held => ({ ...ask?.(), peopleOnMap: mapPeopleOn });
