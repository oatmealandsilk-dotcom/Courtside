import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { CourtRightNow, User } from '@/data/types';
import { cardOffset } from '@/components/map/cardFit';
import { nameClearAt, type CardPinAt } from '@/components/map/MapChrome';
import { HIT_LIFT, litFootprint } from '@/components/map/markers';
import type { CanvasMarker } from '@/components/map/pinEngine';
import { mapMarkers, playerPinReach } from '@/components/map/pinList';
import { CALM_LIT, CARD_LIVE, type AliveLook } from '@/features/community/headingTweaks';
import { courtGlows, nearestKey, useLightUpCourts, type CourtGlow } from '@/features/places/lightUp';
import { PLAYED_TODAY_GLOW, dayKey, playedTodayIds } from '@/features/places/playedToday';
import type { MapModel, Placed } from '@/features/players/mapModel';
import { useApp } from '@/store/AppContext';

/*
 * The Community card alive (headingTweaks MAP_ALIVE; owner, Nov 30: "show stuff and make it seem active like the courts").
 * The card draws, at its own zoom, what the full map draws there (pinList's own list, the full map's own pins), with
 * these differences, all so that it shows less, never more:
 *  - never you: no pin of yours, a court is never lit (nor said "You're here") by you being at it, your own open hits are
 *    left off (no "Hit 6pm" or flag of yours) and a court played today only by you does not glow: the card is kept as a
 *    picture on this phone (cardShot) and shows your town, never your spot in it;
 *  - nothing on top of another: friends' pins (face and name) first, then the liveliest lit courts, then courts with an
 *    open hit, then flags, then (C) courts played this week; one whose tile, faces or words would land on one already
 *    drawn, on a friend's pin, under Up to hit, or under the town's name where it comes to rest, is left to the full map;
 *  - at most CARD_LIVE lit courts move (the full map: six), the rest wear the same light, still;
 *  - only the look's kinds of things (B: lit courts and friends; A: and open hits; C: and courts played this week or today).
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
 * headingTweaks 1C: about the room the town's name block takes in the card's middle (its name at 26 pt over two short
 * lines, "15 places to play nearby"), until the card has measured the real one (PreviewOverlay's onNameRoom).
 */
export const NAME_ROOM = { w: 240, h: 84 };

/** When each list of courts was last asked about in this run of the app (a card made again soon after asks nothing new). */
const askedNow = new Map<string, number>();
const askedToday = new Map<string, number>();

type Box = [number, number, number, number];

export interface CardAlive {
  /** The card's courts lit right now, without you (null: not on). */
  glow: Map<string, CourtGlow> | null;
  /** Courts played on today, not only by you (C only; null otherwise). */
  today: Set<string> | null;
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
 * The card's own answers for its courts: court_right_now (and court_played_today for C), the same functions on the same
 * courts the full map asks about as it opens (the 50 nearest the card's town: lightUp's nearestKey). See useAsk for when.
 */
export function useCardAlive(model: MapModel, shown: Placed[], o: { on: boolean; today: boolean; seen: () => boolean }): CardAlive {
  const lit = useLightUpCourts();
  const on = o.on && lit;
  const todayOn = o.on && o.today && PLAYED_TODAY_GLOW;
  const seen = useRef(o.seen);
  seen.current = o.seen;
  const { courtNow, courtToday, actions, currentUserId, users, blockedIds, mutedIds, followingIds } = useApp();
  const pool = model.courts;
  const key = useMemo(() => (on || todayOn ? nearestKey(pool) : ''), [on, todayOn, pool]);
  const { loadCourtsNow, loadCourtsToday } = actions;
  const [nowFor, setNowFor] = useState('');
  const [todayFor, setTodayFor] = useState('');
  const [day, setDay] = useState(() => dayKey());
  useAsk(key, on, loadCourtsNow, askedNow, NOW_EVERY_MS, LEAVE_ASK_MS, seen, setNowFor);
  useAsk(key, todayOn, loadCourtsToday, askedToday, TODAY_EVERY_MS, null, seen, setTodayFor, () => setDay(dayKey()));
  // Never you: your own open hits neither light a court nor show on the card.
  const theirHits = useMemo(() => model.hits.filter((h) => h.hit.authorId !== currentUserId), [model.hits, currentUserId]);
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
    return courtGlows({ courts: pool, courtNow: noYou, hits: theirHits, shown, me: currentUserId, playingAt: null, users });
  }, [on, pool, courtNow, theirHits, shown, currentUserId, users, blockedIds, followingIds]);
  const today = useMemo(() => {
    if (!todayOn) return null;
    void day;
    // A court played today only by you (your own post or hit) is quiet here.
    return playedTodayIds(courtToday, new Set([...blockedIds, ...mutedIds, ...(currentUserId ? [currentUserId] : [])]));
  }, [todayOn, courtToday, blockedIds, mutedIds, currentUserId, day]);
  // Nothing to ask about (no courts known here): nothing to wait for.
  const settled = !o.on || !key || ((!on || nowFor === key) && (!todayOn || todayFor === key));
  const glowWord = glow ? [...glow].map(([id, g]) => `${id}:${g.level}:${g.label}:${g.people}:${g.friends.map((u) => `${u.id}${u.avatarUrl ?? ''}`).join(',')}`).join('|') : '';
  const todayWord = today ? [...today].sort().join(',') : '';
  return { glow, today, settled, key: `${glowWord}#${todayWord}` };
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
/** A quiet court far out (scaled .72), its ring or glow round it. */
const QUIET: Box = [-13, -13, 13, 13];
/** A pin on the card for the town's name to clear, from its box on the card. */
const pinAt = (b: Box): CardPinAt => ({ x: 0, y: 0, box: b });

