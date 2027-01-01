import type { HitRequest, ID, SurfacePreference, User } from '@/data/types';
import { joinedCount, spotsFor } from './audience';

/** One place on a hit's court (HitStage): a player, someone in it who isn't shown to you, or an open spot. */
export interface Seat { user?: User; name?: string; kind?: 'taken' | 'open'; /** Yours: your face, or the spot that could be. */ mine?: boolean }

/** Which court photo stands for a surface as the map writes it ("clay", "artificial_turf"…): hard unless it says otherwise. */
export const courtKind = (surface?: string): SurfacePreference => (/clay/i.test(surface ?? '') ? 'clay' : /grass|turf/i.test(surface ?? '') ? 'grass' : 'hard');

/**
 * Who stands where: whoever posted it across the net, you (or the spot that could be yours) on the near side, first. `hidden`:
 * people blocked either way, counted but never named. Eight at most, as a hit is.
 */
export function seatsOf(hit: HitRequest, people: { get(id: ID): User | undefined }, me: ID | null, hidden: ID[]): { far: Seat[]; near: Seat[] } {
  const face = (id: ID): Seat => {
    const user = hidden.includes(id) ? undefined : people.get(id);
    return user ? { user, name: id === me ? 'You' : user.name.split(' ')[0], mine: id === me } : { kind: 'taken' };
  };
  const inIt = !!me && hit.joinedIds.includes(me);
  const others = [face(hit.authorId), ...hit.joinedIds.filter((id) => id !== me).map(face), ...Array.from({ length: hit.hiddenJoins ?? 0 }, (): Seat => ({ kind: 'taken' }))];
  const free = Math.max(0, hit.spots - joinedCount(hit));
  const canJoin = spotsFor(hit, me) > 0;
  const you: Seat[] = inIt ? [face(me!)] : canJoin ? [{ kind: 'open', mine: true }] : [];
  const open = Array.from({ length: Math.max(0, free - (!inIt && canJoin ? 1 : 0)) }, (): Seat => ({ kind: 'open' }));
  const total = others.length + you.length + open.length;
  const far = Math.ceil(total / 2);
  // The near side fills after the far one, behind you.
  const rest = [...others, ...open];
  return { far: rest.slice(0, far), near: [...you, ...rest.slice(far)] };
}

/** What the page says it is: who needs whom. */
export function needWords(hit: HitRequest, first: string | undefined, me: ID | null): string {
  if (me && hit.joinedIds.includes(me)) return 'You’re in';
  if (hit.title) return hit.title;
  const left = spotsFor(hit, me);
  if (left <= 0) return joinedCount(hit) < hit.spots ? 'This spot is saved' : 'This one’s full';
  if (hit.format === 'doubles') return left === 1 ? 'One more for doubles' : `${left} more for doubles`;
  if (left > 1) return first ? `${first} needs ${left} more` : `${left} spots open`;
  return !first ? 'One spot open' : hit.format === 'hit' ? `${first} wants to hit` : `${first} needs a partner`;
}
