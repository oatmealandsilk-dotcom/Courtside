import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { useCallback, useMemo, useRef } from 'react';

import { isLocalMedia, remote, uploadMedia } from '@/data/remote';
import { demoDiscoverGroups, demoGroups } from '@/data/mock/groups';
import { demoGroupInvites } from '@/data/mock/groupInvites';
import { demoNewPlayer } from '@/data/api';
import type { Comment, DiscoverGroup, FeedGroup, FeedGroupCard, FeedGroupInvite, GroupHours, GroupInviteAnswer, GroupLook, ID, Post, PracticeGroup, PracticePlans, TeamPractice } from '@/data/types';
import { inGroupFeed } from '@/features/groups/groupFeed';
import { plainLook, sameLook } from '@/features/groups/look';
import { weekKey } from '@/features/commit/week';
import { demoGroupHours, demoPickDays, demoPlans, demoSetPlan, demoPracticeGroup, demoSetGroupHours } from '@/features/practiceGroup/demo';
import { popUp } from '@/features/notifications/whereTo';
import { useTeamPractices, type TeamPracticesActions } from '@/store/teamPractices';
import { holds, plain } from '@/features/search/words';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { heldNow, postsOver, type Doing, type Held, type HereState } from '@/store/sinceLoad';
import { cutLetters } from '@/lib/cutWords';

/*
 * Groups with a feed of their own (migration 67), as one slice of the app's
 * state, the way store/courtLife is: the state lives in AppContext with
 * everything else, the actions are written here. With a database each one
 * asks the server, which enforces every rule (3 groups each, admins only,
 * who can read a group post). The demo answers the same way from its own two
 * groups (data/mock/groups).
 *
 * Groups are for everyone, teens included (the owner, Oct 6: "Groups can be
 * for anyone"; migration 149). Being in a group together opens nothing else:
 * chats, the map and hits keep their own teen rules, on the server.
 */

/** The most groups one person can be in. The server keeps the same number (feed_group_cap). */
export const MAX_GROUPS = 3;

/** A new group's name: at least this many characters, at most NAME_MAX (the server keeps 40 for older ones). */
export const NAME_MIN = 2;
/** The demo's group code, the one its "Who invited you?" knows (data/api.ts). */
export const DEMO_GROUP_CODE = 'k7q2m';
export const NAME_MAX = 30;
/** The line about a group (the server keeps 140 for older ones). */
export const ABOUT_MAX = 120;

/** A group's name as it will be kept: one line, single spaces, no spaces at the ends. */
export const tidyGroupName = (name: string) => name.replace(/\s+/g, ' ').trim();

export interface FeedGroupsState {
  /** The groups you are in, oldest joined first: the Feed's top row in that order. */
  feedGroups: FeedGroup[];
  /** Groups you asked to join that have not said yes yet. */
  feedGroupsAsked: { id: ID; name: string; look?: GroupLook }[];
  /**
   * Null until first read; false when they could not be read and never have been this time: no connection, in
   * practice (a database from before migration 67 says the same). "Your groups didn't load", with Try again, is true of both.
   */
  feedGroupsOn: boolean | null;
  /**
   * Whether a group's look (colour, emoji, photo) can be saved: migration 73
   * has run (my_feed_groups says so). Until then the forms leave the Look
   * part out rather than show a face that would not stick. Always on in the demo.
   */
  feedGroupsLooks: boolean;
  /** Invites to groups waiting for your answer, newest first (migration 181). */
  feedGroupInvites: FeedGroupInvite[];
  /**
   * Whether invites go to the server (migration 181 has run; always in the
   * demo). Until then Invite sends the group's link in a chat, as before.
   */
  feedGroupInvitesLive: boolean;
  /** People you invited who haven't answered yet, by group: "Invited" in the picker. */
  feedGroupSentInvites: Record<ID, ID[]>;
  /**
   * Your practice group's week (migration 268). Undefined until read; null when you have none; 'off' on a database
   * without practice groups, and then nothing about them shows.
   */
  practiceGroup: PracticeGroup | null | 'off' | undefined;
  /** Its hours between you (migration 272), the same way. */
  groupHours: GroupHours | null | 'off' | undefined;
  /** Practices in your groups (migration 289, store/teamPractices): undefined until read, 'off' on a database without them. */
  teamPractices: TeamPractice[] | 'off' | undefined;
  /** Who plays which days, in the group last asked about (migration 306). Undefined until read; 'off' without it. */
  practicePlans: PracticePlans | 'off' | undefined;
}

export const emptyFeedGroups: FeedGroupsState = { feedGroups: [], feedGroupsAsked: [], feedGroupsOn: null, feedGroupsLooks: false, feedGroupInvites: [], feedGroupInvitesLive: false, feedGroupSentInvites: {}, practiceGroup: undefined, groupHours: undefined, practicePlans: undefined, teamPractices: undefined };

/** How Join or Not now on an invite went: what happened, or the server's word and its sentence. */
export type InviteAnswerResult = { ok: true; outcome: GroupInviteAnswer } | { ok: false; word: string; error: string };

interface Reads extends HereState { currentUserId: ID | null }

/**
 * What a page of a group's feed is laid over the posts here by: what is on its way from this phone, and when the read each
 * post's copy came from set off. `meet`: reads whoever of these is new to this phone, so what they did comes with their name.
 */
export interface PostReads { doing: { current: Doing }; readAt: { current: Map<ID, number> }; meet: (ids: ID[]) => Promise<void> }

