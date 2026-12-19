import type { PlayerProfile, Post, TaggedCourt, User } from '@/data/types';
import { KIND_LABEL } from '@/features/activity/format';
import { scoreText } from '@/features/activity/score';
import { whenWord } from '@/features/players/makeover/facts';
import { isOfficial } from '@/features/players/official';
import { claimWord, needsProof, ratingHidden } from '@/features/players/ratingProof';
import { ratingText, shortLength } from '@/features/players/tennisProfile';
import { localDay } from '@/features/practice/stats';

/*
 * What the redrawn Tennis profile says, worked out from what the app already has for a player (features/players/page/
 * tennisPageLook). Nothing here is made up: a part with nothing behind it says nothing.
 */

/** Their rating as the page shows it, or null when there is none to show (none set, waiting for its check, official). */
export function shownRating(user: User, mine: boolean): { figure: string; system: string; mark: string; verified: boolean } | null {
  const p = user.profile;
  if (isOfficial(user.id) || !(p.rating > 0)) return null;
  // Someone else's, waiting for its check: no number anywhere (migration 241).
  if (!mine && ratingHidden(p)) return null;
  // Your own open check says where it stands ("Checking", "Needs link"); a number above the line that shows without
  // one has been checked by an admin against the player's own UTR or USTA page.
  const mark = mine ? claimWord(p) : '';
  const verified = !mark && needsProof(p.skillSystem, p.rating) && !ratingHidden(p);
  return { figure: ratingText(p), system: p.skillSystem, mark, verified };
}

/** Their own posts that carry a session (a hit's or a match's numbers, or a session logged with it), newest first. */
export function sessionPosts(posts: Post[], userId: string): Post[] {
  return posts
    .filter((p) => p.authorId === userId && !p.archived && !p.groupId && !p.removed && !!p.session)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** The picture a post shows on a tile: its cover, else its photo. */
export const coverOf = (p: Post): string | undefined => p.thumbnailUrl || p.imageUrl || undefined;

/** A session post in words for its tile: "Won", "6–3 7–5", "Yesterday · 1h 28m", where. */
export function postWords(p: Post): { result: string; won?: boolean; score: string; when: string; place: string } {
  const s = p.session!;
  const match = s.kind === 'match' && typeof s.won === 'boolean';
  const result = match ? (s.won ? 'Won' : 'Lost') : s.kind ? (s.kind === 'fitness' ? 'Workout' : KIND_LABEL[s.kind]) : s.focus.split(' · ')[0] || 'Session';
  const day = s.day ?? localDay(new Date(p.createdAt));
  return {
    result,
    won: match ? s.won : undefined,
    score: s.sets?.length ? scoreText(s.sets) : '',
    when: [whenWord(day), s.minutes ? shortLength(s.minutes) : ''].filter(Boolean).join(' · '),
    place: (p.court?.name || p.location || '').split(',')[0].trim(),
  };
}

/** The court they tag most on their posts (twice or more), with its map id: where they usually play. */
export function usualCourt(posts: Post[], userId: string): TaggedCourt | null {
  const counts = new Map<string, { court: TaggedCourt; n: number }>();
  for (const p of posts) {
    if (p.authorId !== userId || p.archived || p.groupId || !p.court?.id) continue;
    counts.set(p.court.id, { court: p.court, n: (counts.get(p.court.id)?.n ?? 0) + 1 });
  }
  const best = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  return best && best.n >= 2 ? best.court : null;
}

/** The bag, as they wrote it: each part only when filled in. */
export function bagRows(g: PlayerProfile['gear']): { key: string; name: string; value: string }[] {
  if (!g) return [];
  const tension = g.tension ? (/^\d+(\.\d+)?$/.test(g.tension.trim()) ? `${g.tension.trim()} lbs` : g.tension.trim()) : '';
  return [
    g.racket?.trim() ? { key: 'racket', name: 'Racket', value: g.racket.trim() } : null,
    g.strings?.trim() || tension ? { key: 'strings', name: 'Strings', value: g.strings?.trim() ? [g.strings.trim(), tension].filter(Boolean).join(', ') : `Strung at ${tension}` } : null,
    g.shoes?.trim() ? { key: 'shoes', name: 'Shoes', value: g.shoes.trim() } : null,
  ].filter((r): r is { key: string; name: string; value: string } => !!r);
}
