import { useCallback, useEffect, useMemo, useRef } from 'react';
import { router } from 'expo-router';

import type { HitRequest, ID, Message, User } from '@/data/types';
import { joinedCount } from '@/features/hits/audience';
import { notKnownAdult } from '@/features/players/age';
import { playHereParams } from '@/features/players/courtLink';
import { friendUpEnds } from '@/features/players/friendUp';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';

/**
 * A tap on a player who is free (Dec 17, owner, on the Open to hit row: "If someone is free to hit and you tap them I
 * feel like it should do smth", then: "maybe if you tap their thing it takes you to a screen where you can send details
 * kinda like how we arlead scheudl e ahit somewhere and htey it sends that chat to them and they can accept edecpine or
 * jsut chat about it").
 *
 * A ringed face in Open to hit opens the Schedule a hit sheet already made out to them: "Ask Sam to hit", Only people I
 * invite with Sam ticked, today inside the time they are free when an hour's hit still fits there (else the sheet's own
 * next free evening), at the court a friend is checked in at (else your court, as the sheet picks). Sending it is the
 * ordinary hit invite (migration 76): the hit's card goes into your chat with them, where they answer it with I'm in or
 * Can't make it on the card (HitInviteCard), or just write back. Only someone you may message, and for a teen only a
 * friend you follow each other with; anyone else opens their profile, as a tap always did. The server holds every rule
 * again (invite_to_hit: never someone blocked either way, never a teen you don't follow both ways).
 *
 * FREE_TAP_FOR: 'admins' first (the owner's phone), then 'everyone'. Off for you, every tap is as before (a free
 * player's face opens their profile) and a hit invite in a chat is the plain "Looking for a hit" card.
 */
export const FREE_TAP_FOR = 'admins' as 'admins' | 'everyone';

/** Whether this account gets the free-player tap and the invite card's answers. */
export function useFreeTapOn(): boolean {
  const { currentUser } = useApp();
  return FREE_TAP_FOR === 'everyone' || !!currentUser?.isAdmin;
}

/** The words a "Can't make it" on an invite card sends, as a reply to the card: the chat's own way of saying no. */
export const DECLINE_WORDS = 'Can’t make it';

