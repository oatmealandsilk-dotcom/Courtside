import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import type { FeedGroup, ID, User } from '@/data/types';
import { peekShareTarget } from '@/features/invite/referral';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/*
 * Three to get in (Dec 25, owner: "they can't … get past a certain thing if they don't invite three people and then
 * those people will be in their group so it'll be their hitting group so it's like CourtSide is exclusive"; the look
 * is "Locked behind glass", picked from three pictures). Later that day: "I mean like two friends so you and two other
 * people", so three is everyone in the group, not how many are invited. A new account waits on one page (app/(auth)/three) until its
 * hitting group has three people in it: them and two more. The group is an ordinary feed group, made for them, hidden
 * from Find groups and open to its link, so it needs no database change.
 *
 * - Someone invited is straight in (Dec 25, owner: "make the app invite only or you have to invite two people to join"):
 *   they joined a friend's group, or their account carries who invited them from a link or an affiliate's code. A
 *   @username they only typed at "Who invited you?" credits that person but does not let them in: that box lists
 *   players from three letters, so anyone could pick a stranger.
 * - A friend counts once they JOIN: an app is never told whether a text was really sent.
 * - Accounts made before THREE_SINCE are never asked.
 * - Only the website locks. In the phone apps the page has "Skip for now": Apple's rule 5.1.1(v) says inviting friends
 *   is not core app functionality, so a lock there risks the app being refused. Don't lock it there.
 * - Anything not known (no connection, groups not read, no joining date) lets people in, never keeps them out.
 */

/**
 * The whole thing. On for a few hours on Dec 25, then off (owner, that evening: "Turn off the screen for the invite only",
 * after a new player got stuck on it). Off: nobody is asked, anyone waiting is let in as the page next loads, and only
 * ?three=1 shows it, in the demo. Move THREE_SINCE below before turning it on again.
 */
export const THREE_ON: boolean = false;

/**
 * Accounts made from this moment on are asked. If it is turned off and on again, move this to the moment it goes live:
 * an earlier one would lock out people who already use CourtSide.
 */
export const THREE_SINCE = '2026-12-25T17:45:00Z';

/** How many friends have to join. */
export const FRIENDS_NEEDED = 2;

const OPENED = Date.now();

function forced(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('three') === '1') sessionStorage.setItem('courtside-three', '1');
    return sessionStorage.getItem('courtside-three') === '1';
  } catch { return false; }
}
/** Read once as the app's code loads, while the address still has it. */
const FORCED = forced();

/** Whether the page has no way past it here. */
export const THREE_LOCKS = Platform.OS === 'web';

/** Whether this account is one that is asked for two friends. */
export function threeAsks(user: Pick<User, 'joinedAt'> | null | undefined): boolean {
  if (!user) return false;
  if (FORCED) return true;
  if (!THREE_ON) return false;
  const joined = Date.parse(user.joinedAt);
  return Number.isFinite(joined) && joined >= Date.parse(THREE_SINCE);
}

const OPEN_PAGES = new Set([
  '/', '/three', '/sign-in', '/birthday', '/agree', '/onboarding', '/photo', '/look', '/auto-log', '/first-move', '/crew-start',
  '/settings', '/account', '/accounts', '/privacy-center', '/blocked', '/help', '/about', '/guidelines', '/privacy', '/terms', '/theme',
]);

/**
 * The pages open while someone waits: setup, their account (logging out, deleting it, help), a person's page (People you
 * may know opens it), and the page of a group they were invited to but have not joined.
 */
export function openWhileWaiting(pathname: string, groups: FeedGroup[]): boolean {
  if (OPEN_PAGES.has(pathname) || pathname.startsWith('/user/')) return true;
  return pathname.startsWith('/g/') && !groups.some((g) => pathname === `/g/${g.id}`);
}

/** When a friend's group link was last seen still to be opened. */
let linkSeenAt = 0;

/**
 * A friend's group link still to be opened (useShareLanding opens it once they are in): it comes before the wait, so they
 * join that group rather than start their own. The link is used up a moment before its page shows, so it goes on
 * counting until the page is there (or a few seconds, should it never come).
 */
export function groupLinkWaiting(pathname: string): boolean {
  if (peekShareTarget()?.href.startsWith('/g/')) { linkSeenAt = Date.now(); return true; }
  if (pathname.startsWith('/g/')) linkSeenAt = 0;
  return Date.now() - linkSeenAt < 5000;
}

/* ------------------------------ Let in, for good ------------------------------ */

const key = (me: ID) => `courtside-three-in-${me}`;
const letIn = new Map<ID, boolean>();
const listeners = new Set<() => void>();

/** Remembered on this phone or browser, so a friend leaving the group later never locks anyone out again. */
async function remember(me: ID) {
  if (letIn.get(me)) return;
  letIn.set(me, true);
  listeners.forEach((l) => l());
  try { await AsyncStorage.setItem(key(me), '1'); } catch { /* kept for this open */ }
}

function useLetIn(me: ID | null): boolean | undefined {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    if (me && !letIn.has(me)) {
      void AsyncStorage.getItem(key(me)).catch(() => null).then((v) => { if (!letIn.has(me)) letIn.set(me, v === '1'); l(); });
    }
    return () => { listeners.delete(l); };
  }, [me]);
  return me ? letIn.get(me) : undefined;
}

/* ------------------------------ Invited ------------------------------ */