export interface FeedGroupsActions extends TeamPracticesActions {
  /** Your groups, their members and (for an admin) their requests. */
  /**
   * `within`: an answer no older than this will do. `fresh`: one already on its way will not (the server has just said
   * they changed).
   */
  loadFeedGroups: (opts?: { within?: number; fresh?: boolean }) => Promise<void>;
  /** Reads your groups again and says whether you are in this one still. Null when they could not be read. */
  stillInFeedGroup: (id: ID) => Promise<boolean | null>;
  /**
   * Starts a group with you as admin; its id. Throws a plain sentence when it
   * cannot. `discoverable` false keeps it out of Find groups. `look` is its
   * colour and emoji, or a photo (one still on this phone is uploaded once
   * the group, and so its folder, exists); if the photo (or, on a database
   * before migration 73, hiding it) fails, the group is still made and a
   * toast says what didn't stick. What was actually saved is in the groups
   * once this returns.
   */
  createFeedGroup: (input: { name: string; description: string; ask: boolean; discoverable?: boolean; look?: GroupLook }) => Promise<ID>;
  /** Find groups (migration 70): groups shown there, near you first. Null when they could not be read (no connection, in practice). */
  discoverFeedGroups: (q: string) => Promise<DiscoverGroup[] | null>;
  /** Your short code for a group, for its link (migration 311). Null when there is none to give: the link goes without. */
  groupInviteCode: (id: ID) => Promise<string | null>;
  /** What an invite link shows. Null when there is no such group; throws when it could not be asked. */
  feedGroupCard: (id: ID) => Promise<FeedGroupCard | null>;
  /**
   * Joins an open group or asks to join one. Throws a plain sentence when it cannot. `known`: the group as the page
   * shows it, so one that asks first reads "Requested" on the tap, and goes back if the server says no.
   */
  joinFeedGroup: (id: ID, known?: { name: string; ask: boolean; look?: GroupLook }) => Promise<'joined' | 'requested' | 'already'>;
  /** Leaves a group, or takes back a request. Gone from the list at once; back where it was, throwing a plain sentence, when it didn't go through. */
  leaveFeedGroup: (id: ID) => Promise<void>;
  /**
   * An admin's yes or no to someone asking. Shown at once; back to asking, throwing a plain sentence, when it didn't go
   * through. False: a yes to someone who isn't asking anymore, so they are not in.
   */
  answerFeedGroupRequest: (id: ID, who: ID, accept: boolean) => Promise<boolean>;
  /** An admin takes someone out. Back on the list, throwing a plain sentence, when it didn't go through. */
  removeFeedGroupMember: (id: ID, who: ID) => Promise<void>;
  /** An admin changes the name, description, open / ask first, whether it shows in Find groups, or its look. */
  updateFeedGroup: (id: ID, patch: { name: string; description: string; ask: boolean; discoverable?: boolean; look?: GroupLook }) => Promise<void>;
  /**
   * A page of a group's feed (everything its members post, and what was
   * shared to it only), newest first, over the app's posts; older ones with
   * `before`. The ones already here get the server's words and counts, and one
   * deleted since goes (sweep Dec 29: both stayed as they were). Where the next
   * page starts, or null when there is no more (or in the demo, whose posts
   * are all loaded), or 'failed' when it could not be read (offline, say),
   * which is not the end of the feed.
   */
  loadFeedGroupPosts: (id: ID, before?: string) => Promise<string | null | 'failed'>;
  /** Your invites to groups, and who you invited (migration 181). Also read with loadFeedGroups. */
  loadFeedGroupInvites: () => Promise<void>;
  /**
   * Invites people to a group you are in. Each one invited is told ("Mira
   * invited you to Silver Lake sunrise") and gets a phone alert if they
   * allow them; the server quietly leaves out anyone it may not reach (and
   * never says who or why). Never throws: `error` is a plain sentence.
   */
  inviteToFeedGroup: (id: ID, people: ID[]) => Promise<{ ok: boolean; invited: ID[]; error?: string }>;
  /**
   * Join or Not now on an invite. Join gets you in (or asks the admins for
   * you, when the inviter's say isn't enough there); Not now just clears it,
   * telling nobody, and at once (it is back if it didn't go through). Never throws.
   */
  answerFeedGroupInvite: (id: ID, accept: boolean) => Promise<InviteAnswerResult>;
  /** Your practice group's week, read again. False when it could not be read (what was there stays). */
  loadPracticeGroup: () => Promise<boolean>;
  /** Reads your practice group's hours; false when it could not be asked. */
  loadGroupHours: () => Promise<boolean>;
  /** Your hours in or out of its number, and its phone alerts. Throws a sentence when it didn't save. */
  setGroupHours: (id: ID, set: { on?: boolean; alerts?: boolean }) => Promise<void>;
  /**
   * Makes a group you are in your practice group, with how many days you will play, or changes the number. Whether it
   * is for this week or starts next Monday. Throws a plain sentence when it cannot.
   */
  setPracticeDays: (id: ID, days: number) => Promise<'now' | 'next'>;
  /** Reads who in this group plays which days; false when it could not be read (what was there stays). */
  loadPracticePlans: (id: ID) => Promise<boolean>;
  /** Whether you have ever picked your days: 'off' on a database without them, null when it could not be asked. */
  everPlanned: () => Promise<boolean | 'off' | null>;
  /** setPracticeDays, naming the days (1 for Monday to 7). In the middle of a week that counts for you, it is next week's. */
  setPracticePlan: (id: ID, days: number[]) => Promise<'now' | 'next'>;
}

/** The server's word, as a sentence for the person who tapped. */
export function groupSentence(word: string): string {
  switch (word) {
    // A database from before migration 149, when groups were for adults only.
    case 'adults_only':
    case 'their_age': return 'Groups aren’t open to everyone yet. Try again soon.';
    case 'group_limit': return `You’re in ${MAX_GROUPS} groups already. Leave one to join another.`;
    case 'their_limit': return `They’re in ${MAX_GROUPS} groups already, the most anyone can be in.`;
    case 'not_admin': return 'Only the group’s admin can do that.';
    case 'not_found': return 'This group doesn’t exist anymore.';
    case 'has_practices': return 'This group has practices, so people ask to join. End its practices first.';
    case 'name_needed': return 'Give the group a name.';
    case 'slow_down': return 'That’s a lot of groups at once. Try again tomorrow.';
    case 'not_ready': return 'Groups aren’t switched on yet.';
    case 'bad_photo': return 'That photo couldn’t be used. Try another one.';
    case 'bad_look': return 'That look couldn’t be saved. Try another emoji.';
    // A name or description refused for its words (migration 117).
    case 'blocked_words': return BLOCKED_WORDS_NOTE;
    // Invites (migration 181).
    case 'invite_limit': return 'You’ve sent a lot of invites today. Try again tomorrow.';
    case 'not_member': return 'Only people in the group can invite.';
    // A suspended account (migrations 124, 181): the app's own words for it, never "try again".
    case 'suspended': return 'Your account is suspended, so you can’t do that right now.';
    default: return 'That didn’t go through. Check your connection and try again.';
  }
}

/** Why you can't join a group's chat (migration 273). A block or anyone else's age is never said. */
export function groupChatSentence(word: string): string {
  switch (word) {
    case 'not_member': return 'Join the group first, then its chat.';
    // Never "follow them to get in": following is also what lets an adult write to a teen.
    case 'teen_closed': return 'This chat isn’t open to you right now.';
    case 'age_rule_limit': return 'That’s a lot of new people for one day. Try again tomorrow.';
    case 'blocked': return 'You can’t join this chat right now.';
    case 'group_full': return 'This chat is full. It holds 16 people.';
    case 'not_ready': return 'Group chats aren’t switched on yet.';
    default: return groupSentence(word);
  }
}