/**
 * What the card's list shows that must never be held back once it has gone (useHeldCardList): every pin (a lit court
 * as lit), every friend's face (their own pin, or on a lit court's corner), and each lit court's count.
 */
export interface AliveFacts { ids: string[]; friends: string[]; counts: Record<string, number> }

export interface AliveList { markers: CanvasMarker[]; avoid: CardPinAt[]; facts: AliveFacts }

/**
 * The card's list for this look: the full map's own pins (pinList, as it draws them far out), but only the kinds this
 * look shows, none of yours, none on top of another (see above), and where each one reaches (`avoid`), so the town's
 * name in the middle (headingTweaks 1C) moves just clear of exactly what is drawn.
 */
export function aliveCardList({ look, model, me, shown, glow, today, center, w, h, name = null, label = false, pinClock }: {
  look: Exclude<AliveLook, 'today'>; model: MapModel; me: User; shown: Placed[];
  glow: Map<string, CourtGlow> | null; today: Set<string> | null;
  /** The card's middle, and its size in points. */
  center: { lat: number; lng: number }; w: number; h: number;
  /** headingTweaks 1C: the town's name block in the middle (measured, or NAME_ROOM), and the height it moves within. */
  name?: { w: number; h: number; areaH?: number } | null;
  /** The small label along the top (no 1C): the whole top row is the label's and Up to hit's. */
  label?: boolean;
  /** Only so the list is made again as open-to-hit times run out (pinList reads the clock). */
  pinClock?: unknown;
}): AliveList {
  void pinClock;
  const spot = (ll: { lat: number; lng: number }) => cardOffset(center, ll);
  // Off the card (its spot further out than half the card and a little): not drawn here, it takes no room.
  const onCard = (p: { x: number; y: number }) => Math.abs(p.x) <= w / 2 + 20 && Math.abs(p.y) <= h / 2 + 20;
  const taken: Box[] = [[label ? -w / 2 : w / 2 - PILL.w, -h / 2, w / 2, -h / 2 + PILL.h]];
  const free = (b: Box) => !taken.some((t) => hits(t, b));
  // What the town's name steps clear of (friends and lit courts), and where it can rest (null: nowhere clear).
  const nameBlock = name ? { w: name.w, h: name.h } : null;
  const areaH = name?.areaH ?? h;
  const namePins: CardPinAt[] = [];
  const nameFits = (more: CardPinAt[] = []) => !nameBlock || nameClearAt([...namePins, ...more], areaH, nameBlock) !== null;
  // Friends' own pins take their room first, as wide as their name (those at a lit court fold into its corner instead: pinList).
  const litNow = glow ?? new Map<string, CourtGlow>();
  const friendBox = new Map<string, Box>();
  for (const p of shown) {
    const o = spot(p.at);
    if (!onCard(o)) continue;
    const b = at(o.x, o.y, personBox(playerPinReach(p)));
    friendBox.set(p.user.id, b);
    if (p.court && litNow.has(p.court.id)) continue;
    taken.push(b);
    namePins.push(pinAt(b));
  }
  // 1. Lit courts, the liveliest first: kept where their tile, faces and words have room and the town's name still has a
  //    clear place; B keeps CALM_LIT at most.
  const ranked = [...litNow.values()].sort((a, b) => b.level - a.level || b.people - a.people || a.court.id.localeCompare(b.court.id));
  const kept = new Map<string, CourtGlow>();
  for (const g of ranked) {
    if (look === 'B' && kept.size >= CALM_LIT) break;
    const o = spot(g.court);
    if (!onCard(o)) continue;
    const faces = g.friends;
    const fp = litFootprint(g.court, { level: g.level, on: false, label: g.label, faces, others: Math.max(0, g.people - faces.length), live: false, hits: 1 });
    const b = at(o.x, o.y, whole(fp, LIT_FAR));
    if (!free(b)) continue;
    if (nameFits() && !nameFits([pinAt(b)])) continue;
    taken.push(b);
    namePins.push(pinAt(b));
    // Only the liveliest few move (CARD_LIVE); the rest glow, still.
    kept.set(g.court.id, { ...g, live: kept.size < CARD_LIVE });
  }
  // Friends at a lit court left off above: their own pins after all (pinList), so they take their room now.
  for (const p of shown) {
    const b = friendBox.get(p.user.id);
    if (!b || !p.court || !litNow.has(p.court.id) || kept.has(p.court.id)) continue;
    taken.push(b);
    namePins.push(pinAt(b));
  }
  // Where the name comes to rest: nothing else may lie under it there.
  const dy = nameBlock ? nameClearAt(namePins, areaH, nameBlock) ?? 0 : 0;
  const nameZone: Box | null = nameBlock ? [-nameBlock.w / 2, dy - nameBlock.h / 2, nameBlock.w / 2, dy + nameBlock.h / 2] : null;
  // 2. The full map's own list with only those lit, from the courts on the card; never you (no pin, no "You're here":
  //    meHold 'out', no playing; none of your open hits).
  const courts = model.courts.filter((c) => onCard(spot(c)));
  const mine = model.hits.filter((x) => x.hit.authorId !== me.id);
  const all = mapMarkers({ model: { ...model, courts, hits: mine }, expanded: true, me, shown, selectedId: null, selectedCourtId: null, selectedHitId: null, hidden: true, playing: null, glow: glow ? kept : null, today, meHold: 'out' });
  const out: CanvasMarker[] = [];
  const avoid: CardPinAt[] = [];
  const keep = (m: CanvasMarker, b: Box | null, o: { x: number; y: number }) => {
    out.push(m);
    if (b) avoid.push({ x: o.x, y: o.y, box: [b[0] - o.x, b[1] - o.y, b[2] - o.x, b[3] - o.y] });
  };
  const later: { m: CanvasMarker; o: { x: number; y: number }; box: Box; rank: number }[] = [];
  for (const m of all) {
    if (m.id === 'me') continue;
    const o = spot(m);
    if (m.k === 'p') { keep(m, at(o.x, o.y, personBox(m)), o); continue; }
    if (m.lit) {
      if (!onCard(o)) continue;
      // Its room was found above (step 1).
      const g = kept.get(m.id.slice(2));
      keep(m, g ? at(o.x, o.y, whole(m.lb ?? [], m.ls ?? LIT_FAR)) : null, o);
      continue;
    }
    // A lit court left off above (no room, or past B's few) is left to the full map whole, never drawn here as a quieter court.
    if (look === 'B' || !onCard(o) || (m.k === 'c' && litNow.has(m.id.slice(2)))) continue;
    if (m.k === 'c' && m.solo) later.push({ m, o, box: at(o.x, o.y, whole(m.lb ?? [-11, -11, 11, 11], m.ls ?? 0.72)), rank: 0 });
    else if (m.k === 'h') later.push({ m, o, box: at(o.x, o.y, FLAG), rank: 1 });
    // C: a quiet court with life this week (its green ring) or today (its warm glow), shown far out as the full map shows it from a city in.
    else if (look === 'C' && m.k === 'c' && (model.ringed.has(m.id.slice(2)) || !!today?.has(m.id.slice(2)))) later.push({ m: { ...m, mz: undefined }, o, box: at(o.x, o.y, QUIET), rank: 2 });
  }
  // 3. Then courts with an open hit, flags (the soonest first), and (C) the courts played on: each where it has room,
  //    never under the name where it rests.
  later.sort((a, b) => a.rank - b.rank || (a.m.r ?? 0) - (b.m.r ?? 0));
  for (const it of later) {
    if (!free(it.box) || (nameZone && hits(nameZone, it.box))) continue;
    taken.push(it.box);
    keep(it.m, it.box, it.o);
  }
  // What may never be held back once gone (useHeldCardList).
  const facts: AliveFacts = { ids: out.map((m) => `${m.id}${m.lit ? ':lit' : ''}`), friends: [], counts: {} };
  for (const m of out) if (m.k === 'p') facts.friends.push(m.id);
  for (const [id, g] of kept) {
    facts.counts[id] = g.people;
    for (const u of g.friends) facts.friends.push(`${id}:${u.id}`);
  }
  return { markers: out, avoid, facts };
}

/** Whether `next` has lost anything `held` shows: a pin, a friend's face, or people at a lit court. */
export function aliveLost(held: AliveFacts, next: AliveFacts): boolean {
  const ids = new Set(next.ids);
  const friends = new Set(next.friends);
  return held.ids.some((id) => !ids.has(id))
    || held.friends.some((f) => !friends.has(f))
    || Object.entries(held.counts).some(([id, n]) => (next.counts[id] ?? 0) < n);
}

/**
 * The card's list, new things held back while anyone could see them come in (headingTweaks MAP_ALIVE): a new list (a new
 * `sig`) is taken at once when `hold()` is false (the card not on show yet, or drawing out of view: scrolled away, under
 * the curtain), else as soon as it is (checked a few times a second). Never held: one that loses anything (`mustTake`:
 * a friend gone, a court no longer lit, fewer people), or a change of theme, so the card never shows more than the full
 * map would right now.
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
