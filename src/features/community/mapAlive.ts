import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { CourtRightNow, CourtToday, HitRequest, ID, Post, User } from '@/data/types';
import { cardOffset, liftedCenter } from '@/components/map/cardFit';
import { HIT_LIFT, litFootprint } from '@/components/map/markers';
import type { CanvasMarker } from '@/components/map/pinEngine';
import { mapMarkers, playerPinReach } from '@/components/map/pinList';
import { CALM_LIT, CARD_LIVE, type AliveLook } from '@/features/community/headingTweaks';
import { demotedPosts } from '@/features/feed/demoted';
import { courtGlows, litCourtOf, nearestKey, useGlowClock, useLightUpCourts, type CourtGlow } from '@/features/places/lightUp';
import { LIT_DAYS, PLAYED_TODAY_GLOW, PLAYED_YESTERDAY, dayKey, isPublicPost, litDaysFor, playedAge, playedDay, playedDays, playedSince, playedTodayKey, type PlayedDay } from '@/features/places/playedToday';
import { notKnownAdult } from '@/features/players/age';
import type { MapModel, Placed } from '@/features/players/mapModel';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { isoOrder } from '@/lib/isoOrder';

/*
 * The Community card alive (headingTweaks MAP_ALIVE; owner, Nov 30: "show stuff and make it seem active like the courts").
 * The card draws, at its own zoom, what the full map draws there (pinList's own list, the full map's own pins), with
 * these differences, all so that it shows less, never more:
 *  - never you: no pin of yours, a court is never lit (nor said "You're here") by you being at it, your own open hits are
 *    left off (no "Hit 6pm" or flag of yours) and a court played today (or yesterday) only by you does not glow, nor, where
 *    the app can tell, does yours brighten one someone else played on earlier (theirLatest): the card is kept
 *    as a picture on this phone (cardShot) and shows your town, never your spot in it;
 *  - nothing on top of another: friends' pins (face and name) first, then the liveliest lit courts, then courts with an
 *    open hit, then flags, then (C) courts played this week; one whose tile, faces or words would land on one already
 *    drawn, on a friend's pin, or under Up to hit is left to the full map;
 *  - the town's name sits exactly in the card's middle, always (headingTweaks 1C; it never moves for what is on the map):
 *    it is the top layer with its halo, so a friend or a lit court may lie under its words, but a court with an open hit,
 *    a flag or a quiet court is never placed under its block (NAME_ROOM, or the block as the card measured it); and the map
 *    itself slides up or down a little under the name (clearSlide) so a lit court or an open hit comes out from under it;
 *  - at most CARD_LIVE lit courts move (the full map: six), the rest wear the same light, still;
 *  - only the look's kinds of things (B: lit courts and friends; A: and open hits; C: and courts played this week, yesterday or today).
 * Friends are the same as today's card (the friends who tapped Up to hit, map_players), drawn as the full map draws them.
 */

/** How often the card asks again while it is in view: as the full map does (lightUp, usePlayedToday). */
const NOW_EVERY_MS = 3 * 60_000;
const TODAY_EVERY_MS = 5 * 60_000;
/** Out of view after at least this long since the last answer: asked again then, so what comes back is in before it is seen. */
const LEAVE_ASK_MS = 60_000;
/** How often the card checks whether it went out of view or came back (cheap: one measure). */
const TICK_MS = 2000;
/** The card's zoom is far out (below markers' FAR_ZOOM): lit courts are drawn this much smaller there (.cs-far .cs-lit). */
const LIT_FAR = 0.84;
/** Room kept between two things on the card. */
const GAP = 4;
/** Up to hit's pill on the card's top right (12 in, 12 down, 32 tall), with room for its widest words; the label's row with it. */
const PILL = { w: 190, h: 52 };
/**
 * headingTweaks 1C: about the room the town's name block takes, exactly in the card's middle (its name at 26 pt over two
 * short lines, "15 places to play nearby"), until the card has measured the real one (PreviewOverlay's onNameRoom).
 * Courts with an open hit, flags and quiet courts are never placed in it.
 */
