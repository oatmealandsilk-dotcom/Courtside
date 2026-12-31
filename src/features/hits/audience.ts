import type { HitAudience, HitRequest, ID } from '@/data/types';
import { clockShort } from '@/lib/format';
import { daysAhead } from './format';

/*
 * "Who sees it first" (migration 76), the app's side. The database decides
 * who is sent a hit; these say the same thing on the phone, so the demo
 * (which has no database) and a hit just posted (before the server has
 * answered) behave the way the server will, and the card can say when it
 * goes out to everyone.
 */

const HOUR = 3_600_000;

/**
 * The four answers on the hit form, in its order: the name its "Who sees it"
 * row and menu show, and the one line a screen reader hears with it.
 */
export const AUDIENCES: { value: HitAudience; title: string; line: string }[] = [
  { value: 'everyone', title: 'Everyone', line: 'Anyone sees it at its court, in Open hits and on the map.' },
  { value: 'save_spot', title: 'Save a spot', line: 'Everyone sees it. Spots for the people you invite are saved for 3 hours.' },
  { value: 'invite_first', title: 'Invite first', line: 'Your invites get first go, then it opens to everyone.' },
  { value: 'invite_only', title: 'Only people I invite', line: 'No one else sees it.' },
];

/**
 * "Everyone" for someone not known to be an adult: their hit reaches only
 * the friends who follow each other with them (hits/visible), so the card says that instead.
 */
export const HIT_FRIENDS = 'friends who follow you back';
export const EVERYONE_FRIENDS_LINE = 'Friends who follow you back see it.';
export const INVITE_FIRST_FRIENDS_LINE = `Your invites get first go, then it opens to ${HIT_FRIENDS}.`;

/** The button (and its question) that opens an invite-first hit before its time. */
export const openNowWords = (forFriends: boolean) => (forFriends ? 'Open to friends now' : 'Open to everyone now');

/** When an invite-first hit posted now opens to everyone: an hour from now, or three hours before it starts if that is sooner (the server's rule). */
export function opensAtFor(startsAt: string, now = Date.now()): string {
  return new Date(Math.min(now + HOUR, Date.parse(startsAt) - 3 * HOUR)).toISOString();
}

/**
 * Until when "Save a spot" keeps the invited players' spots, for a hit posted now: three hours, but free again an hour
 * before it starts, and always at least a quarter of an hour (the server's rule, migration 267).
 */
export function savedUntilFor(startsAt: string, now = Date.now()): string {
  return new Date(Math.min(now + 3 * HOUR, Math.max(Date.parse(startsAt) - HOUR, now + HOUR / 4))).toISOString();
}

/** The most players a hit can need besides whoever posts it: eight in all (Dec 28, owner: "up to 8", "So 8 total"; the database's own limit, migration 279). */
export const MAX_SPOTS = 7;

/** How many are in a hit, counting the people this account is not shown (hiddenJoins): what takes its spots. */
export const joinedCount = (hit: Pick<HitRequest, 'joinedIds' | 'hiddenJoins'>): number => hit.joinedIds.length + (hit.hiddenJoins ?? 0);

/** Over: an hour after its start nobody can join it any more (the server's rule, join_hit). */
export const hitPlayed = (hit: Pick<HitRequest, 'startsAt'>, now = Date.now()): boolean => Date.parse(hit.startsAt) < now - HOUR;

/** How many of a hit's free spots are being saved for invited players right now. */
export function savedSpots(hit: HitRequest, now = Date.now()): number {
  if (hit.audience !== 'save_spot' || !hit.savedUntil || Date.parse(hit.savedUntil) <= now) return 0;
  return Math.min(hit.savedFor ?? 0, Math.max(0, hit.spots - joinedCount(hit)));
}

/**
 * A hit for everyone whose saved spots have run out or been let go: the server saves spots once per hit and asks nobody
 * more after that (save_hit_spots, invite_to_hit). A group's own hit can always ask its people.
 */
export const invitesOver = (hit: HitRequest, now = Date.now()): boolean =>
  !hit.forGroup && (!!hit.savedBefore || (hit.audience === 'save_spot' && !!hit.savedUntil && Date.parse(hit.savedUntil) <= now));