/** An invite that lapsed: the inviter left, say, or it was a month ago. */
export const INVITE_GONE = 'This invite isn’t open anymore.';

const demoId = () => `g-${Date.now().toString(36)}`;
/** A demo group by id: one of the demo's own, or one Find groups lists. */
const demoGroup = (id: ID): FeedGroup | undefined => demoGroups.find((x) => x.id === id) ?? demoDiscoverGroups.find((x) => x.id === id);

export function useFeedGroups<S extends FeedGroupsState & Reads>(
  stateRef: { current: S },
  setState: (update: (prev: S) => S) => void,
  live: (...ids: (ID | null | undefined)[]) => boolean,
  { doing, readAt, meet }: PostReads,
): FeedGroupsActions {
  // Each read of your groups is numbered as it sets off. One asked for before a change of yours (joined, left, made one), or
  // older than what is on screen, tells how things were: its answer is let go, however late it comes. So is one read while a
  // change is still on its way (`out`: how many are): what the tap did is on screen, and they are read again once it is answered.
  // (`seen`: your groups as the last answer kept had them, a redraw before the screens do.)
  const asks = useRef({ groups: { sent: 0, from: 0 }, invites: { sent: 0, from: 0 }, out: 0, seen: null as FeedGroup[] | null }).current;
  const changed = () => { asks.groups.from = asks.groups.sent + 1; asks.invites.from = asks.invites.sent + 1; };

  /** Reads your groups, and your invites with them unless `alone`. Your groups as they are now, or null when that could not be told. */
  const readGroups = useCallback(async (alone = false): Promise<FeedGroup[] | null> => {
    const me = stateRef.current.currentUserId;
    if (!me) return null;
    if (!live(me)) {
      if (stateRef.current.feedGroupsOn === null) {
        setState((prev) => ({
          ...prev,
          feedGroups: demoGroups.map((g) => ({ ...g, members: [...g.members], requests: [...g.requests] })),
          feedGroupsOn: true,
          feedGroupsLooks: true,
          // The demo's invites (a brand-new player, ?new=1, has none, as they have no notifications for them).
          feedGroupInvites: demoNewPlayer() ? [] : demoGroupInvites(),
          feedGroupInvitesLive: true,
        }));
      }
      return stateRef.current.feedGroups;
    }
    const n = (asks.groups.sent += 1);
    const [got] = await Promise.all([remote.myFeedGroups().catch(() => null), alone ? undefined : readInvites()]);
    if (stateRef.current.currentUserId !== me) return null;
    // (Never read before, they are shown while a change is out all the same: there was nothing here to be written over.)
    if (got && (n < asks.groups.from || (asks.out > 0 && stateRef.current.feedGroupsOn))) return null;
    if (got) { asks.groups.from = n; asks.seen = got.groups; }
    setState((prev) => {
      if (!got) return { ...prev, feedGroupsOn: prev.feedGroupsOn ?? false };
      // Out of one since (an admin took you out, or it was deleted): its members' posts go with it, as when you leave it yourself.
      const out = new Set(prev.feedGroups.filter((g) => !got.groups.some((x) => x.id === g.id)).map((g) => g.id));
      return {
        ...prev, feedGroups: got.groups, feedGroupsAsked: got.asked, feedGroupsOn: true, feedGroupsLooks: got.looks,
        posts: out.size && prev.posts.some((p) => p.groupId && out.has(p.groupId) && p.authorId !== me) ? prev.posts.filter((p) => !p.groupId || !out.has(p.groupId) || p.authorId === me) : prev.posts,
      };
    });
    return got?.groups ?? null;
  }, [stateRef, setState, live]); // eslint-disable-line react-hooks/exhaustive-deps
  const reading = useRef<{ at: number; from: number; done: Promise<void> } | null>(null);
  const reload = useCallback((): Promise<void> => {
    // Asked for twice in the same moment (an answer, and the page it was given on): one read serves both.
    const now = reading.current;
    if (now && now.from === asks.groups.from && Date.now() - now.at < 100) return now.done;
    const done = readGroups().then(() => undefined);
    reading.current = { at: Date.now(), from: asks.groups.from, done };
    return done;
  }, [readGroups]); // eslint-disable-line react-hooks/exhaustive-deps

  // Several pages ask as they open, each before the first has its answer: one on its way is the answer for all of them,
  // unless something of yours has changed since it set off. (After a change of yours they are always read afresh: `run`.)
  // `within`: an answer no older than this will do (Posts is on two tabs, and the second is made ready just after the first).
  const onItsWay = useRef<{ me: ID; from: number; run: Promise<void> } | null>(null);
  const lastRead = useRef<{ me: ID; at: number } | null>(null);
  const loadFeedGroups = useCallback((opts?: { within?: number; fresh?: boolean }): Promise<void> => {
    const me = stateRef.current.currentUserId;
    if (!opts?.fresh && me && onItsWay.current?.me === me && onItsWay.current.from === asks.groups.from) return onItsWay.current.run;
    if (opts?.within && stateRef.current.feedGroupsOn && lastRead.current?.me === me && Date.now() - lastRead.current.at < opts.within) return Promise.resolve();
    const from = asks.groups.from;
    const run: Promise<void> = reload().then(() => { if (me) lastRead.current = { me, at: Date.now() }; }).finally(() => { if (onItsWay.current?.run === run) onItsWay.current = null; });
    if (me) onItsWay.current = { me, from, run };
    return run;
  }, [reload, stateRef]); // eslint-disable-line react-hooks/exhaustive-deps

  const stillInFeedGroup = useCallback(async (id: ID): Promise<boolean | null> => {
    const groups = await readGroups(true).catch(() => null);
    return groups ? groups.some((g) => g.id === id) : null;
  }, [readGroups]);

  /** Read alongside your groups; a database without invites yet keeps the chat-link invites. */
  async function readInvites() {
    const me = stateRef.current.currentUserId;
    if (!me || !live(me)) return;
    const n = (asks.invites.sent += 1);
    const got = await remote.myFeedGroupInvites().catch(() => null);
    if (!got || stateRef.current.currentUserId !== me || n < asks.invites.from || asks.out > 0) return;
    asks.invites.from = n;
    setState((prev) => ({ ...prev, feedGroupInvites: got.invites, feedGroupSentInvites: got.sent, feedGroupInvitesLive: got.live }));
  }

  /**
   * Runs a server call, turning its word into a sentence, then reads the groups again. That read is waited for only
   * where what it brings is not here yet (`wait`: a group just made or joined, its people). What the change did is
   * already on screen otherwise, and waiting for it kept the button busy for a second trip.
   */
  const run = useCallback(async <T,>(call: () => Promise<T>, wait: (out: T) => boolean = () => false): Promise<T> => {
    const before = { groups: asks.groups.from, invites: asks.invites.from };
    changed();
    const mine = { groups: asks.groups.from, invites: asks.invites.from };
    asks.out += 1;
    let got: T;
    try { got = await call(); } catch (e) {
      asks.out -= 1;
      // Nothing changed after all: an answer on its way counts again, and one let go meanwhile is asked for once more.
      if (asks.groups.from === mine.groups) asks.groups.from = before.groups;
      if (asks.invites.from === mine.invites) asks.invites.from = before.invites;
      void reload().catch(() => undefined);
      throw new Error(groupSentence(e instanceof Error ? e.message : ''));
    }
    asks.out -= 1;
    // (Once more: a read sent off while it was being done may have looked a moment too early.)
    changed();
    const read = reload().catch(() => undefined);
    if (wait(got)) await read;
    return got;
  }, [reload]); // eslint-disable-line react-hooks/exhaustive-deps
  // Asking to join a group and taking it straight back: one after the other, in the order tapped, so the last tap wins.
  const turns = useRef(new Map<ID, Promise<unknown>>());
  const inTurn = <T,>(id: ID, call: () => Promise<T>): Promise<T> => {
    const mine = (turns.current.get(id) ?? Promise.resolve()).catch(() => undefined).then(call);
    turns.current.set(id, mine);
    void mine.catch(() => undefined).then(() => { if (turns.current.get(id) === mine) turns.current.delete(id); });
    return mine;
  };

  const me = () => stateRef.current.currentUserId;
  const patchGroup = (id: ID, change: (g: FeedGroup) => FeedGroup | null) => setState((prev) => ({
    ...prev,
    feedGroups: prev.feedGroups.flatMap((g) => { if (g.id !== id) return [g]; const next = change(g); return next ? [next] : []; }),
  }));

  /**
   * A look onto the server: a photo still on this phone goes up first, into
   * the GROUP's folder (media/<group id>/, migration 73), never yours, so its
   * address never says who runs the group.
   */
  const saveLook = async (id: ID, look: GroupLook) => {
    let photoUrl = look.photoUrl;
    if (photoUrl && isLocalMedia(photoUrl)) photoUrl = await uploadMedia(id, photoUrl, 'photo', undefined, { smallFace: true });
    await remote.setFeedGroupLook(id, plainLook({ ...look, photoUrl }));
  };

  // A group whose start had no answer (the connection dropped) may have been made all the same: tried again with the same
  // words, it is looked for among yours before another is made. `had`: the groups you were in at the first try.
  const unsureStart = useRef<{ what: string; at: number; had: ID[] } | null>(null);
  const createFeedGroup = useCallback(async (input: { name: string; description: string; ask: boolean; discoverable?: boolean; look?: GroupLook }) => {
    const name = cutLetters(tidyGroupName(input.name), 40);
    const look = plainLook(input.look);
    if (!name) throw new Error(groupSentence('name_needed'));
    const you = me();
    if (!you) throw new Error('Log in to start a group.');
    if (!live(you)) {
      // The demo says what the server says.
      if (stateRef.current.feedGroups.length >= MAX_GROUPS) throw new Error(groupSentence('group_limit'));
      const id = demoId();
      haptics.commit();
      setState((prev) => ({ ...prev, feedGroups: [...prev.feedGroups, { id, name, description: cutLetters(input.description.trim(), 140) || undefined, ask: input.ask, discoverable: input.discoverable !== false, look: Object.keys(look).length ? look : undefined, createdAt: new Date().toISOString(), members: [{ id: you, admin: true }], requests: [] }] }));
      return id;
    }
    const id = await run(async () => {
      const discoverable = input.discoverable !== false;
      const colours = plainLook({ color: look.color, emoji: look.emoji });
      const what = JSON.stringify([you, name, input.description.trim(), input.ask, discoverable, colours]);
      const before = unsureStart.current?.what === what ? unsureStart.current : null;
      const first = before ?? { what, at: Date.now(), had: stateRef.current.feedGroups.map((g) => g.id) };
      let there: ID | undefined;
      if (before) {
        const mine = await remote.myFeedGroups();
        if (!mine) throw new Error('failed');
        // (An hour's room for a phone whose clock is off.)
        there = mine.groups.find((g) => g.name === name && !first.had.includes(g.id) && Date.parse(g.createdAt) > first.at - 3_600_000 && g.members.some((m) => m.id === you && m.admin))?.id;
      }
      unsureStart.current = null;
      let made: ID;
      let lookDone = false;
      try {
        // Everything but a photo in one go (migration 73): a group asked to be hidden is never listed.
        made = there ?? await remote.startFeedGroup({ name, description: cutLetters(input.description.trim(), 140), ask: input.ask, discoverable, look: colours });
        lookDone = true;
      } catch (e) {
        if (e instanceof Error && e.message === 'failed') unsureStart.current = first;
        if (!(e instanceof Error && e.message === 'not_ready')) throw e;
        // A database before 73: made as 67 makes it, then hidden (70). If hiding fails, it is said, not swallowed.
        made = await remote.createFeedGroup(name, cutLetters(input.description.trim(), 140), input.ask);
        if (!discoverable) {
          await remote.setFeedGroupDiscoverable(made, false).catch((err: unknown) => {
            if (err instanceof Error && err.message === 'not_ready') return;
            showToast({ title: 'The group shows in Find groups for now', body: 'Turn it off from Edit on the group’s page.', icon: 'eye-outline', long: true, href: popUp.group(made) });
            console.warn('[groups] not hidden', err);
          });
        }
      }
      // A photo goes up once the group, and so its folder, exists; a colour and emoji too on a database before 73.
      if (look.photoUrl || (!lookDone && Object.keys(colours).length)) {
        await saveLook(made, look).catch((e: unknown) => {
          if (e instanceof Error && e.message === 'not_ready') return;
          showToast({ title: look.photoUrl ? 'The group’s photo didn’t upload' : 'The group’s look didn’t save', body: 'Try again from Edit on the group’s page.', icon: 'image-outline', long: true, href: popUp.group(made) });
          console.warn('[groups] look not saved', e);
        });
      }
      return made;
    }, () => true);
    haptics.commit();
    return id;
  }, [stateRef, setState, live, run]); // eslint-disable-line react-hooks/exhaustive-deps

  const feedGroupCard = useCallback(async (id: ID): Promise<FeedGroupCard | null> => {
    const you = me();
    if (!you) return null;
    if (!live(you)) {
      const g = stateRef.current.feedGroups.find((x) => x.id === id) ?? demoGroup(id);
      if (!g) return null;
      const member = g.members.some((m) => m.id === you) && stateRef.current.feedGroups.some((x) => x.id === id);
      return { id: g.id, name: g.name, description: g.description, ask: g.ask, look: g.look, memberCount: g.members.length, member, requested: stateRef.current.feedGroupsAsked.some((a) => a.id === id) };
    }
    return remote.feedGroupCard(id);
  }, [stateRef, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const joinFeedGroup = useCallback(async (id: ID, known?: { name: string; ask: boolean; look?: GroupLook }) => {
    const you = me();
    if (!you) throw new Error('Log in to join a group.');
    if (!live(you)) {
      // The demo says what the server says.
      const g = demoGroup(id);
      if (!g) throw new Error(groupSentence('not_found'));
      if (stateRef.current.feedGroups.some((x) => x.id === id)) return 'already';
      if (stateRef.current.feedGroups.length >= MAX_GROUPS) throw new Error(groupSentence('group_limit'));
      if (g.ask) { setState((prev) => ({ ...prev, feedGroupsAsked: [...prev.feedGroupsAsked.filter((a) => a.id !== id), { id, name: g.name, look: g.look }] })); return 'requested'; }
      setState((prev) => ({ ...prev, feedGroups: [...prev.feedGroups, { ...g, members: [...g.members.filter((m) => m.id !== you), { id: you, admin: false }], requests: [] }] }));
      return 'joined';
    }
    // One that asks first: "Requested" on the tap, as Follow says it for a private account, and taken back if it is refused.
    const asks = !!known?.ask && !stateRef.current.feedGroupsAsked.some((a) => a.id === id) && !stateRef.current.feedGroups.some((g) => g.id === id);
    const unask = (prev: S): S => ({ ...prev, feedGroupsAsked: prev.feedGroupsAsked.filter((a) => a.id !== id) });
    if (asks) { haptics.commit(); setState((prev) => ({ ...unask(prev), feedGroupsAsked: [...unask(prev).feedGroupsAsked, { id, name: known!.name, look: known!.look }] })); }
    try {
      const how = await run(() => inTurn(id, () => remote.joinFeedGroup(id)), (it) => it !== 'requested' || !asks);
      if (!asks) haptics.commit();
      return how;
    } catch (e) {
      if (asks && me() === you) setState(unask);
      throw e;
    }
  }, [stateRef, setState, live, run]); // eslint-disable-line react-hooks/exhaustive-deps

  const groupInviteCode = useCallback(async (id: ID): Promise<string | null> => (live(me()) ? remote.groupInviteCode(id).catch(() => null) : DEMO_GROUP_CODE), [live]); // eslint-disable-line react-hooks/exhaustive-deps

  const discoverFeedGroups = useCallback(async (q: string): Promise<DiscoverGroup[] | null> => {
    const you = me();
    if (!you) return null;
    if (!live(you)) {
      const term = plain(q);
      const { feedGroups, feedGroupsAsked } = stateRef.current;
      return demoDiscoverGroups
        .filter((g) => holds(`${g.name} ${g.description ?? ''}`, term))
        .sort((a, b) => Number(b.near) - Number(a.near) || b.members.length - a.members.length)
        .map((g) => {
          const mine = feedGroups.find((x) => x.id === g.id);
          return { id: g.id, name: g.name, description: g.description, ask: g.ask, look: g.look, memberCount: mine?.members.length ?? g.members.length, member: !!mine, requested: feedGroupsAsked.some((a) => a.id === g.id), near: g.near };
        });
    }
    return remote.discoverGroups(q).catch(() => null);
  }, [stateRef, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const leaveFeedGroup = useCallback(async (id: ID) => {
    const you = me();
    if (!you) return;
    const was = stateRef.current;
    const at = was.feedGroups.findIndex((g) => g.id === id);
    const group = was.feedGroups[at];
    const asked = was.feedGroupsAsked.find((a) => a.id === id);
    // Its own chat goes with it (migration 273: the server takes you out of both).
    const chat = was.conversations.find((c) => c.feedGroupId === id);
    const itsMessages = chat ? was.messages.filter((m) => m.conversationId === chat.id) : [];
    const itsPosts = was.posts.filter((p) => p.groupId === id && p.authorId !== you);
    // Gone from the row at once; the server's answer follows.
    // Its posts go too (other than your own): they are only for its members.
    const without = (prev: S): S => ({
      ...prev,
      feedGroups: prev.feedGroups.filter((g) => g.id !== id),
      feedGroupsAsked: prev.feedGroupsAsked.filter((a) => a.id !== id),
      posts: prev.posts.filter((p) => p.groupId !== id || p.authorId === you),
      ...(chat ? { conversations: prev.conversations.filter((c) => c.id !== chat.id), messages: prev.messages.filter((m) => m.conversationId !== chat.id) } : {}),
    });
    setState(without);
    if (!live(you)) return;
    try {
      // Only a request is taken back, never a place in the group: they may have said yes while this page was open, and the
      // server's leave takes you out of either. (Looked up behind the tap, in its turn: the button has answered already.)
      const letIn = await run(() => inTurn(id, async () => {
        if (asked && !group && (await remote.myFeedGroups().catch(() => null))?.groups.some((g) => g.id === id)) return true;
        await remote.leaveFeedGroup(id);
        return false;
      }), (it) => it);
      if (letIn) {
        showToast({ title: `You’re in ${asked!.name}`, body: 'Your request was accepted a moment ago.', icon: 'people-outline' });
        return;
      }
      // Its week goes with it, read again now you are out (the pages showing it asked as you left, maybe too early).
      if (stateRef.current.practiceGroup && stateRef.current.practiceGroup !== 'off' && stateRef.current.practiceGroup.groupId === id) void loadPracticeGroup();
    } catch (e) {
      // It didn't go through: you are still in it (or still asking), so it goes back where it was. The error is the caller's to show.
      setState((prev) => {
        if (prev.currentUserId !== you) return prev;
        const feedGroups = [...prev.feedGroups];
        if (group && !feedGroups.some((g) => g.id === id)) feedGroups.splice(Math.min(at, feedGroups.length), 0, group);
        const have = new Set(prev.posts.map((p) => p.id));
        return {
          ...prev,
          feedGroups,
          feedGroupsAsked: asked && !prev.feedGroupsAsked.some((a) => a.id === id) ? [...prev.feedGroupsAsked, asked] : prev.feedGroupsAsked,
          posts: [...prev.posts, ...itsPosts.filter((p) => !have.has(p.id))],
          ...(chat && !prev.conversations.some((c) => c.id === chat.id) ? { conversations: [chat, ...prev.conversations], messages: [...prev.messages, ...itsMessages] } : {}),
        };
      });
      // Only its answer may have been lost: what the server says now settles it, and its posts go if you are out after all.
      void reload().then(() => setState((prev) => (prev.currentUserId === you && group && !prev.feedGroups.some((g) => g.id === id) ? without(prev) : prev))).catch(() => undefined);
      throw e;
    }
  }, [stateRef, setState, live, run, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const answerFeedGroupRequest = useCallback(async (id: ID, who: ID, accept: boolean): Promise<boolean> => {
    const you = me();
    if (!you) return true;
    if (!live(you)) {
      patchGroup(id, (g) => ({ ...g, requests: g.requests.filter((r) => r !== who), members: accept ? [...g.members, { id: who, admin: false }] : g.members }));
      return true;
    }
    const before = asks.seen;
    // Their row goes on the tap (and they are in, on a yes); refused, they are back where they were, still asking.
    const at = stateRef.current.feedGroups.find((g) => g.id === id)?.requests.indexOf(who) ?? -1;
    const wasIn = !!stateRef.current.feedGroups.find((g) => g.id === id)?.members.some((m) => m.id === who);
    patchGroup(id, (g) => ({ ...g, requests: g.requests.filter((r) => r !== who), members: accept && !g.members.some((m) => m.id === who) ? [...g.members, { id: who, admin: false }] : g.members }));
    try {
      await run(() => remote.answerFeedGroupRequest(id, who, accept), () => accept);
    } catch (e) {
      if (at >= 0 && me() === you) patchGroup(id, (g) => ({ ...g, requests: g.requests.includes(who) ? g.requests : [...g.requests.slice(0, at), who, ...g.requests.slice(at)], members: accept && !wasIn ? g.members.filter((m) => m.id !== who) : g.members }));
      void reload().catch(() => undefined);
      throw e;
    }
    // The server says nothing when there was no ask to say yes to (they took it back): the group as read since tells.
    const group = accept && asks.seen !== before ? asks.seen?.find((g) => g.id === id) : undefined;
    return !group || group.members.some((m) => m.id === who) || group.requests.includes(who);
  }, [stateRef, live, run, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const removeFeedGroupMember = useCallback(async (id: ID, who: ID) => {
    const you = me();
    if (!you) return;
    const members = stateRef.current.feedGroups.find((g) => g.id === id)?.members ?? [];
    const at = members.findIndex((m) => m.id === who);
    const member = members[at];
    patchGroup(id, (g) => ({ ...g, members: g.members.filter((m) => m.id !== who) }));
    if (!live(you)) return;
    try {
      await run(() => remote.removeFeedGroupMember(id, who));
    } catch (e) {
      // Still in the group: back on the list where they were, never looking removed when they aren't. Then what the server says.
      if (member && me() === you) patchGroup(id, (g) => (g.members.some((m) => m.id === who) ? g : { ...g, members: [...g.members.slice(0, at), member, ...g.members.slice(at)] }));
      void reload().catch(() => undefined);
      throw e;
    }
  }, [stateRef, live, run, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateFeedGroup = useCallback(async (id: ID, patch: { name: string; description: string; ask: boolean; discoverable?: boolean; look?: GroupLook }) => {
    const you = me();
    if (!you) return;
    const name = cutLetters(tidyGroupName(patch.name), 40);
    if (!name) throw new Error(groupSentence('name_needed'));
    // The group as the server last said it is: what a change is measured against.
    const before = stateRef.current.feedGroups.find((g) => g.id === id);
    const wasListed = before?.discoverable !== false;
    const listed = patch.discoverable ?? wasListed;
    const look = patch.look ? plainLook(patch.look) : before?.look;
    const lookChanged = !!patch.look && !sameLook(look, before?.look);
    patchGroup(id, (g) => ({ ...g, name, description: cutLetters(patch.description.trim(), 140) || undefined, ask: patch.ask, discoverable: listed, look: look && Object.keys(look).length ? look : undefined }));
    if (!live(you)) return;
    try {
      await run(async () => {
        // Turning asking off goes last, by itself: with practices in the group the server says no to that (289), but beside a
        // new name it would keep the name and leave asking on without a word, for the phone apps from before practices.
        // If either save fails, people still have to ask.
        if (before?.ask && !patch.ask) await remote.updateFeedGroup(id, name, patch.description.trim(), true);
        await remote.updateFeedGroup(id, name, patch.description.trim(), patch.ask);
        if (listed !== wasListed) await remote.setFeedGroupDiscoverable(id, listed);
        if (lookChanged) await saveLook(id, look ?? {});
      });
    } catch (e) {
      // Not saved (or only partly): the group goes back to how it was, then
      // to what the server now holds, so Try again sends whatever didn't stick.
      if (before) patchGroup(id, () => before);
      void reload().catch(() => undefined);
      throw e;
    }
  }, [live, run]); // eslint-disable-line react-hooks/exhaustive-deps

  // Whose posts came with a group's page while they were not on its list here, and when that was looked into.
  const unlisted = useRef(new Map<string, number>());
  const loadFeedGroupPosts = useCallback(async (id: ID, before?: string): Promise<string | null | 'failed'> => {
    const you = me();
    if (!you || !live(you, id)) return null;
    /** Posts just read, asked for at `at`, over the ones here. A copy from a read that set off later is newer, so it stays. */
    const lay = (got: { posts: Post[]; comments: Comment[] }, at: number, held: Held) => {
      const posts = got.posts.filter((p) => (readAt.current.get(p.id) ?? 0) <= at);
      const ids = new Set(posts.map((p) => p.id));
      for (const p of ids) readAt.current.set(p, at);
      const comments = got.comments.filter((c) => ids.has(c.postId));
      const touched = doing.current.touched(at);
      setState((prev) => (prev.currentUserId === you ? postsOver(prev, { posts, comments }, you, held, touched) : prev));
    };
    const at = Date.now();
    // What this phone held as the page was asked for, so anything done here while it loads is told apart (store/sinceLoad).
    const held = heldNow(stateRef.current, doing.current, new Map(), at);
    const got = await remote.fetchFeedGroupPosts(id, before).catch(() => null);
    if (stateRef.current.currentUserId !== you) return null;
    if (!got) return 'failed';
    lay(got, at, held);
    // Somebody whose posts came with it and who is not on the list here has joined since your groups were read: the feed goes
    // by that list (inGroupFeed), so their posts stayed out of sight (sweep Dec 29). Your groups are read once more for them,
    // and not again for the same person for ten minutes, whatever that read says: never round and round.
    const listedHere = stateRef.current.feedGroups.find((g) => g.id === id)?.members;
    const joined = listedHere ? [...new Set(got.posts.map((p) => p.authorId))].filter((who) => who !== you && !listedHere.some((m) => m.id === who)
      && at - (unlisted.current.get(`${you}:${id}:${who}`) ?? -Infinity) > 10 * 60_000) : [];
    for (const who of joined) unlisted.current.set(`${you}:${id}:${who}`, at);
    if (joined.length) void meet(joined).then(reload);
    // Others' posts here from the same stretch of the feed that the page does not have: deleted or put away since, or only
    // out of this group (whoever wrote it left). Asked for by id, and only what the server no longer has for you goes: a
    // page alone says too little to take a post off every other screen.
    const listed = new Set(got.posts.map((p) => p.id));
    const from = got.next ? Date.parse(got.next) : -Infinity;
    const to = before ? Date.parse(before) : Infinity;
    const group = stateRef.current.feedGroups.find((g) => g.id === id);
    const missing = stateRef.current.posts.filter((p) => {
      const made = Date.parse(p.createdAt);
      return p.authorId !== you && held.posts.has(p.id) && !listed.has(p.id) && made > from && made < to && inGroupFeed(p, id, group);
    }).map((p) => p.id).slice(0, 100);
    if (missing.length) void (async () => {
      const asked = Date.now();
      const then = heldNow(stateRef.current, doing.current, new Map(), asked);
      const there = await remote.fetchPostsById(missing).catch(() => null);
      if (!there || stateRef.current.currentUserId !== you) return;
      lay(there, asked, then);
      const still = new Set(there.posts.map((p) => p.id));
      const gone = new Set(missing.filter((p) => !still.has(p) && (readAt.current.get(p) ?? 0) <= asked));
      for (const p of gone) readAt.current.set(p, asked);
      if (gone.size) setState((prev) => (prev.currentUserId === you ? { ...prev, posts: prev.posts.filter((p) => !gone.has(p.id)), comments: prev.comments.filter((c) => !gone.has(c.postId)) } : prev));
      // Still up, only not in this group's feed: its people have changed, so they are read again.
      if (there.posts.some((p) => inGroupFeed(p, id, group))) void reload();
    })();
    return got.next;
  }, [stateRef, setState, live, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadFeedGroupInvites = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me) return;
    // The demo's are read with its groups.
    if (!live(me)) { if (stateRef.current.feedGroupsOn === null) await reload(); return; }
    await readInvites();
  }, [stateRef, live, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const inviteToFeedGroup = useCallback(async (id: ID, people: ID[]) => {
    const you = me();
    const wanted = [...new Set(people)].filter((p) => p !== you).slice(0, 20);
    if (!you || !wanted.length) return { ok: false, invited: [] as ID[] };
    // Everyone picked reads "Invited" from here: the server never says who it left out.
    const markSent = () => setState((prev) => ({
      ...prev,
      feedGroupSentInvites: { ...prev.feedGroupSentInvites, [id]: [...new Set([...(prev.feedGroupSentInvites[id] ?? []), ...wanted])] },
    }));
    if (!live(you)) {
      if (!stateRef.current.feedGroups.some((g) => g.id === id)) return { ok: false, invited: [] as ID[], error: groupSentence('not_member') };
      markSent();
      haptics.reward();
      return { ok: true, invited: wanted };
    }
    try {
      const invited = await remote.inviteToFeedGroup(id, wanted);
      asks.invites.from = asks.invites.sent + 1;
      markSent();
      haptics.reward();
      return { ok: true, invited };
    } catch (e) {
      haptics.reject();
      return { ok: false, invited: [] as ID[], error: groupSentence(e instanceof Error ? e.message : '') };
    }
  }, [stateRef, setState, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const answerFeedGroupInvite = useCallback(async (id: ID, accept: boolean): Promise<InviteAnswerResult> => {
    const you = me();
    if (!you) return { ok: false, word: 'failed', error: groupSentence('failed') };
    const inv = stateRef.current.feedGroupInvites.find((i) => i.groupId === id);
    // The invite gone from the list and its notification read, in one go.
    const settle = (prev: S): S => ({
      ...prev,
      feedGroupInvites: prev.feedGroupInvites.filter((i) => i.groupId !== id),
      notifications: prev.notifications.map((n) => (n.kind === 'group-invite' && n.targetId === id && !n.read ? { ...n, read: true } : n)),
    });
    if (!live(you)) {
      // The demo says what the server says.
      if (!inv) return { ok: false, word: 'not_found', error: INVITE_GONE };
      if (!accept) { setState(settle); return { ok: true, outcome: 'declined' }; }
      if (stateRef.current.feedGroups.some((g) => g.id === id)) { setState(settle); return { ok: true, outcome: 'already' }; }
      if (stateRef.current.feedGroups.length >= MAX_GROUPS) { haptics.reject(); return { ok: false, word: 'group_limit', error: groupSentence('group_limit') }; }
      // Anyone's invite lets you straight in, Ask to join or not (migration 182). The one
      // exception there, someone an admin took out, never comes up here: the demo removes nobody.
      const g = demoGroup(id);
      const base: FeedGroup = g ?? { id, name: inv.name, description: inv.description, ask: inv.ask, look: inv.look, createdAt: inv.createdAt, members: [], requests: [] };
      // The one who invited you is in it (the server only lets members invite).
      const members = [
        ...base.members.filter((m) => m.id !== you),
        ...(base.members.some((m) => m.id === inv.inviterId) ? [] : [{ id: inv.inviterId, admin: false }]),
        { id: you, admin: false },
      ];
      setState((prev) => ({ ...settle(prev), feedGroups: [...prev.feedGroups, { ...base, members, requests: [] }], feedGroupsAsked: prev.feedGroupsAsked.filter((a) => a.id !== id) }));
      haptics.commit();
      return { ok: true, outcome: 'joined' };
    }
    // Not now needs no answer: it is gone on the tap, and back where it was if that didn't go through.
    const at = stateRef.current.feedGroupInvites.findIndex((i) => i.groupId === id);
    const unread = new Set(stateRef.current.notifications.filter((n) => n.kind === 'group-invite' && n.targetId === id && !n.read).map((n) => n.id));
    asks.out += 1;
    if (!accept) setState(settle);
    try {
      const outcome = await remote.answerFeedGroupInvite(id, accept).finally(() => { asks.out -= 1; });
      changed();
      setState(settle);
      if (accept) haptics.commit();
      // Behind you: "You're in" is said on the yes itself. The group's page waits for its people by asking the same (loadFeedGroups).
      void reload().catch(() => undefined);
      return { ok: true, outcome };
    } catch (e) {
      // (What was read while it was on its way was let go.)
      void reload().catch(() => undefined);
      const word = e instanceof Error ? e.message : 'failed';
      // An invite that lapsed (the inviter left, say) leaves the list.
      if (word === 'not_found') { setState(settle); return { ok: false, word, error: INVITE_GONE }; }
      if (!accept && inv && me() === you) setState((prev) => (prev.feedGroupInvites.some((i) => i.groupId === id) ? prev : {
        ...prev,
        feedGroupInvites: [...prev.feedGroupInvites.slice(0, at), inv, ...prev.feedGroupInvites.slice(at)],
        notifications: prev.notifications.map((n) => (unread.has(n.id) ? { ...n, read: false } : n)),
      }));
      haptics.reject();
      return { ok: false, word, error: groupSentence(word) };
    }
  }, [stateRef, setState, live, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadPracticeGroup = useCallback(async (): Promise<boolean> => {
    const you = me();
    if (!you) return false;
    if (!live(you)) {
      setState((prev) => ({ ...prev, practiceGroup: demoPracticeGroup(you, prev.feedGroups, prev.sessions) }));
      return true;
    }
    try {
      const got = await remote.myPracticeGroup(weekKey());
      if (stateRef.current.currentUserId !== you) return false;
      setState((prev) => ({ ...prev, practiceGroup: got }));
      return true;
    } catch { return false; }
  }, [stateRef, setState, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadGroupHours = useCallback(async (): Promise<boolean> => {
    const you = me();
    if (!you) return false;
    if (!live(you)) {
      setState((prev) => ({ ...prev, groupHours: demoGroupHours(you, prev.feedGroups, prev.sessions) }));
      return true;
    }
    try {
      const got = await remote.groupHours(weekKey());
      if (stateRef.current.currentUserId !== you) return false;
      setState((prev) => ({ ...prev, groupHours: got }));
      return true;
    } catch { return false; }
  }, [stateRef, setState, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const setGroupHours = useCallback(async (id: ID, set: { on?: boolean; alerts?: boolean }): Promise<void> => {
    const you = me();
    if (!you) throw new Error('Log in first.');
    if (!live(you)) demoSetGroupHours(set);
    else {
      try { await remote.setGroupHours(id, set); } catch (e) {
        throw new Error(e instanceof Error && e.message === 'not_member' ? 'This isn’t your practice group anymore.' : 'That didn’t save. Check your connection and try again.');
      }
    }
    haptics.commit();
    await loadGroupHours();
  }, [live, loadGroupHours]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPracticeDays = useCallback(async (id: ID, days: number): Promise<'now' | 'next'> => {
    const you = me();
    if (!you) throw new Error('Log in to pick your days.');
    let when: 'now' | 'next';
    if (!live(you)) when = demoPickDays(id, days);
    else {
      try { when = await remote.setPracticeDays(id, weekKey(), days); } catch (e) {
        throw new Error(e instanceof Error && e.message === 'not_member' ? 'You’re not in this group anymore.' : groupSentence(e instanceof Error ? e.message : ''));
      }
    }
    haptics.commit();
    await loadPracticeGroup();
    return when;
  }, [live, loadPracticeGroup]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadPracticePlans = useCallback(async (id: ID): Promise<boolean> => {
    const you = me();
    if (!you) return false;
    const week = weekKey();
    if (!live(you)) { setState((prev) => ({ ...prev, practicePlans: { groupId: id, week, rows: demoPlans(you, id) } })); return true; }
    try {
      const got = await remote.practicePlans(id, week);
      if (stateRef.current.currentUserId !== you) return false;
      setState((prev) => ({ ...prev, practicePlans: got === 'off' ? 'off' : { groupId: id, week, rows: got.rows } }));
      return true;
    } catch { return false; }
  }, [stateRef, setState, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const everPlanned = useCallback(async (): Promise<boolean | 'off' | null> => {
    const you = me();
    if (!you) return null;
    if (!live(you)) return false;
    try { const got = await remote.practicePlans(null, weekKey()); return got === 'off' ? 'off' : got.planned; } catch { return null; }
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPracticePlan = useCallback(async (id: ID, days: number[]): Promise<'now' | 'next'> => {
    const you = me();
    if (!you) throw new Error('Log in to pick your days.');
    let when: 'now' | 'next';
    if (!live(you)) when = demoSetPlan(id, days);
    else {
      try { when = await remote.setPracticePlan(id, weekKey(), days); } catch (e) {
        throw new Error(e instanceof Error && e.message === 'not_member' ? 'You’re not in this group anymore.' : groupSentence(e instanceof Error ? e.message : ''));
      }
    }
    haptics.commit();
    await Promise.all([loadPracticeGroup(), loadPracticePlans(id)]);
    return when;
  }, [live, loadPracticeGroup, loadPracticePlans]); // eslint-disable-line react-hooks/exhaustive-deps

  const teamPractices = useTeamPractices(stateRef, setState, live);
  return useMemo(
    () => ({ ...teamPractices, loadPracticePlans, everPlanned, setPracticePlan, loadGroupHours, setGroupHours, loadPracticeGroup, setPracticeDays, loadFeedGroups, stillInFeedGroup, createFeedGroup, groupInviteCode, discoverFeedGroups, feedGroupCard, joinFeedGroup, leaveFeedGroup, answerFeedGroupRequest, removeFeedGroupMember, updateFeedGroup, loadFeedGroupPosts, loadFeedGroupInvites, inviteToFeedGroup, answerFeedGroupInvite }),
    [teamPractices, loadPracticePlans, everPlanned, setPracticePlan, loadGroupHours, setGroupHours, loadPracticeGroup, setPracticeDays, loadFeedGroups, stillInFeedGroup, createFeedGroup, groupInviteCode, discoverFeedGroups, feedGroupCard, joinFeedGroup, leaveFeedGroup, answerFeedGroupRequest, removeFeedGroupMember, updateFeedGroup, loadFeedGroupPosts, loadFeedGroupInvites, inviteToFeedGroup, answerFeedGroupInvite],
  );
}
