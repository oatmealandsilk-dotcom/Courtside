import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import type { FeedGroup, ID, User } from '@/data/types';
import { cameByLink, peekReferrer, peekShareTarget, peekTyped } from '@/features/invite/referral';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/*
 * Two links to get in (Dec 27, owner: "we make people send to two people before they get in, like their group. And as
 * long as they send the two links then they will get in. If they were referred or clicked someone’s link then they can
 * just get in normally. We’d still prompt them but they will get a small button in the bottom to skip"). It began on
 * Dec 25 as a wait for two friends to JOIN, and was turned off that evening after a new player got stuck on it.
 *
 * - One page (app/(auth)/three) for a new account. Whoever joins from the link is in their hitting group: an ordinary
 *   feed group made for them, hidden from Find groups and open to its link, so it needs no database change.
 * - A link counts as sent when the share sheet closes without being cancelled, or the link is copied. A browser is never
 *   told who it went to, or whether the text was really sent.
 * - Invited: a friend's group joined, any inviter on their account (a link, a code, or a name picked at "Who invited
 *   you?"), or an invite link opened in this browser. They see the same page once, with Skip.
 * - Nobody may be left with no way on: a group that can't be made falls back to their own invite link, a link that can't be
 *   shared or copied is written on the page and counts, and what can't be looked up shows Skip.
 * - Accounts made before THREE_SINCE are never asked.
 * - The phone apps always have Skip: Apple's rule 5.1.1(v) says inviting friends is not core app functionality, so a lock
 *   there risks the app being refused. Don't lock it there.
 */

/**
 * The whole thing. Back on Dec 27 with the rules above (owner: "New screen is good ship it"). Off: nobody is asked, anyone waiting is let in as the page next loads, and only
 * ?three=1 shows it, in the demo. Move THREE_SINCE below before turning it on again.
 */
export const THREE_ON: boolean = true;

/**
 * Accounts made from this moment on are asked. If it is turned off and on again, move this to the moment it goes live:
 * an earlier one would lock out people who already use CourtSide.
 */
export const THREE_SINCE = '2026-12-27T05:03:00Z';

/** The phone apps too. Off while version 1.0.1 is with Apple; it reaches them with a phone update once this is on. */
export const THREE_ON_PHONES: boolean = false;

/** How many links have to be sent. */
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
  if (!THREE_ON || (Platform.OS !== 'web' && !THREE_ON_PHONES)) return false;
  const joined = Date.parse(user.joinedAt);
  return Number.isFinite(joined) && joined >= Date.parse(THREE_SINCE);
}

const OPEN_PAGES = new Set([
  '/', '/three', '/sign-in', '/birthday', '/agree', '/onboarding', '/photo', '/look', '/auto-log', '/first-move', '/crew-start',
  // Setup's last page offers "Search by @username", which opens over the page that asks.
  '/search',
  '/settings', '/account', '/accounts', '/privacy-center', '/blocked', '/help', '/about', '/guidelines', '/privacy', '/terms', '/theme',
]);

/**
 * The pages open while someone waits: setup, their account (logging out, deleting it, help), search and a person's page
 * (People you may know opens them), and the page of a group they were invited to but have not joined. Someone invited may look round any
 * group's page: theirs has just opened, and the page that asks comes as they move on.
 */
export function openWhileWaiting(pathname: string, groups: FeedGroup[], invited = false): boolean {
  if (OPEN_PAGES.has(pathname) || pathname.startsWith('/user/')) return true;
  return pathname.startsWith('/g/') && (invited || !groups.some((g) => pathname === `/g/${g.id}`));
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
/** Accounts set up on this phone or browser: it kept for itself whether they were let in ('0': not yet), so nothing else is asked. */
const setUpHere = new Set<ID>();
const listeners = new Set<() => void>();

function noteSetUpHere(me: ID) {
  if (setUpHere.has(me)) return;
  setUpHere.add(me);
  void AsyncStorage.getItem(key(me)).then((v) => (v === null && !letIn.get(me) ? AsyncStorage.setItem(key(me), '0') : undefined)).catch(() => undefined);
}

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
      void AsyncStorage.getItem(key(me)).catch(() => null).then((v) => { if (v === '0') setUpHere.add(me); if (!letIn.has(me)) letIn.set(me, v === '1'); l(); });
    }
    return () => { listeners.delete(l); };
  }, [me]);
  return me ? letIn.get(me) : undefined;
}

