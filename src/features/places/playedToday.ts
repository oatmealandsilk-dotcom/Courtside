import type { CourtToday, ID, Post, User } from '@/data/types';
import { demotedPosts } from '@/features/feed/demoted';
import { colors, pageIsDark } from '@/theme';
import { isoOrder } from '@/lib/isoOrder';

/*
 * Played here today (Oct 29, owner: "Played here today glow looks good, maybe if someone taps the played here
 * today court. It will show a video from that day if someone posted").
 *
 * Why: a court only lights up live (lightUp) for strangers once two or more adults are there, so someone
 * playing with a friend who is not on CourtSide never lights a court. What they post afterwards still says
 * the court was played on today.
 *
 * On the full map, a court with something PUBLIC there today, in your own day (from your midnight): a post
 * tagged at that court (a clip, a photo, a session someone posted) or an open hit there that everyone may
 * see and that has started today (one later today is not "played" yet; it shows as its own hit tag), wears a soft glow (markers.ts courtPinHtml `today`) in the palette's warm
 * gold (colors.sun), or its rose where the gold would look like a lit court (playedTodayTone), breathing very slowly, and "Played today" beside its name once you
 * are zoomed in. How big and how golden it is: PLAYED_LOOK, below. Much quieter than a live lit court, and a lit court always wins when both apply (pinList).
 * Never from a private session, a session that logged itself (its audience is mutuals or only you), a post
 * shared to one group, a post an admin pushed to the bottom (post_demotions), a private account's post, someone blocked either way or muted, a teen's post (beyond
 * the court rules already in place, shows_at_court), or a taken-down post. Nothing public today: nothing
 * changes. The server answers for up to 50 courts at once (court_played_today, migration 205).
 *
 * Tapped, the court's card opens as it always does, with today's clip from that court at the top (the
 * most-liked public clip from today, the newest first on a tie; playedClip): its picture, still (the card
 * plays nothing on its own), and a tap opens it like any clip at a court (openCourtReel). A court whose
 * only public post today is a photo glows but adds nothing to the card.
 *
 * Off until the owner has seen the pictures: everything here is behind PLAYED_TODAY_GLOW.
 *
 * Played yesterday (Dec 14, the owner's Yes to "Keep a court gold the next day too, saying 'Played yesterday'? Today
 * the glow ends at midnight."): a court whose latest there was yesterday stays gold through the end of today, by every
 * rule above. The same court at the same size; its glow is calmer and keeps still (markers.ts YESTERDAY_GLOW), and it
 * says "Played yesterday", with yesterday's clip on its card under "Played here yesterday". Played today wins over
 * played yesterday, and a lit court over both. Both days come in one answer, asked from your midnight of yesterday
 * (playedSince); its latest time says which day a court is (playedDay), so at your midnight today's turn into
 * yesterday's where they stand, and yesterday's go out, with nothing new to ask. Behind PLAYED_YESTERDAY, below.
 */
export const PLAYED_TODAY_GLOW = true;

/**
 * How a court played on today is drawn (Dec 14, owner: the glow "should be expanded", "the court should also be a
 * little bigger maybe even a little bit more gold and yellow"). markers.ts draws each one; a lit court stays bigger and
 * brighter than any of them.
 *  'today'    the small square as it was, a thin ring and a faint halo round it. The way back: set PLAYED_LOOK to it.
 *  'more'     the same square, a little bigger, with a wider, yellower halo.
 *  'gold'     the court itself from above, standing up like the lit ones but clearly smaller, in gold, its glow wide and soft.
 *  'floodlit' the same nearer a lit court's size, with the strongest glow.
 * The app wears PLAYED_LOOK. Only in the web demo (no database) can a picture switch it: ?gold=more once, or
 * localStorage "courtside-gold-look".
 */
export type PlayedLook = 'today' | 'more' | 'gold' | 'floodlit';
export const PLAYED_LOOK: PlayedLook = 'gold';
/** Courts played on yesterday stay gold today (see the top). false: as it was before, what the app asks for too (only since your midnight today). */
export const PLAYED_YESTERDAY: boolean = true;

