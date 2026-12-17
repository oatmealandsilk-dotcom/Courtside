import { useMemo } from 'react';
import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp, useMyId, useUsers } from '@/store/AppContext';

/**
 * More places to find players to follow (Dec 17, owner: "since it is new, we want to add a bit more places to find new
 * peple to follow or places to explore peopel sprofile"). The App Store version went out on Dec 16, so most people are
 * brand new and follow nobody yet; until now the trail stopped on most pages. Six placements, each with its own switch:
 *
 *  - PROFILE_MORE_PLAYERS: Follow someone on their profile and a row of a few more players opens under the button
 *    (people they follow, people in their town, people at your level). The x closes it for that visit.
 *  - BETTER_ORDER: suggestions everywhere are ranked by how good a match each player is (your level, new or recently
 *    active players, a little less of the same few most-followed accounts, and a steady daily mix), instead of the
 *    order the app happened to load people in. Adds the reason "Your level".
 *  - TAPPABLE_FACES: a name or picture that looks like it opens someone now does: a discussion card's picture, the
 *    "and 3 others" on a court page, an alert about several friends at a court.
 *  - FIND_PLAYERS_PAGE: one page of players to follow, in short groups (Follows you, People you know, Followed by
 *    people you follow, In your town, Your level, New on CourtSide). Opened from See all in Search and on People you
 *    may know, and from Find players on your own empty Following list.
 *  - DISCOVER_STRIP: one sideways row of players to follow in the Feed's posts, after the ninth post, for someone who
 *    follows fewer than 10. Its Not now and x are People you may know's own (hiding it anywhere hides it everywhere).
 *  - CARD_FOLLOW (Dec 17, owner: "also do ppl that you dont follow is there a easy way to follow them if your on
 *    community and see thier post/activities"): a Follow at the end of the name row on a post or activity card by
 *    someone you don't follow (Discover's Posts, the Activities cards; the website's too), the very follow the clip
 *    reel's Follow makes. Tapped, it says Following (or Requested, for a private account) for a moment, then fades
 *    away in its own place, so nothing on the card moves. Never on your own posts, someone you follow or have asked
 *    to follow, anyone blocked either way, a person's own posts page (their Follow is on their profile), or a "Near
 *    you" card (its Near you line already has one).
 *
 * Who may be shown never changes: every list goes through the same suggestions (src/features/people/suggestions.ts):
 * nobody blocked either way, no suspended account, the server's teen check (a teen is never put in front of an adult
 * stranger; a teen sees only people who follow them), and never a place, a court or a distance.
 *
 * DISCOVER_PEOPLE_FOR says who gets them: 'admins' to try, then 'everyone'. The demo website (no Supabase) shows them to
 * everyone; ?people=off there draws the app as it is today, for before-and-after pictures. Undo: a switch to false (or
 * DISCOVER_PEOPLE_FOR back to 'admins'), then an update. Nothing on the server changes.
 */
export const PROFILE_MORE_PLAYERS = true;
export const BETTER_ORDER = true;
export const TAPPABLE_FACES = true;
export const FIND_PLAYERS_PAGE = true;
export const DISCOVER_STRIP = true;
export const CARD_FOLLOW = true;
export const DISCOVER_PEOPLE_FOR: 'admins' | 'everyone' = 'everyone';
/** CARD_FOLLOW alone keeps its own audience: admins until the owner has seen it (Dec 17: the five above went to everyone, "all 5 go on everywhere"). */
export const CARD_FOLLOW_FOR: 'admins' | 'everyone' = 'admins';

export interface DiscoverPeople { profileMore: boolean; betterOrder: boolean; tappableFaces: boolean; findPage: boolean; discoverStrip: boolean; cardFollow: boolean }

const NONE: DiscoverPeople = { profileMore: false, betterOrder: false, tappableFaces: false, findPage: false, discoverStrip: false, cardFollow: false };
const ALL: DiscoverPeople = { profileMore: PROFILE_MORE_PLAYERS, betterOrder: BETTER_ORDER, tappableFaces: TAPPABLE_FACES, findPage: FIND_PLAYERS_PAGE, discoverStrip: DISCOVER_STRIP, cardFollow: CARD_FOLLOW };

/** The demo website's ?people=off (kept for the visit): everything as it is today. Never read with Supabase set. */
const DEMO_OFF = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const asked = new URLSearchParams(window.location.search).get('people')?.toLowerCase();
    if (asked === 'off' || asked === 'on') window.sessionStorage.setItem('courtside-people', asked);
    return window.sessionStorage.getItem('courtside-people') === 'off';
  } catch {
    return false;
  }
})();

/** Which placements an account gets: everyone's once DISCOVER_PEOPLE_FOR is 'everyone', admins' until then; the demo's for all. */
export function discoverPeopleFor(isAdmin: boolean): DiscoverPeople {
  if (DEMO_OFF) return NONE;
  if (!isSupabaseConfigured) return ALL;
  const five = (DISCOVER_PEOPLE_FOR as string) === 'everyone' || isAdmin;
  const cardFollow = CARD_FOLLOW && ((CARD_FOLLOW_FOR as string) === 'everyone' || isAdmin);
  return five ? { ...ALL, cardFollow } : { ...NONE, cardFollow };
}

/** The placements on for you. */
export function useDiscoverPeople(): DiscoverPeople {
  const { currentUser } = useApp();
  return discoverPeopleFor(!!currentUser?.isAdmin);
}

/**
 * TAPPABLE_FACES alone, for a part kept light (a discussion card in a long list): read from who you are and the people
 * list only, never the whole app state, so the card is not drawn again on every change elsewhere.
 */
export function useTappableFaces(): boolean {
  const users = useUsers();
  const me = useMyId();
  return useMemo(() => discoverPeopleFor(!!users.find((u) => u.id === me)?.isAdmin).tappableFaces, [users, me]);
}
