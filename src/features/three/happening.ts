import { useMemo } from 'react';

import { useToday } from '@/components/tennis/month/useDays';
import type { HitRequest, ID, Post, Question, User } from '@/data/types';
import { hasSessionStats } from '@/features/activity/format';
import { unfinishedClip } from '@/features/activity/feedLooks/galleryPosts';
import { hitWhenHere } from '@/features/hits/courtClock';
import { FORMAT_LABEL } from '@/features/hits/format';
import { canSeeHitAt, openHits } from '@/features/hits/visible';
import { useFindable } from '@/features/people/findable';
import { isClip, isPublicPost } from '@/features/places/playedToday';
import { duration } from '@/lib/format';
import { useApp, useReach } from '@/store/AppContext';

/*
 * What is going on in CourtSide, for the page that waits on friends (Dec 25, owner: "live notifications of what’s
 * happening and who posted so I feel like I live missing out"; "Just activities from the day or if there are not enough
 * right now from the week").
 *
 * Every line is something a player really did, with its real time. Whose may show: a public account the server says is
 * open to you (a known adult, or someone who follows you: the teen rule, as in features/activity/nearYou), nobody you
 * blocked or muted, nothing private, group-only, held back or taken down. No line says where: no court, no town, nor a
 * post's own words, which may name one. Nor the time of day a session was played: a post never carries that (SessionDetail.day).
 */

export interface Happening { id: string; who: User; did: string; more?: string; at: string }

/** Fewer than this many today, and the whole week shows instead. */
const ENOUGH = 4;
/** At most this many go round. */
const MOST = 20;
/** At most this many people the server is asked about (nearYou's own limit: the answers count toward a day's allowance). */
const ASK_AT_MOST = 24;
const WEEK_MS = 7 * 86_400_000;

const first = (u: User) => u.name.trim().split(/\s+/)[0] || `@${u.handle}`;
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

function postLine(p: Post, companions: string[]): Pick<Happening, 'did' | 'more'> {
  const s = p.session;
  if (s && hasSessionStats(s)) {
    const did = s.kind === 'match' ? (s.won === true ? 'won a match' : 'played a match') : s.kind === 'fitness' ? 'logged a workout' : s.kind === 'drills' ? 'logged drills' : 'logged a practice';
    return { did, more: [s.minutes > 0 ? duration(s.minutes) : '', companions.length ? `with ${companions.join(' and ')}` : ''].filter(Boolean).join(' · ') || undefined };
  }
  return { did: isClip(p) ? 'posted a clip' : p.imageUrl ? 'posted a photo' : 'posted something new' };
}

/** What happened today, newest first, or over the past week when today has too little. */
export function useHappening(): { items: Happening[]; span: 'today' | 'week' } {
  const { posts, questions, hitRequests, users, blockedIds, mutedIds, followingIds, currentUserId, seeing, openness, agesOnProfiles, actions } = useApp();
  useReach();
  const { findable } = useFindable();
  // At midnight what happened today begins again.
  const today = useToday();
  return useMemo(() => {
    const now = Date.now();
    const midnight = new Date(now).setHours(0, 0, 0, 0);
    const byId = new Map(users.map((u) => [u.id, u]));
    const muted = new Set(mutedIds);
    const recent = (iso: string) => { const t = Date.parse(iso); return t > now - WEEK_MS && t <= now; };

    const found: { id: string; by: ID; at: string; post?: Post; question?: Question; hit?: HitRequest }[] = [
      ...posts.filter((p) => recent(p.createdAt) && isPublicPost(p, byId.get(p.authorId), currentUserId) && !unfinishedClip(p, currentUserId))
        .map((post) => ({ id: `p:${post.id}`, by: post.authorId, at: post.createdAt, post })),
      // A thread brought in from another site is not a player here asking.
      ...questions.filter((q) => recent(q.createdAt) && !q.source && !q.removed).map((question) => ({ id: `q:${question.id}`, by: question.authorId, at: question.createdAt, question })),
      ...openHits(hitRequests, { blockedIds, mutedIds }).filter((h) => recent(h.createdAt) && canSeeHitAt(h, { usersById: byId, followingIds, currentUserId, seeing }))
        .map((hit) => ({ id: `h:${hit.id}`, by: hit.authorId, at: hit.createdAt, hit })),
    ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

    // Newest first, so those you would see first are asked about first. Only a plain yes shows someone.
    const answers = new Map<ID, boolean>();
    const open = (id: ID): boolean => {
      const had = answers.get(id);
      if (had !== undefined) return had;
      const u = byId.get(id);
      let yes = false;
      if (findable(u) && !u.isPrivate && !muted.has(id) && answers.size < ASK_AT_MOST) {
        const told = openness[id];
        yes = actions.canAddToGroup(id) && (!told || told.chat === true);
      }
      answers.set(id, yes);
      return yes;
    };

    const items: Happening[] = [];
    for (const f of found) {
      if (items.length >= MOST) break;
      const who = open(f.by) ? byId.get(f.by) : undefined;
      if (!who) continue;
      const line = f.post ? postLine(f.post, (f.post.session?.with ?? []).map((w) => w.id).filter((id) => id !== f.by && open(id)).slice(0, 2).map((id) => first(byId.get(id)!)))
        : f.question ? { did: 'started a thread', more: oneLine(f.question.title) }
        : { did: 'is looking for a hit', more: `${FORMAT_LABEL[f.hit!.format]} · ${hitWhenHere(f.hit!)}` };
      items.push({ id: f.id, who, at: f.at, ...line });
    }
    const fresh = items.filter((i) => Date.parse(i.at) >= midnight);
    return fresh.length >= ENOUGH ? { items: fresh, span: 'today' as const } : { items, span: 'week' as const };
    // agesOnProfiles: canAddToGroup reads it. today: the clock moved on.
  }, [posts, questions, hitRequests, users, blockedIds, mutedIds, followingIds, currentUserId, seeing, openness, agesOnProfiles, actions, findable, today]);
}