/*
 * Gold for a week (Dec 17, owner: "Also I think for lit courts. We should have like up to 7 days ago. To make it really
 * pop. Yellow is just there and then it gets more and more faint as it's closer to 7 days ago").
 *
 * A court last played on 2 to LIT_DAYS days ago (by your calendar, as today and yesterday are) stays gold too, by every
 * rule above: the same gold court, with no glow round it (the glow is today's and yesterday's), drawn fainter each day
 * (playedFade: about 80% two days back, under 30% at LIT_DAYS), and gone the day after. Its words say how long ago:
 * "Played 3d ago" beside it, "Played here 3 days ago" on its card. Like every gold court it never shows who played
 * there, only that someone did (a lit court, live now, is the one that shows faces and counts, and it always wins).
 * The fade is the court's own opacity, set once as it is drawn: nothing moves, and nothing round it (the map's pill and
 * bar, their glass) is touched.
 *
 * One question still covers every day (playedSince: your midnight LIT_DAYS back); the server answers up to 194 hours
 * back from migration 245 (50 before it: until it runs, only today and yesterday are gold, as now). Admins first
 * (LIT_DAYS_FOR 'admins'); everyone else keeps today and yesterday until it says 'everyone'. The way back for all: LIT_DAYS 1.
 */
export const LIT_DAYS = 7;
export const LIT_DAYS_FOR = 'everyone' as 'admins' | 'everyone'; // owner Dec 17: "Yes 7 day lit courts for wvehone"
/** How many days back a court stays gold for this person: LIT_DAYS once released (admins until then), else 1 (yesterday). */
export const litDaysFor = (me: User | null | undefined): number => (!PLAYED_YESTERDAY ? 0 : LIT_DAYS_FOR === 'everyone' || me?.isAdmin ? Math.max(1, LIT_DAYS) : 1);

/**
 * Which of your last days a gold court was last played on: today, yesterday, or how many days ago (2 to LIT_DAYS).
 * Today's and yesterday's keep their own names (and their looks): only the days after them are a number.
 */
export type PlayedDay = 'today' | 'yesterday' | number;
/** How many days ago that is: today 0, yesterday 1. */
export const playedAge = (day: PlayedDay): number => (day === 'today' ? 0 : day === 'yesterday' ? 1 : day);
/** The day said in full, after "Played here": "today", "yesterday", "3 days ago". */
export const playedWords = (day: PlayedDay): string => (typeof day === 'number' ? `${day} days ago` : day);
/** The same, short, after "Played" beside a pin: "today", "yesterday", "3d ago". */
export const playedShort = (day: PlayedDay): string => (typeof day === 'number' ? `${day}d ago` : day);
/**
 * How strongly a gold court is drawn, by its day (its own opacity, 0 to 1): today's and yesterday's in full, then a step
 * fainter each day, about .8 two days back down to under .3 at LIT_DAYS, so the oldest is still there to find.
 */
export function playedFade(day: PlayedDay): number {
  const age = playedAge(day);
  if (age <= 1) return 1;
  const span = Math.max(1, LIT_DAYS - 1);
  return Math.round((0.9 - 0.62 * Math.min(1, (age - 1) / span)) * 100) / 100;
}
const LOOK_KEY = 'courtside-gold-look';
const isLook = (v: unknown): v is PlayedLook => v === 'today' || v === 'more' || v === 'gold' || v === 'floodlit';
let lookNow: PlayedLook | null = null;
/** The look courts played on today wear here: PLAYED_LOOK, or in the web demo the one a picture asked for. */
export function playedLook(): PlayedLook {
  if (lookNow) return lookNow;
  lookNow = PLAYED_LOOK;
  if (process.env.EXPO_PUBLIC_SUPABASE_URL) return lookNow;
  try {
    const asked = typeof window !== 'undefined' && typeof window.location?.search === 'string' ? new URLSearchParams(window.location.search).get('gold') : null;
    if (isLook(asked)) localStorage.setItem(LOOK_KEY, asked);
    const kept = typeof localStorage !== 'undefined' ? localStorage.getItem(LOOK_KEY) : null;
    if (isLook(kept)) lookNow = kept;
  } catch {
    // No storage here: PLAYED_LOOK.
  }
  return lookNow;
}