/** A reply that says no: the card's own words, or the same typed by hand (a plain ' for the ’, any case, a full stop). */
const saysDecline = (body: string) => body.trim().replace(/'/g, '’').replace(/[.!]+$/, '').toLowerCase() === DECLINE_WORDS.toLowerCase();

/** A face in Open to hit, as the row hands it over (UpToday's Up). */
export interface FreeFace { user: User; until?: string }

/**
 * The tap on a free player's face, for the Open to hit row, or undefined while the switch is off for you (the row then
 * keeps its own tap). It reads the app as it is at the tap, so the row's faces never draw again for it. While the row
 * is up it asks the server about anyone it has not yet said you may message (canMessage asks), so a tap rarely waits.
 */
export function useFreePlayerTap(people: FreeFace[]): ((p: FreeFace) => void) | undefined {
  const on = useFreeTapOn();
  const { currentUser, actions, followingIds, followEdges, lastSeen, blockedIds, blockedMeIds } = useApp();
  const latest = useRef({ currentUser, actions, followingIds, followEdges, lastSeen, blockedIds, blockedMeIds });
  latest.current = { currentUser, actions, followingIds, followEdges, lastSeen, blockedIds, blockedMeIds };
  const ids = useMemo(() => people.map((p) => p.user.id).join(','), [people]);
  useEffect(() => {
    if (!on || !ids) return;
    for (const id of ids.split(',')) latest.current.actions.canMessage(id);
  }, [on, ids]);
  const asking = useRef(false);
  const tap = useCallback(async (p: FreeFace) => {
    const s = latest.current;
    const me = s.currentUser;
    const id = p.user.id;
    const profile = () => router.push(`/user/${id}`);
    if (!me || id === me.id || s.blockedIds.includes(id) || s.blockedMeIds.includes(id)) { profile(); return; }
    // A teen (or someone whose age we don't know) asks only a friend they follow each other with.
    const mutual = s.followingIds.includes(id) && (!!s.lastSeen[id]?.mutual || s.followEdges.some((e) => e.followerId === id && e.followingId === me.id));
    if (notKnownAdult(me) && !mutual) { profile(); return; }
    if (!s.actions.canMessage(id)) {
      // Not known yet: the server's answer first (a moment), the profile when it says no.
      if (asking.current) return;
      asking.current = true;
      try {
        if (await s.actions.messageLock(id)) { profile(); return; }
      } finally {
        asking.current = false;
      }
    }
    haptics.tap();
    const row = s.lastSeen[id];
    const until = p.until ?? (row ? friendUpEnds(row) : null) ?? undefined;
    // A friend checked in at a court: that court (they are there, near you both). Anyone else: the sheet picks your court.
    const court = row?.place === 'court' && row.courtName ? { id: row.courtId, name: row.courtName, lat: row.lat, lng: row.lng } : null;
    router.push({ pathname: '/hit-request/new', params: { ask: id, audience: 'invite_only', ...(until ? { free: until } : {}), ...(court ? playHereParams(court) : {}) } });
  }, []);
  return on ? tap : undefined;
}

/** Look 1's day: a start every 15 minutes from 6am to 10pm (app/hit-request/new.tsx), in minutes after midnight. */
const FIRST_MIN = 6 * 60;
const LAST_MIN = 22 * 60;
/** Time to get to the court: the soonest start offered. */
const LEAD_MS = 60 * 60_000;
/** A hit's hour: it should end by the time they're free till. */
const HIT_MS = 60 * 60_000;

/**
 * Today's start for a hit with someone free until `until`: your usual time of day (`usual`, minutes after midnight)
 * when it fits, else the soonest half hour that does. It fits when it is at least an hour away, an hour's hit ends by
 * `until`, and it is on the sheet's wheel (6am to 10pm). Null when nothing today fits: the sheet guesses as it always does.
 */
export function freeSlot(until: string | undefined, usual: number, now = Date.now()): number | null {
  const end = until ? Date.parse(until) : NaN;
  if (!Number.isFinite(end)) return null;
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const at = (m: number) => day.getTime() + m * 60_000;
  const fits = (m: number) => m >= FIRST_MIN && m <= LAST_MIN && at(m) >= now + LEAD_MS && at(m) + HIT_MS <= end;
  const u = Math.round(usual / 15) * 15;
  if (fits(u)) return u;
  for (let m = FIRST_MIN; m <= LAST_MIN; m += 30) if (fits(m)) return m;
  return null;
}

/** Where a hit invite in a one-to-one chat stands, for the card. */
export type InviteState = 'ask' | 'in' | 'declined' | 'full' | 'waiting' | 'over';

/**
 * A hit's card in a one-to-one chat, when it is an invite between the two of you: theirs to you (`theirs`), or yours
 * to them (`mine`); null for any other hit (one for everyone, a group's). `other`: the other person in the chat.
 */
export function inviteSide(hit: HitRequest, message: Message, me: ID | null, other: ID | null): 'mine' | 'theirs' | null {
  if (!me || !other || !hit.audience || hit.audience === 'everyone' || hit.cancelled || message.senderId !== hit.authorId) return null;
  if (hit.authorId === me) return (hit.invitedIds ?? []).includes(other) ? 'mine' : null;
  if (hit.authorId === other) return (hit.invitedIds ?? []).includes(me) ? 'theirs' : null;
  return null;
}

/**
 * Where the invite stands for the invited player (`invitee`): in (they said I'm in, and are still in), declined (their
 * "Can't make it" reply to the card, and not in since), full (someone else took the spot), over (it has started), or
 * open: 'ask' for them, 'waiting' for the poster.
 */
export function inviteState(hit: HitRequest, card: Message, invitee: ID, chat: Message[], viewerIsInvitee: boolean, now = Date.now()): InviteState {
  if (hit.joinedIds.includes(invitee)) return 'in';
  if (chat.some((m) => m.senderId === invitee && m.replyToId === card.id && saysDecline(m.body))) return 'declined';
  if (Date.parse(hit.startsAt) <= now) return 'over';
  if (hit.spots - joinedCount(hit) <= 0) return 'full';
  return viewerIsInvitee ? 'ask' : 'waiting';
}
