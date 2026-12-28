import type { Conversation, FeedGroup, HitRequest, ID, SessionTag, User } from '@/data/types';
import { daysAhead } from '@/features/hits/format';
import { isOpenToHit } from '@/features/players/openToHit';

/*
 * Who to offer when you invite people to a hit (Dec 28, owner: "to invite ppl it seems kinda hard to find ppl"): the
 * people you play with, the last played first, then the rest you follow, the ones you talk to most first. Worked out
 * only from what this phone already holds; nothing more is asked of the server.
 */

export interface InviteChoice { user: User; /** Why they are offered: "Up to hit today", "You played Saturday". None: nothing to say. */ why: string | null; up: boolean }

/** "today", "yesterday", "Saturday", "last week", "Dec 3": a day gone by. */
export function dayGone(d: Date, now = new Date()): string {
  const ago = -daysAhead(d, now);
  if (ago <= 0) return 'today';
  if (ago === 1) return 'yesterday';
  if (ago < 7) return d.toLocaleDateString([], { weekday: 'long' });
  if (ago < 14) return 'last week';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** When you last played with each person: sessions one of you tagged the other in (accepted), and hits you were both in. */
export function lastPlayed({ me, sessionTags, hitRequests, now = Date.now() }: { me: ID; sessionTags: SessionTag[]; hitRequests: HitRequest[]; now?: number }): Map<ID, number> {
  const at = new Map<ID, number>();
  const note = (id: ID, when: number) => { if (id !== me && Number.isFinite(when) && when <= now && when > (at.get(id) ?? 0)) at.set(id, when); };
  for (const t of sessionTags) {
    if (t.status !== 'accepted' || t.dropped) continue;
    // The tag's own calendar day, read as this phone's midnight (never UTC's, which can be the day before).
    note(t.taggerId === me ? t.taggedId : t.taggerId, Date.parse(`${t.day}T00:00:00`));
  }
  for (const h of hitRequests) {
    const people = [h.authorId, ...h.joinedIds];
    if (h.cancelled || !people.includes(me)) continue;
    people.forEach((id) => note(id, Date.parse(h.startsAt)));
  }
  return at;
}

export function inviteChoices({ me, users, followingIds, findable, conversations, sessionTags, hitRequests, first, today }: {
  me: ID | null; users: User[]; followingIds: ID[]; /** People search's own rule (useFindable): nobody blocked either way, nor suspended. */ findable: (u: User | undefined) => u is User; conversations: Conversation[]; sessionTags: SessionTag[]; hitRequests: HitRequest[];
  /** Asked by name before the sheet opened ("Ask Sam to hit"): always first. */
  first: ID[];
  /** The hit is today, so those up to hit today come before the rest. */
  today: boolean;
}): { playWith: InviteChoice[]; following: InviteChoice[]; likely: InviteChoice[] } {
  if (!me) return { playWith: [], following: [], likely: [] };
  const byId = new Map(users.map((u) => [u.id, u]));
  const played = lastPlayed({ me, sessionTags, hitRequests });
  const recent = [...conversations].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).flatMap((c) => c.participantIds);
  const talked = (id: ID) => { const i = recent.indexOf(id); return i < 0 ? 9999 : i; };
  const choice = (id: ID): InviteChoice[] => {
    const user = byId.get(id);
    if (!findable(user)) return [];
    const up = isOpenToHit(user);
    const last = played.get(id);
    return [{ user, up, why: up ? 'Up to hit today' : last ? `You played ${dayGone(new Date(last))}` : null }];
  };
  const firstAt = (c: InviteChoice) => { const i = first.indexOf(c.user.id); return i < 0 ? 999 : i; };
  const order = (a: InviteChoice, b: InviteChoice) => firstAt(a) - firstAt(b)
    || (today ? Number(b.up) - Number(a.up) : 0)
    || (played.get(b.user.id) ?? 0) - (played.get(a.user.id) ?? 0)
    || talked(a.user.id) - talked(b.user.id) || Number(b.up) - Number(a.up) || a.user.name.localeCompare(b.user.name);
  const playWith = [...played.keys()].flatMap(choice).sort(order);
  const following = Array.from(new Set([...first, ...followingIds])).filter((id) => !played.has(id)).flatMap(choice).sort(order);
  return { playWith, following, likely: [...playWith, ...following].sort(order) };
}

/** The people of a group to invite: everyone in it you can see but you. */
export const groupPeople = (g: FeedGroup, me: ID | null, hidden: Set<ID>): ID[] => g.members.map((m) => m.id).filter((id) => id !== me && !hidden.has(id));