/* ------------------------------ Links sent ------------------------------ */

const sentKey = (me: ID) => `courtside-three-sent-${me}`;
const sentBy = new Map<ID, number>();

/** One more link sent, kept on this phone or browser. */
export function noteSent(me: ID | null) {
  if (!me) return;
  const n = (sentBy.get(me) ?? 0) + 1;
  sentBy.set(me, n);
  listeners.forEach((l) => l());
  void AsyncStorage.setItem(sentKey(me), String(n)).catch(() => undefined);
}

function useSent(me: ID | null): number {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    if (me && !sentBy.has(me)) {
      void AsyncStorage.getItem(sentKey(me)).catch(() => null).then((v) => { if (!sentBy.has(me)) sentBy.set(me, Number(v) || 0); l(); });
    }
    return () => { listeners.delete(l); };
  }, [me]);
  return (me && sentBy.get(me)) || 0;
}

/* ------------------------------ The group made for them ------------------------------ */

const madeKey = (me: ID) => `courtside-three-made-${me}`;

/** The group the page made for them, kept past a reload: Skip takes that one back, never another they run. */
export function noteMade(me: ID, group: ID) { void AsyncStorage.setItem(madeKey(me), group).catch(() => undefined); }
export const madeHere = (me: ID): Promise<string | null> => AsyncStorage.getItem(madeKey(me)).catch(() => null);

/* ------------------------------ Invited ------------------------------ */