/** How many spots this account could take, or for the poster, how many are not taken: a spot saved for someone else is not free to anyone else. */
export function spotsFor(hit: HitRequest, me: ID | null, now = Date.now()): number {
  const free = Math.max(0, hit.spots - joinedCount(hit));
  if (me && (hit.authorId === me || hit.invitedIds?.includes(me))) return free;
  return free - savedSpots(hit, now);
}

/** "2 spots left", "Spot saved" (none but the ones kept for invited players) or "Full". */
export function spotsWords(hit: HitRequest, me: ID | null, now = Date.now()): string {
  const left = spotsFor(hit, me, now);
  if (left > 0) return `${left} ${left === 1 ? 'spot' : 'spots'} left`;
  const saved = savedSpots(hit, now);
  return saved ? (saved === 1 ? 'Spot saved' : 'Spots saved') : 'Full';
}

/** Whether a hit is out for everyone: posted that way, opened by its poster, or invite-first past its time with a spot still free. */
export function isHitOpen(hit: HitRequest, now = Date.now()): boolean {
  if (!hit.audience || hit.audience === 'everyone' || hit.audience === 'save_spot') return true;
  if (hit.audience === 'invite_only') return false;
  return !!hit.opensAt && Date.parse(hit.opensAt) <= now && joinedCount(hit) < hit.spots;
}

/**
 * Whether a hit reaches you, as far as who-sees-it-first goes: it is open,
 * yours, you were invited or are in it. A hit for the poster's groups is
 * taken on trust: the server only sends it to people in one with them.
 */
export function hitReaches(hit: HitRequest, me: ID | null, now = Date.now()): boolean {
  if (isHitOpen(hit, now)) return true;
  if (!me) return false;
  return hit.authorId === me || !!hit.invitedIds?.includes(me) || hit.joinedIds.includes(me) || !!hit.includeGroups;
}

/** "5:30pm", or "tomorrow at 5:30pm", or "Sat at 5:30pm": when it opens, said from today. */
function opensWhen(at: string, now = new Date()): string {
  const d = new Date(at);
  const time = clockShort(d);
  // Calendar days, so a day the clocks change on never says "tomorrow" for tonight.
  const days = daysAhead(d, now);
  if (days <= 0) return `at ${time}`;
  if (days === 1) return `tomorrow at ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short' })} at ${time}`;
}

/**
 * The one line a hit that is not out for everyone (or that is saving a spot) carries, or null once it
 * is: for its poster, when it goes out ("Opens to everyone at 5:30pm");
 * for someone invited, that they were. `forFriends`: you are not known to be an adult, so your own opens to friends.
 */
export function audienceLine(hit: HitRequest, me: ID | null, forFriends = false, now = Date.now()): string | null {
  const saved = savedSpots(hit, now);
  if (saved) {
    const until = opensWhen(hit.savedUntil!, new Date(now)).replace(/^at /, '');
    const spots = saved === 1 ? '1 spot' : `${saved} spots`;
    if (me && hit.authorId === me) return `${spots} saved until ${until}`;
    if (me && hit.joinedIds.includes(me)) return null;
    if (me && hit.invitedIds?.includes(me)) return `${saved === 1 && (hit.savedFor ?? 0) > 1 ? 'A spot is saved for you and others' : 'A spot is saved for you'} until ${until}`;
    return `${spots} saved for an invited player until ${until}`.replace(/^(\d+ spots) saved for an invited player/, '$1 saved for invited players');
  }
  if (isHitOpen(hit, now)) return null;
  const mine = !!me && hit.authorId === me;
  if (hit.audience === 'invite_only') return mine ? 'Only the people you invited can see it' : 'Invite only';
  const full = joinedCount(hit) >= hit.spots;
  const when = hit.opensAt ? opensWhen(hit.opensAt, new Date(now)) : null;
  if (mine) {
    if (!when) return 'Invite first';
    if (Date.parse(hit.opensAt!) > now) return full ? `Full · stays with your invites` : forFriends ? `Opens ${when} to ${HIT_FRIENDS}` : `Opens to everyone ${when}`;
    return 'Full · stays with your invites';
  }
  const invited = !!me && !!hit.invitedIds?.includes(me);
  const lead = invited ? 'You’re invited' : 'Invite first';
  return when && Date.parse(hit.opensAt!) > now ? `${lead} · opens to everyone ${when}` : lead;
}