export const NAME_ROOM = { w: 240, h: 84 };

/** When each list of courts was last asked about in this run of the app (a card made again soon after asks nothing new). */
const askedNow = new Map<string, number>();
const askedToday = new Map<string, number>();

type Box = [number, number, number, number];

export interface CardAlive {
  /** The card's courts lit right now, without you (null: not on). */
  glow: Map<string, CourtGlow> | null;
  /** Courts played on today, yesterday or (LIT_DAYS) the days before, not only by you, each with its day (C only; null otherwise). */
  today: Map<string, PlayedDay> | null;
  /** Each answer asked for has come back for the courts the card has now (or there is nothing to ask about). */
  settled: boolean;
  /** One short key for both, for a memo. */
  key: string;
}

/**
 * Asks for one list of courts when it changes (unless asked within `every` in this run), every `every` while the card is
 * in view, again as soon as it is back in view after more than `every`, and (with `leave`) as it goes out of view after
 * more than `leave`, so the answer is in before the card is seen again. Tells `done` once the first answer is in.
 */
function useAsk(key: string, on: boolean, load: (ids: string[]) => Promise<void>, asked: Map<string, number>, every: number, leave: number | null, seen: { current: () => boolean }, done: (key: string) => void, tick?: () => void) {
  useEffect(() => {
    if (!key || !on) return undefined;
    const ids = key.split(',');
    let live = true;
    let busy = false;
    const age = () => Date.now() - (asked.get(key) ?? 0);
    const ask = () => {
      if (busy) return Promise.resolve();
      busy = true;
      return load(ids).catch(() => undefined).then(() => { busy = false; asked.set(key, Date.now()); });
    };
    if (age() < every) done(key);
    else void ask().then(() => { if (live) done(key); });
    let was = seen.current();
    const check = () => {
      tick?.();
      if (AppState.currentState !== 'active') { was = false; return; }
      const is = seen.current();
      if (is ? age() >= every : was && leave !== null && age() >= leave) void ask();
      was = is;
    };
    const timer = setInterval(check, TICK_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { live = false; clearInterval(timer); sub.remove(); };
  }, [key, on, load]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * PLAYED_YESTERDAY: an answer covers every day asked for (today and yesterday; LIT_DAYS back for admins first) and has one
 * time for a court, its latest. With you and someone else both behind it, that time may be yours, and the card is never
 * about you: when the app has all that the answer counted there and the latest of it is yours, the court is gold for the
 * latest of theirs (yours today, theirs yesterday: yesterday's; theirs four days ago: four days'). Returns that time, or null
 * to take the answer as it says: anything counted that the app has not got, or the latest not yours. An open hit leaves
 * the app's list an hour after it starts (remote.fetchHits), so a court where you joined someone's hit this morning and
 * then posted would else read as yesterday's.
 */
function theirLatest(r: CourtToday, me: ID, posts: Post[], hits: HitRequest[], users: User[], days: number): number | null {
  if (!r.authorIds.includes(me)) return null;
  const latest = Date.parse(r.lastAt);
  const from = playedSince(new Date(), days).getTime();
  const down = demotedPosts();
  // What the answer counted, as far as the app has it (a second to spare for how each time is written down).
  const counted = (x: { by: ID; at: number }) => x.at >= from && x.at <= latest + 1000 && r.authorIds.includes(x.by);
  const posted = posts.filter((p) => p.court?.id === r.courtId && !down.has(p.id) && isPublicPost(p, byId(users).get(p.authorId), me)).map((p) => ({ by: p.authorId, at: Date.parse(p.createdAt) })).filter(counted);
  const played = hits.filter((h) => h.place.id === r.courtId && !h.cancelled && (h.audience ?? 'everyone') === 'everyone' && Date.parse(h.startsAt) <= Date.now()).map((h) => ({ by: h.authorId, at: Date.parse(h.startsAt) })).filter(counted);
  if (posted.length < r.posts || played.length < r.hits) return null;
  const all = [...posted, ...played];
  if (!all.some((x) => x.by === me && x.at >= latest - 1000)) return null;
  const theirs = all.filter((x) => x.by !== me);
  return theirs.length ? Math.max(...theirs.map((x) => x.at)) : null;
}

/**
 * The card's own answers for its courts: court_right_now (and court_played_today for C), the same functions on the same
 * courts the full map asks about as it opens (the 50 nearest the card's town: lightUp's nearestKey). See useAsk for when.
 */
export function useCardAlive(model: MapModel, shown: Placed[], o: { on: boolean; today: boolean; seen: () => boolean }): CardAlive {
  const lit = useLightUpCourts();
  const on = o.on && lit;
  const todayOn = o.on && o.today && PLAYED_TODAY_GLOW;
  const seen = useRef(o.seen);
  seen.current = o.seen;
  const { courtNow, courtToday, actions, currentUserId, currentUser, users, posts, hitRequests, blockedIds, mutedIds, followingIds } = useApp();
  // How many days back a court stays gold (litDaysFor: a week for admins first, else yesterday), as on the full map.
  const days = litDaysFor(currentUser);
  const pool = model.courts;
  const at = model.courtsAt;
  const key = useMemo(() => (on || todayOn ? nearestKey(pool, at) : ''), [on, todayOn, pool, at]);
  const { loadCourtsNow, loadCourtsToday } = actions;
  const [nowFor, setNowFor] = useState('');
  const [todayFor, setTodayFor] = useState('');
  const [day, setDay] = useState(() => dayKey());
  useAsk(key, on, loadCourtsNow, askedNow, NOW_EVERY_MS, LEAVE_ASK_MS, seen, setNowFor);
  useAsk(key, todayOn, loadCourtsToday, askedToday, TODAY_EVERY_MS, null, seen, setTodayFor, () => setDay(dayKey()));
  // Never you: your own open hits neither light a court nor show on the card.
  const theirHits = useMemo(() => model.hits.filter((h) => h.hit.authorId !== currentUserId), [model.hits, currentUserId]);
  // A friend's time at a court runs out while the card stays open: its light goes then, by itself, as on the full map.
  const clock = useGlowClock(on, shown, courtNow);
  const glow = useMemo(() => {
    if (!on) return null;
    // Never lit by you: your own check-in there is taken out (the server counts everyone else without you already). And
    // a friend's face only while they are still someone the card may show: not blocked, still followed (the server's
    // next answer says the same; the last one may be older than a block or an unfollow on this phone).
    const blocked = new Set(blockedIds);
    const following = new Set(followingIds);
    const noYou: Record<string, CourtRightNow> = {};
    for (const [id, r] of Object.entries(courtNow)) {
      const friendIds = r.friendIds.filter((f) => !blocked.has(f) && following.has(f));
      noYou[id] = r.youHere || friendIds.length !== r.friendIds.length ? { ...r, youHere: false, friendIds } : r;
    }
    return courtGlows({ courts: pool, courtNow: noYou, hits: theirHits, shown, me: currentUserId, playingAt: null, users, checkInsOnly: !currentUser || notKnownAdult(currentUser) });
  }, [on, pool, courtNow, theirHits, shown, currentUserId, currentUser, users, blockedIds, followingIds, clock]);
  const today = useMemo(() => {
    if (!todayOn) return null;
    void day;
    // A court played on only by you (your own post or hit) is quiet here.
    const now = new Date();
    const gold = playedDays(courtToday, new Set([...blockedIds, ...mutedIds, ...(currentUserId ? [currentUserId] : [])]), now, days);
    if (!PLAYED_YESTERDAY || !currentUserId) return gold;
    // Your own latest there never makes it fresher: the day of theirs instead (theirLatest), when the app can tell.
    for (const [id, when] of gold) {
      if (when === 'yesterday' && days <= 1) continue;
      const t = theirLatest(courtToday[id], currentUserId, posts, hitRequests, users, days);
      if (t == null) continue;
      const theirs = playedDay(new Date(t).toISOString(), now, days);
      if (!theirs) gold.delete(id);
      else if (theirs !== when) gold.set(id, theirs);
    }
    return gold;
  }, [todayOn, courtToday, blockedIds, mutedIds, currentUserId, day, posts, hitRequests, users, days]);
  // Nothing to ask about (no courts known here): nothing to wait for.
  const settled = !o.on || !key || ((!on || nowFor === key) && (!todayOn || todayFor === key));
  const glowWord = glow ? [...glow].map(([id, g]) => `${id}:${g.level}:${g.label}:${g.people}:${g.friends.map((u) => `${u.id}${u.avatarUrl ?? ''}`).join(',')}`).join('|') : '';
  return { glow, today, settled, key: `${glowWord}#${playedTodayKey(today)}` };
}

/** A box `b` (round a spot) moved to that spot's place on the card. */
const at = (x: number, y: number, b: readonly number[]): Box => [x + b[0], y + b[1], x + b[2], y + b[3]];
const hits = (a: Box, b: Box) => a[0] < b[2] + GAP && b[0] < a[2] + GAP && a[1] < b[3] + GAP && b[1] < a[3] + GAP;
/** All of a footprint (markers' flattened boxes) as one box, `s` times its size about its spot. */
function whole(lb: readonly number[], s: number): Box {
  const out: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 3 < lb.length; i += 4) {
    out[0] = Math.min(out[0], lb[i] * s); out[1] = Math.min(out[1], lb[i + 1] * s);
    out[2] = Math.max(out[2], lb[i + 2] * s); out[3] = Math.max(out[3], lb[i + 3] * s);
  }
  return Number.isFinite(out[0]) ? out : [-14, -14, 14, 14];
}
/** A friend's pin on the card as the full map draws it far out: the face (its ring) on the spot, the first name under it, a "+N" on its top right. */
function personBox(r: { ds?: number; fw?: number; fws?: number }): Box {
  const d = r.ds ?? 48;
  const w = Math.max(d, r.fws ?? r.fw ?? d);
  return [-w / 2, -d / 2 - 6, w / 2 + 8, d / 2 + 24];
}
/** An open hit's flag: hung above its spot (HIT_LIFT), about a "Sat 9am" wide. */
const FLAG: Box = [-46, -40 + HIT_LIFT + 10, 46, HIT_LIFT];
/** An open hit whichever way it is drawn, its flag or its court with the badge: what the name keeps clear of (clearSlide). */
const OPEN_HIT: Box = [FLAG[0], FLAG[1], FLAG[2], 12];
/** A quiet court far out (scaled .72), its ring or glow round it. */
const QUIET: Box = [-13, -13, 13, 13];
/** A court's room there: one played on today stands taller than a quiet court's square, so its own (CanvasMarker cw and ch), at the size it is drawn far out. */
const courtBox = (m: CanvasMarker): Box => {
  if (!m.ch) return QUIET;
  const s = m.ls ?? 1;
  const half = (m.cw ?? 14) * s;
  return [-half, -m.ch * s, half, m.ch * s];
};
/**
 * What the card's list shows that must never be held back once it has gone (useHeldCardList): every pin (a lit court
 * as lit), every friend's face (their own pin, or on a lit court's corner), and each lit court's count; with
 * PLAYED_YESTERDAY how fresh each gold court is too (today's highest, a step less each day back), so none glows on past its midnight.
 */
export interface AliveFacts { ids: string[]; friends: string[]; counts: Record<string, number>; gold?: Record<string, number> }

export interface AliveList { markers: CanvasMarker[]; facts: AliveFacts; /** How far down the map slid under the town's name (clearSlide). */ slide: number }

/** The furthest the map slides under the town's name, in points: the town itself stays by its name. */
const SLIDE_MAX = 90;

/**
 * How far the map slides down (less than 0: up) so nothing in `boxes` lies under the town's name (Dec 31, owner, of the
 * drawing: the name stays exactly in the middle, a court with a hit clear of it). The least that does it; 0 when nothing is
 * under the name, null when no slide up to SLIDE_MAX does. A box clear of `fixed` (the search box, Up to hit) stays clear of it.
 */
export function clearSlide(boxes: Box[], name: Box, fixed: Box[]): number | null {
  if (!boxes.some((b) => hits(name, b))) return 0;
  // Every slide that would put a box on something: from .. to, both ends themselves fine.
  const bad: [number, number][] = [];
  for (const b of boxes) {
    for (const z of [name, ...fixed.filter((f) => !hits(f, b))]) {
      if (b[0] < z[2] + GAP && z[0] < b[2] + GAP) bad.push([z[1] - GAP - b[3], z[3] + GAP - b[1]]);
    }
  }
  const fine = bad.flat().map((s) => (s > 0 ? Math.ceil(s) : Math.floor(s)))
    .filter((s) => Math.abs(s) <= SLIDE_MAX && !bad.some(([from, to]) => s > from && s < to));
  return fine.length ? fine.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)) : null;
}