const typedKey = (me: ID) => `courtside-three-typed-${me}`;

/** They picked their inviter by typing a @username, not from a link or an affiliate's code: not an invite (see above). */
export function noteTypedInviter(me: ID | null) {
  if (me) void AsyncStorage.setItem(typedKey(me), '1').catch(() => undefined);
}

/** Whether their account says who invited them. Undefined while it is asked, and when it cannot be (which never locks). */
function useInvited(me: ID | null, ask: () => Promise<{ id?: ID; canSet: boolean } | null>): boolean | undefined {
  const [got, setGot] = useState<{ me: ID; invited: boolean } | null>(null);
  useEffect(() => {
    if (!me) return undefined;
    let live = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const look = async (tries: number) => {
      const [who, typed] = await Promise.all([ask(), AsyncStorage.getItem(typedKey(me)).catch(() => null)]);
      if (!live) return;
      if (who || !isSupabaseConfigured) setGot({ me, invited: !!who?.id && !who.canSet && typed !== '1' });
      else if (tries) again = setTimeout(() => { void look(tries - 1); }, 3000);
    };
    void look(5);
    return () => { live = false; clearTimeout(again); };
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  return got && got.me === me ? got.invited : undefined;
}

/* ------------------------------ The demo's friends ------------------------------ */

const demoFriends = new Map<ID, ID[]>();

/** The demo's stand-in for friends opening the link: one joins a few seconds after each time it is shared. */
export function demoShared(groupId: ID) {
  if (isSupabaseConfigured) return;
  setTimeout(() => {
    const now = demoFriends.get(groupId) ?? [];
    const next = ['u-mira', 'u-dev', 'u-june'].find((id) => !now.includes(id));
    if (!next) return;
    demoFriends.set(groupId, [...now, next]);
    listeners.forEach((l) => l());
  }, 1500);
}

/** The demo's friends who joined a group from its link, for the other page that waits for people (app/need-group). */
export function useDemoFriends(): (groupId: ID) => ID[] {
  const [, bump] = useState(0);
  useEffect(() => {
    if (isSupabaseConfigured) return undefined;
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return (groupId) => demoFriends.get(groupId) ?? [];
}

/* ------------------------------ Where someone stands ------------------------------ */

export interface ThreeView {
  /** Their group, or null until it is made. */
  group: FeedGroup | null;
  /** The ids of everyone else in it, oldest first. */
  friends: ID[];
  /** Both have joined. */
  full: boolean;
  /** Still waiting. Undefined while it is not known, which never locks. */
  waiting: boolean | undefined;
  /** Skip for now (the phone apps only). */
  skip: () => void;
}

export function useThree(): ThreeView {
  const { currentUser, currentUserId, onboardingComplete, remoteLoaded, feedGroups, feedGroupsOn, posts, sessions, actions } = useApp();
  const asks = onboardingComplete && threeAsks(currentUser);
  const already = useLetIn(asks ? currentUserId : null);
  const invited = useInvited(asks && already === false ? currentUserId : null, actions.myInviter);

  // Nothing else reads the groups as the app opens; only someone who is asked needs them here.
  useEffect(() => {
    if (asks && already === false && feedGroupsOn === null) void actions.loadFeedGroups();
  }, [asks, already, feedGroupsOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const [startedWith, setStartedWith] = useState<Set<ID> | null>(null);
  useEffect(() => { if (FORCED && feedGroupsOn === true && !startedWith) setStartedWith(new Set(feedGroups.map((g) => g.id))); }, [feedGroupsOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // The fullest of their groups: one they were invited to counts as much as their own.
  const counts = (g: FeedGroup) => new Set([...g.members.map((m) => m.id), ...(demoFriends.get(g.id) ?? [])]);
  // (?three=1: the demo's player is in groups already, so only one made in this visit counts.)
  const mine = FORCED ? feedGroups.filter((g) => Date.parse(g.createdAt) >= OPENED) : feedGroups;
  const group = asks ? mine.reduce<FeedGroup | null>((best, g) => (!best || counts(g).size > counts(best).size ? g : best), null) : null;
  const friends = group ? [...counts(group)].filter((id) => id !== currentUserId) : [];
  const full = friends.length >= FRIENDS_NEEDED;
  // Someone who has posted or logged tennis was in before: on a new phone or browser, whatever their group is now.
  const usedIt = useMemo(() => !FORCED && asks && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || sessions.some((s) => s.userId === currentUserId)), [asks, posts, sessions, currentUserId]);

  // A group someone else runs, joined from their link. (?three=1: the demo's own groups are older than this visit, so one
  // counts only once it is joined in it.)
  const joinedTheirs = asks && feedGroups.some((g) => (!FORCED || (!!startedWith && !startedWith.has(g.id))) && g.members.some((m) => m.id !== currentUserId) && g.members.some((m) => m.id === currentUserId && !m.admin));

  const inNow = full || usedIt || joinedTheirs || invited === true;
  useEffect(() => { if (asks && inNow && currentUserId) void remember(currentUserId); }, [asks, inNow, currentUserId]);
  const skip = useCallback(() => { if (currentUserId) void remember(currentUserId); }, [currentUserId]);

  const waiting = !asks || inNow || already ? false : already === undefined || invited === undefined || feedGroupsOn !== true || (isSupabaseConfigured && !remoteLoaded) ? undefined : true;
  return { group, friends, full, waiting, skip };
}