/** Whether someone brought them. Undefined while it is asked; when it cannot be, true, so they can skip. */
function useInvited(me: ID | null, ask: () => Promise<{ id?: ID; canSet: boolean } | null>): { invited: boolean; canSay: boolean } | undefined {
  const [got, setGot] = useState<{ me: ID; invited: boolean; canSay: boolean } | null>(null);
  useEffect(() => {
    if (!me) return undefined;
    let live = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const look = async (tries: number) => {
      // An invite link still to be claimed counts already, and one the server has answered about still does: it credits nobody
      // for an account over a day old, and whoever logs in to one from a friend's link must not meet the page with no Skip.
      // (And a friend's name they typed in setup, while its answer is still out.)
      // Each of these is this account's own: a link used by one account here never counts for the next one made here.
      const [who, kept, came, typed] = await Promise.all([ask().catch(() => null), peekReferrer(), cameByLink(me), peekTyped(me)]);
      const link = !!kept || came || !!typed;
      if (!live) return;
      if (who || link || !isSupabaseConfigured) setGot({ me, invited: !!who?.id || link, canSay: who?.canSet !== false });
      else if (tries) again = setTimeout(() => { void look(tries - 1); }, 2000);
      else setGot({ me, invited: true, canSay: true });
    };
    void look(3);
    return () => { live = false; clearTimeout(again); };
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  return got && got.me === me ? got : undefined;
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
  /** The group their link is for: their own, or the friend's they joined. Null until there is one. */
  group: FeedGroup | null;
  /** Who has joined their own group, oldest first. */
  friends: ID[];
  /** How many of the two places are taken: by a link sent, or a friend who joined. */
  filled: number;
  /** Both are. */
  full: boolean;
  /** Someone brought them: they may skip. */
  invited: boolean;
  /** Who invited them can still be saved: the server takes it on the day they join. */
  canSay: boolean;
  /** Still to be asked. Undefined while it is not known, which never locks. */
  waiting: boolean | undefined;
  skip: () => void;
}

export function useThree(): ThreeView {
  const app = useApp();
  const { currentUser, currentUserId, onboardingComplete, remoteLoaded, feedGroups, feedGroupsOn, yourPosts: posts, sessions, actions } = app;
  const asks = onboardingComplete && threeAsks(currentUser);
  const settingUp = !!currentUser && !onboardingComplete && (remoteLoaded || !isSupabaseConfigured);
  useEffect(() => { if (settingUp && currentUserId) noteSetUpHere(currentUserId); }, [settingUp, currentUserId]);
  const already = useLetIn(asks ? currentUserId : null);
  const sent = useSent(asks ? currentUserId : null);
  const brought = useInvited(asks && already === false ? currentUserId : null, actions.myInviter);

  // Nothing else reads the groups as the app opens; only someone who is asked needs them here.
  useEffect(() => {
    if (asks && already === false && feedGroupsOn === null) void actions.loadFeedGroups();
  }, [asks, already, feedGroupsOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const [startedWith, setStartedWith] = useState<Set<ID> | null>(null);
  useEffect(() => { if (FORCED && feedGroupsOn === true && !startedWith) setStartedWith(new Set(feedGroups.map((g) => g.id))); }, [feedGroupsOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Their own, the fullest first; else one a friend runs, joined from its link. (?three=1: the demo's player is in groups
  // already, so only one made or joined in this visit counts.)
  const runs = (g: FeedGroup) => g.members.some((m) => m.id === currentUserId && m.admin);
  const own = asks ? feedGroups.filter((g) => runs(g) && (!FORCED || Date.parse(g.createdAt) >= OPENED)).sort((a, b) => b.members.length - a.members.length)[0] ?? null : null;
  const theirs = asks ? feedGroups.find((g) => !runs(g) && g.members.some((m) => m.id === currentUserId) && g.members.length > 1 && (!FORCED || (!!startedWith && !startedWith.has(g.id)))) ?? null : null;
  const friends = own ? own.members.map((m) => m.id).filter((id) => id !== currentUserId) : [];
  const filled = Math.min(FRIENDS_NEEDED, Math.max(sent, friends.length));
  const full = filled >= FRIENDS_NEEDED;
  // Someone who has posted or logged tennis was in before: on a new phone or browser, whatever they sent from the old one.
  const usedIt = useMemo(() => !FORCED && asks && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || sessions.some((s) => s.userId === currentUserId)), [asks, posts, sessions, currentUserId]);

  // Set up somewhere else: a message, a hit, a question, an answer or a comment of theirs says the same. (Not on the phone or
  // browser they joined on, where "I'm in" on a shared hit can come before this page; nor a follow, which setup itself offers.)
  // (These are read only while it is still to be known: the app's shell asks this, and every message drew it again.)
  const looking = !FORCED && asks && already === false && !!currentUserId && !setUpHere.has(currentUserId);
  const messages = looking ? app.messages : null, hitRequests = looking ? app.hitRequests : null;
  const questions = looking ? app.questions : null, answers = looking ? app.answers : null, comments = looking ? app.comments : null;
  const wroteIt = useMemo(() => {
    const mine = (x: { authorId: ID }) => x.authorId === currentUserId;
    return !!messages?.some((m) => m.senderId === currentUserId && m.kind !== 'system') || !!hitRequests?.some((h) => mine(h) || (!!currentUserId && h.joinedIds.includes(currentUserId)))
      || !!questions?.some(mine) || !!answers?.some(mine) || !!comments?.some(mine);
  }, [currentUserId, messages, hitRequests, questions, answers, comments]);

  const inNow = full || usedIt || wroteIt;
  useEffect(() => { if (asks && inNow && currentUserId) void remember(currentUserId); }, [asks, inNow, currentUserId]);
  const skip = useCallback(() => { if (currentUserId) void remember(currentUserId); }, [currentUserId]);

  const waiting = !asks || inNow || already ? false : already === undefined || brought === undefined || feedGroupsOn === null || (isSupabaseConfigured && !remoteLoaded) ? undefined : true;
  return { group: own ?? theirs, friends, filled, full, invited: brought?.invited === true || !!theirs, canSay: brought?.canSay !== false, waiting, skip };
}