/**
 * The card's list for this look: the full map's own pins (pinList, as it draws them far out), but only the kinds this
 * look shows, none of yours, none on top of another, and no court with an open hit, flag or quiet court under the town's
 * name in the middle (see above).
 */
export function aliveCardList({ look, model, me, shown, glow, today, center: middle, w, h, name = null, label = false, top = 0, slide: given = null, pinClock }: {
  look: Exclude<AliveLook, 'today'>; model: MapModel; me: User; shown: Placed[];
  glow: Map<string, CourtGlow> | null; today: Map<string, PlayedDay> | null;
  /** The card's middle before any slide (clearSlide), and its size in points. */
  center: { lat: number; lng: number }; w: number; h: number;
  /** headingTweaks 1C: the town's name block, exactly in the card's middle (measured, or NAME_ROOM). */
  name?: { w: number; h: number } | null;
  /** The small label along the top (no 1C): the whole top row is the label's and Up to hit's. */
  label?: boolean;
  /** How much of the card's top the page's search box lies on: nothing is drawn under it, and Up to hit sits below. */
  top?: number;
  /** The slide to use as it is (last time's, while the courts' answers are still coming); null: found here. */
  slide?: number | null;
  /** Only so the list is made again as open-to-hit times run out (pinList reads the clock). */
  pinClock?: unknown;
}): AliveList {
  void pinClock;
  const fixed: Box[] = [[label ? -w / 2 : w / 2 - PILL.w, -h / 2 + top, w / 2, -h / 2 + top + PILL.h], ...(top ? [[-w / 2, -h / 2, w / 2, -h / 2 + top] as Box] : [])];
  // The town's name block, exactly in the card's middle: courts with an open hit, flags and quiet courts stay out of it.
  const nameZone: Box | null = name ? [-name.w / 2, -name.h / 2, name.w / 2, name.h / 2] : null;
  const litNow = glow ?? new Map<string, CourtGlow>();
  const litBox = (g: CourtGlow, o: { x: number; y: number }) => at(o.x, o.y, whole(litFootprint(g.court, { level: g.level, on: false, label: g.label, faces: g.friends, others: Math.max(0, g.people - g.friends.length), live: false, hits: 1 }), LIT_FAR));
  const findSlide = (zone: Box): number => {
    const near = (o: { x: number; y: number }) => Math.abs(o.x) <= w / 2 && Math.abs(o.y) <= h / 2;
    const lit = [...litNow.values()].flatMap((g) => { const o = cardOffset(middle, g.court); return near(o) ? [litBox(g, o)] : []; });
    const open = look === 'B' ? [] : model.hits.flatMap((x) => { const o = cardOffset(middle, x.at); return x.hit.authorId !== me.id && !litNow.has(x.hit.place.id ?? '') && near(o) ? [at(o.x, o.y, OPEN_HIT)] : []; });
    // All of them clear of the name, else the lit courts at least, else the map as it is.
    return clearSlide([...lit, ...open], zone, fixed) ?? clearSlide(lit, zone, fixed) ?? 0;
  };
  const slide = given ?? (nameZone ? findSlide(nameZone) : 0);
  const center = liftedCenter(middle, -slide);
  const spot = (ll: { lat: number; lng: number }) => cardOffset(center, ll);
  // Off the card (its spot further out than half the card and a little): not drawn here, it takes no room.
  const onCard = (p: { x: number; y: number }) => Math.abs(p.x) <= w / 2 + 20 && Math.abs(p.y) <= h / 2 + 20;
  const taken: Box[] = [...fixed];
  const free = (b: Box) => !taken.some((t) => hits(t, b));
  // Friends' own pins take their room first, as wide as their name (those at a lit court fold into its corner instead: pinList).
  const friendBox = new Map<string, Box>();
  for (const p of shown) {
    const o = spot(p.at);
    if (!onCard(o)) continue;
    const b = at(o.x, o.y, personBox(playerPinReach(p)));
    friendBox.set(p.user.id, b);
    if (litCourtOf(litNow, p.user.id)) continue;
    taken.push(b);
  }
  // 1. Lit courts, the liveliest first: kept where their tile, faces and words have room (under the town's name too: it
  //    is drawn over them); B keeps CALM_LIT at most.
  const ranked = [...litNow.values()].sort((a, b) => b.level - a.level || b.people - a.people || isoOrder(a.court.id, b.court.id));
  const kept = new Map<string, CourtGlow>();
  for (const g of ranked) {
    if (look === 'B' && kept.size >= CALM_LIT) break;
    const o = spot(g.court);
    if (!onCard(o)) continue;
    const b = litBox(g, o);
    if (!free(b)) continue;
    taken.push(b);
    // Only the liveliest few move (CARD_LIVE); the rest glow, still.
    kept.set(g.court.id, { ...g, live: kept.size < CARD_LIVE });
  }
  // Friends at a lit court left off above: their own pins after all (pinList), so they take their room now.
  for (const p of shown) {
    const b = friendBox.get(p.user.id);
    const at = litCourtOf(litNow, p.user.id);
    if (!b || !at || kept.has(at)) continue;
    taken.push(b);
  }
  // 2. The full map's own list with only those lit, from the courts on the card; never you (no pin, no "You're here":
  //    meHold 'out', no playing; none of your open hits).
  const courts = model.courts.filter((c) => onCard(spot(c)));
  const mine = model.hits.filter((x) => x.hit.authorId !== me.id);
  const all = mapMarkers({ model: { ...model, courts, hits: mine }, expanded: true, me, shown, selectedId: null, selectedCourtId: null, selectedHitId: null, hidden: true, playing: null, glow: glow ? kept : null, today, meHold: 'out' });
  const out: CanvasMarker[] = [];
  const later: { m: CanvasMarker; box: Box; rank: number }[] = [];
  for (const m of all) {
    if (m.id === 'me') continue;
    const o = spot(m);
    if (m.k === 'p') { out.push(m); continue; }
    if (m.lit) {
      // Its room was found above (step 1).
      if (onCard(o)) out.push(m);
      continue;
    }
    // A lit court left off above (no room, or past B's few) is left to the full map whole, never drawn here as a quieter court.
    if (look === 'B' || !onCard(o) || (m.k === 'c' && litNow.has(m.id.slice(2)))) continue;
    if (m.k === 'c' && m.solo) later.push({ m, box: at(o.x, o.y, whole(m.lb ?? [-11, -11, 11, 11], m.ls ?? 0.72)), rank: 0 });
    else if (m.k === 'h') later.push({ m, box: at(o.x, o.y, FLAG), rank: 1 });
    // C: a quiet court with life this week (its green ring), yesterday or today (its warm glow), shown far out as the full map shows it from a city in.
    else if (look === 'C' && m.k === 'c' && (model.ringed.has(m.id.slice(2)) || !!today?.has(m.id.slice(2)))) later.push({ m: { ...m, mz: undefined }, box: at(o.x, o.y, courtBox(m)), rank: 2 });
  }
  // 3. Then courts with an open hit, flags (the soonest first), and (C) the courts played on: each where it has room,
  //    never under the town's name.
  later.sort((a, b) => a.rank - b.rank || (a.m.r ?? 0) - (b.m.r ?? 0));
  for (const it of later) {
    if (!free(it.box) || (nameZone && hits(nameZone, it.box))) continue;
    taken.push(it.box);
    out.push(it.m);
  }
  // What may never be held back once gone (useHeldCardList).
  const facts: AliveFacts = { ids: out.map((m) => `${m.id}${m.lit ? ':lit' : ''}`), friends: [], counts: {} };
  for (const m of out) if (m.k === 'p') facts.friends.push(m.id);
  for (const [id, g] of kept) {
    facts.counts[id] = g.people;
    for (const u of g.friends) facts.friends.push(`${id}:${u.id}`);
  }
  if (PLAYED_YESTERDAY && today) {
    facts.gold = {};
    for (const m of out) {
      const when = m.k === 'c' && !m.lit ? today.get(m.id.slice(2)) : undefined;
      // Fresher is more: today's highest, a step less each day back (LIT_DAYS).
      if (when) facts.gold[m.id] = LIT_DAYS + 2 - playedAge(when);
    }
  }
  return { markers: out, facts, slide };
}

