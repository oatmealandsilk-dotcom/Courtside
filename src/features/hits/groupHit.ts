import type { FeedGroup, HitRequest, ID } from '@/data/types';

/*
 * A hit everyone can see and only one group can join (migration 280; Dec 28, owner: "I also don't wanna open up to other
 * people but I want other people to see it ... only people in this group can join"). It is out for everyone, with who is
 * going; "I'm in" is for the group. Someone else gets "Join group" there instead. The server has the last word (guard_hit_join).
 */

/**
 * Whether you are in the group a hit is for: your own groups say so first (joined a moment ago), then the server's word
 * with the hit. Undefined: not known (its group could not be read), so I'm in stays and the server answers.
 */
function inItsGroup(hit: HitRequest, groups: Pick<FeedGroup, 'id'>[]): boolean | undefined {
  const g = hit.forGroup;
  if (!g) return true;
  return g.id && groups.some((x) => x.id === g.id) ? true : g.member;
}

/** Not yours to join: it is for a group you are not in (never your own hit, nor one you are in already). */
export const groupBars = (hit: HitRequest, me: ID | null | undefined, groups: Pick<FeedGroup, 'id'>[]): boolean =>
  !!hit.forGroup && hit.authorId !== me && !(me && hit.joinedIds.includes(me)) && inItsGroup(hit, groups) === false;

/** "Only Wakefield crew can join". A group kept out of Find groups is not named to people outside it. */
export const groupLine = (hit: HitRequest): string | null =>
  (!hit.forGroup ? null : hit.forGroup.name ? `Only ${hit.forGroup.name} can join` : 'Only their group can join');

/**
 * What to offer someone the group bars: its page, to join it first. Null: the group isn't named to you, so there is no way
 * in to offer. `asked`: the groups you have asked to join, once your groups are read (null before). They say it first, as
 * what came with the hit is from before you asked, or took it back (sweep Dec 29: it still said "Join group").
 */
export const groupWayIn = (hit: HitRequest, asked: { id: ID }[] | null): { label: string; href: `/g/${string}` } | null => {
  const g = hit.forGroup;
  if (!g?.id) return null;
  const waiting = asked ? asked.some((x) => x.id === g.id) : g.requested;
  return { label: waiting ? 'Asked to join' : 'Join group', href: `/g/${g.id}` };
};