/** A `#RRGGBB` colour's hue in degrees (0–360), null for anything else or a grey. */
function hueOf(hex: string): number | null {
  const h = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d < 0.04) return null;
  const at = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (at * 60 + 360) % 360;
}

/** How far apart two hues are round the colour wheel (0–180). */
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/**
 * The colour of the played-today glow in the theme on now: never the lit court's own. A lit court is the brand
 * switched on (and, in New York, its orange on the hottest courts), so the glow takes the palette's warm gold
 * (colors.sun) only when that sits well away from the brand on the colour wheel (Clean, dark, Melbourne,
 * London: green or blue brands); otherwise its rose (New York's yellow, whose sun is an amber next to it; Paris's
 * terracotta), and a plain muted ring if neither is clear of it. Read live, so a theme switch follows.
 */
export function playedTodayTone(): string {
  const lit = hueOf(colors.brand);
  if (lit == null) return colors.sun;
  for (const c of [colors.sun, colors.rose]) {
    const h = hueOf(c);
    if (h != null && hueGap(h, lit) >= 35) return c;
  }
  return colors.textMuted;
}

/** The same hue at another lightness and saturation (0 to 1 each); `lean` turns it that share of the way to `to` degrees. */
function relit(hex: string, l: number, s: number, lean = 0, to = 0): string {
  const own = hueOf(hex);
  if (own == null) return hex;
  const h = own + (to - own) * lean;
  const a = s * Math.min(l, 1 - l);
  const at = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${at(0)}${at(8)}${at(4)}`;
}

/**
 * The light of a court played on today, made from its tone above in the theme on now, the way a lamp warms a
 * colour: `light` (its glow, and the court where the light falls), `gold` (the rest of the court), `deep` (its
 * edge, so it still stands off a pale map). The tone itself is a deep ink, made for words: as a light it reads
 * brown, so here the same hue is relit, leaning a little to yellow (Dec 14, owner: "maybe even a little bit more
 * gold and yellow"). The rose (New York, Paris) is relit the same way, calmer, and keeps its own hue. On a dark
 * page everything lit stands out far more, so there the gold is deeper and its glow weaker (`dim`): a live lit
 * court stays the brightest thing on the map.
 */
export function playedLight(): { light: string; gold: string; deep: string; dim: number } {
  const tone = playedTodayTone();
  const gold = tone === colors.sun;
  if (!gold) {
    return pageIsDark()
      ? { light: relit(tone, 0.68, 0.55), gold: relit(tone, 0.6, 0.48), deep: relit(tone, 0.4, 0.4), dim: 0.7 }
      : { light: relit(tone, 0.6, 0.46), gold: relit(tone, 0.53, 0.42), deep: relit(tone, 0.4, 0.42), dim: 1 };
  }
  const at = (l: number, s: number) => relit(tone, l, s, 0.5, 48);
  return pageIsDark()
    ? { light: at(0.56, 0.68), gold: at(0.47, 0.66), deep: at(0.33, 0.6), dim: 0.8 }
    : { light: at(0.57, 0.88), gold: at(0.5, 0.82), deep: at(0.37, 0.82), dim: 1 };
}

/** The small dot before "Played today", beside the pin and on the court's card: the court's own gold, so the two always match. */
export const playedDot = (): string => (playedLook() === 'today' ? playedTodayTone() : playedLight().gold);

/** Your midnight today (the phone's own clock and time zone). */
export function todayStart(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Your midnight yesterday, by the calendar: never 24 hours before today's, which a day of 23 or 25 hours (the clocks changing) would miss. */
export function yesterdayStart(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
}

/** Your midnight `days` days back, by the calendar (0: today's). */
export const dayStart = (days: number, now: Date = new Date()): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);

/**
 * Since when the app asks what was played on, every day in one question: your midnight `days` back (litDaysFor; at most
 * 49 hours back with yesterday's, 193 with LIT_DAYS of 7).
 */
export const playedSince = (now: Date = new Date(), days: number = PLAYED_YESTERDAY ? 1 : 0): Date => dayStart(days, now);

/** Whether a time falls in your own day today. */
export const isToday = (iso: string, now: Date = new Date()): boolean => new Date(iso).toDateString() === now.toDateString();

/**
 * Which of your last days a time falls in: today, yesterday, or (with `days` past 1) how many days ago, up to `days`;
 * null for one before them.
 */
export function playedDay(iso: string, now: Date = new Date(), days = 1): PlayedDay | null {
  const t = Date.parse(iso);
  if (t >= todayStart(now).getTime()) return 'today';
  if (days < 1) return null;
  if (t >= yesterdayStart(now).getTime()) return 'yesterday';
  for (let n = 2; n <= days; n++) if (t >= dayStart(n, now).getTime()) return n;
  return null;
}

/** Which day an answer was asked on. */
export const dayKey = (now: Date = new Date()): string => now.toDateString();

/**
 * The gold courts that you may see, each with its day, from the server's answers (or the demo's): by the latest there,
 * so an answer held past midnight still says it right (without PLAYED_YESTERDAY: only today's answers, all of them
 * today's); with at least one person behind them you have not blocked or muted (the server leaves out blocks; mutes
 * live in the app).
 */
export function playedDays(rows: Record<string, CourtToday>, hidden: Set<ID>, now: Date = new Date(), days: number = PLAYED_YESTERDAY ? 1 : 0): Map<string, PlayedDay> {
  const today = dayKey(now);
  const out = new Map<string, PlayedDay>();
  for (const r of Object.values(rows)) {
    const day = days >= 1 ? playedDay(r.lastAt, now, days) : r.day === today ? 'today' : null;
    if (!day || !(r.posts + r.hits)) continue;
    if (r.authorIds.length && r.authorIds.every((id) => hidden.has(id))) continue;
    out.set(r.courtId, day);
  }
  return out;
}

/** One short key for them, for a memo's list (the pins redraw only when it changes). */
export const playedTodayKey = (days: Map<string, PlayedDay> | null): string => (days ? [...days].map(([id, day]) => (day === 'today' ? id : `${id}:${day}`)).sort().join(',') : '');

/** A post anyone may see: not to one group, not a session that logged itself, not taken down, not put away, and not a private account's (yours aside). */
export function isPublicPost(p: Post, author: User | undefined, me: ID | null): boolean {
  if (p.groupId || p.autoLogged || p.autoHeld || p.removed || p.archived) return false;
  if (p.authorId === me) return true;
  return !!author && !author.isPrivate;
}

/** A clip: it has a video, or is one. */
export const isClip = (p: Post): boolean => !!p.videoUrl || p.kind === 'clip';

/**
 * The clip for the top of a gold court's card, and its day: from the court's own posts (useCourtPosts, already
 * without anyone hidden, a teen's beyond the court rule, or a private account you do not follow), only the
 * public clips posted that day, none an admin pushed to the bottom (demotedPosts, never your own: the top of the
 * card features a clip); the most-liked, the newest on a tie. A court played on today: today's, or none. One last
 * played on yesterday: yesterday's, unless one from today is in by now, which always wins. Null when there is none.
 */
export function playedClip(posts: Post[], users: Map<ID, User>, me: ID | null, day: PlayedDay, now: Date = new Date()): { post: Post; day: PlayedDay } | null {
  // Two days back and more (LIT_DAYS): no clip on top, only the words (the card's "Played here 3 days ago"), unless today's is in by now.
  if (playedAge(day) > 1) day = 'today';
  const down = demotedPosts();
  const best = (that: (iso: string) => boolean): Post | undefined => posts
    .filter((p) => isClip(p) && that(p.createdAt) && !down.has(p.id) && isPublicPost(p, users.get(p.authorId), me))
    .sort((a, b) => b.likedBy.length - a.likedBy.length || isoOrder(b.createdAt, a.createdAt))[0];
  const today = best((iso) => isToday(iso, now));
  if (today) return { post: today, day: 'today' };
  const before = day === 'yesterday' ? best((iso) => playedDay(iso, now) === 'yesterday') : undefined;
  return before ? { post: before, day: 'yesterday' } : null;
}