/** Whether `next` has lost anything `held` shows: a pin, a friend's face, people at a lit court, or a gold court's day. */
export function aliveLost(held: AliveFacts, next: AliveFacts): boolean {
  const ids = new Set(next.ids);
  const friends = new Set(next.friends);
  return held.ids.some((id) => !ids.has(id))
    || held.friends.some((f) => !friends.has(f))
    || Object.entries(held.counts).some(([id, n]) => (next.counts[id] ?? 0) < n)
    || Object.entries(held.gold ?? {}).some(([id, n]) => (next.gold?.[id] ?? 0) < n);
}

/**
 * The card's list, new things held back while anyone could see them come in (headingTweaks MAP_ALIVE): a new list (a new
 * `sig`) is taken at once when `hold()` is false (the card not on show yet, or drawing out of view: scrolled away, under
 * the curtain), else as soon as it is (checked a few times a second). Never held: one that loses anything (`mustTake`:
 * a friend gone, a court no longer lit, fewer people, a gold court past its midnight), or a change of theme, so the card
 * never shows more than the full map would right now.
 */
export function useHeldCardList<T>(value: T, sig: string, hold: () => boolean, mustTake: (held: T, next: T) => boolean): T {
  const [held, setHeld] = useState({ value, sig });
  const now = useRef({ value, sig });
  now.current = { value, sig };
  const holdNow = useRef(hold);
  holdNow.current = hold;
  useEffect(() => {
    if (held.sig === sig) return undefined;
    if (!holdNow.current() || mustTake(held.value, value)) { setHeld({ value, sig }); return undefined; }
    const t = setInterval(() => { if (!holdNow.current()) setHeld(now.current); }, 400);
    return () => clearInterval(t);
  }, [sig, held.sig]); // eslint-disable-line react-hooks/exhaustive-deps
  // The same `sig` is the same value: the one held is kept (so what reads it is not made again for nothing).
  return held.value;
}
