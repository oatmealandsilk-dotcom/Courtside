import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { CourtRightNow, User } from '@/data/types';
import { cardOffset } from '@/components/map/cardFit';
import type { CardPinAt } from '@/components/map/MapChrome';
import { HIT_LIFT, litFootprint } from '@/components/map/markers';
import type { CanvasMarker } from '@/components/map/pinEngine';
import { mapMarkers } from '@/components/map/pinList';
import { CALM_LIT, CARD_LIVE, type AliveLook } from '@/features/community/headingTweaks';
import { courtGlows, nearestKey, useLightUpCourts, type CourtGlow } from '@/features/places/lightUp';
import { PLAYED_TODAY_GLOW, dayKey, playedTodayIds } from '@/features/places/playedToday';
import type { MapModel, Placed } from '@/features/players/mapModel';
import { useApp } from '@/store/AppContext';

/*
 * The Community card alive (headingTweaks MAP_ALIVE; owner, Nov 30: "show stuff and make it seem active like the courts").
 * The card draws, at its own zoom, what the full map draws there (pinList's own list, the full map's own pins), with
 * four differences, all so that it shows less, never more:
 *  - never you: no pin of yours, and a court is never lit (nor said "You're here") by you being at it: the card is kept as
 *    a picture on this phone (cardShot) and shows your town, never your spot in it;
 *  - nothing on top of another: the liveliest lit courts first, then courts with an open hit, then flags, then (C) courts
 *    played this week; one whose tile, faces or words would land on one already drawn, on a friend's face, or under Up
 *    to hit is left to the full map (so nothing is pushed aside, and the town's name can step clear of exactly what is there);
 *  - at most CARD_LIVE lit courts move (the full map: six), the rest wear the same light, still;
 *  - only the look's kinds of things (B: lit courts and friends; A: and open hits; C: and courts played this week or today).
 * Friends are the same as today's card (the friends who tapped Up to hit, map_players), drawn as the full map draws them.
 */

/** How often the card asks again while it is in view: as the full map does (lightUp, usePlayedToday). */
const NOW_EVERY_MS = 3 * 60_000;
const TODAY_EVERY_MS = 5 * 60_000;
/** The card's zoom is far out (below markers' FAR_ZOOM): lit courts are drawn this much smaller there (.cs-far .cs-lit). */
const LIT_FAR = 0.84;
/** Room kept between two things on the card. */
const GAP = 4;
/** Up to hit's pill on the card's top right (12 in, 12 down, 32 tall), with room for its widest words; the label's row with it. */
const PILL = { w: 190, h: 52 };
/**
 * headingTweaks 1C: about the room the town's name block takes in the card's middle (its name at 26 pt over two short
 * lines, "15 places to play nearby"): what is only an open hit, a flag or a court played on is left off there, so only
 * lit courts and friends ever move the name from the middle (it steps just clear of them, as 1C does for faces).
 */
export const NAME_ROOM = { w: 240, h: 84 };

type Box = [number, number, number, number];

export interface CardAlive {
  /** The card's courts lit right now, without you (null: not on). */
  glow: Map<string, CourtGlow> | null;
  /** Courts played on today (C only; null otherwise). */
  today: Set<string> | null;
  /** Each answer asked for has come back for the courts the card has now (or nothing is on). */
  settled: boolean;
  /** One short key for both, for a memo. */
  key: string;
}

/**
 * The card's own answers for its courts: court_right_now (and court_played_today for C), the same functions on the same
 * courts the full map asks about as it opens (the 50 nearest the card's town: lightUp's nearestKey), asked when they
 * change and every few minutes while the card is in view, as the full map asks while it is open.
 */
export function useCardAlive(model: MapModel, shown: Placed[], o: { on: boolean; today: boolean; seen: () => boolean }): CardAlive {
  const lit = useLightUpCourts();
  const on = o.on && lit;
  const todayOn = o.on && o.today && PLAYED_TODAY_GLOW;
  const seen = useRef(o.seen);
  seen.current = o.seen;
  const { courtNow, courtToday, actions, currentUserId, users, blockedIds, mutedIds } = useApp();
  const pool = model.courts;
  const key = useMemo(() => (on || todayOn ? nearestKey(pool) : ''), [on, todayOn, pool]);
  const { loadCourtsNow, loadCourtsToday } = actions;
  const [nowFor, setNowFor] = useState('');
  const [todayFor, setTodayFor] = useState('');
  const [day, setDay] = useState(() => dayKey());
  useEffect(() => {
    if (!key || !on) return undefined;
    const ids = key.split(',');
    let live = true;
    void loadCourtsNow(ids).catch(() => undefined).then(() => { if (live) setNowFor(key); });
    const timer = setInterval(() => { if (AppState.currentState === 'active' && seen.current()) void loadCourtsNow(ids).catch(() => undefined); }, NOW_EVERY_MS);
    return () => { live = false; clearInterval(timer); };
  }, [key, on, loadCourtsNow]);
  useEffect(() => {
    if (!key || !todayOn) return undefined;
    const ids = key.split(',');
    let live = true;
    void loadCourtsToday(ids).catch(() => undefined).then(() => { if (live) setTodayFor(key); });
    const timer = setInterval(() => {
      setDay(dayKey());
      if (AppState.currentState === 'active' && seen.current()) void loadCourtsToday(ids).catch(() => undefined);
    }, TODAY_EVERY_MS);
    return () => { live = false; clearInterval(timer); };
  }, [key, todayOn, loadCourtsToday]);
  const glow = useMemo(() => {
    if (!on) return null;
    // Never lit by you: your own check-in there is taken out (the server counts everyone else without you already).
    const noYou: Record<string, CourtRightNow> = {};
    for (const [id, r] of Object.entries(courtNow)) noYou[id] = r.youHere ? { ...r, youHere: false } : r;
    return courtGlows({ courts: pool, courtNow: noYou, hits: model.hits, shown, me: currentUserId, playingAt: null, users });
  }, [on, pool, courtNow, model.hits, shown, currentUserId, users]);
  const today = useMemo(() => {
    if (!todayOn) return null;
    void day;
    return playedTodayIds(courtToday, new Set([...blockedIds, ...mutedIds]));
  }, [todayOn, courtToday, blockedIds, mutedIds, day]);
  const settled = !o.on || (!!key && (!on || nowFor === key) && (!todayOn || todayFor === key));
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
function personBox(m: CanvasMarker): Box {
  const d = m.ds ?? 48;
  const w = Math.max(d, m.fws ?? m.fw ?? d);
  return [-w / 2, -d / 2 - 6, w / 2 + 8, d / 2 + 24];
}
/** An open hit's flag: hung above its spot (HIT_LIFT), about a "Sat 9am" wide. */
const FLAG: Box = [-46, -40 + HIT_LIFT + 10, 46, HIT_LIFT];
/** A quiet court far out (scaled .72), its ring or glow round it. */
const QUIET: Box = [-13, -13, 13, 13];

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
  /** headingTweaks 1C: the town's name block in the middle (NAME_ROOM). */
  name?: { w: number; h: number } | null;
  /** The small label along the top (no 1C): the whole top row is the label's and Up to hit's. */
  label?: boolean;
  /** Only so the list is made again as open-to-hit times run out (pinList reads the clock). */
  pinClock?: unknown;
}): { markers: CanvasMarker[]; avoid: CardPinAt[] } {
  void pinClock;
  const spot = (ll: { lat: number; lng: number }) => cardOffset(center, ll);
  // Off the card (its spot further out than half the card and a little): not drawn here, it takes no room.
  const onCard = (p: { x: number; y: number }) => Math.abs(p.x) <= w / 2 + 20 && Math.abs(p.y) <= h / 2 + 20;
  const taken: Box[] = [[label ? -w / 2 : w / 2 - PILL.w, -h / 2, w / 2, -h / 2 + PILL.h]];
  const nameZone: Box | null = name ? [-name.w / 2, -name.h / 2, name.w / 2, name.h / 2] : null;
  const free = (b: Box) => !taken.some((t) => hits(t, b));
  // Friends' own pins take their room first (those at a lit court fold into its corner instead: pinList).
  const litNow = glow ?? new Map<string, CourtGlow>();
  for (const p of shown) {
    if (p.court && litNow.has(p.court.id)) continue;
    const o = spot(p.at);
    if (onCard(o)) taken.push(at(o.x, o.y, [-24, -30, 32, 46]));
  }
  // 1. Lit courts, the liveliest first: kept where their tile, faces and words have room; B keeps CALM_LIT at most.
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
    taken.push(b);
    // Only the liveliest few move (CARD_LIVE); the rest glow, still.
    kept.set(g.court.id, { ...g, live: kept.size < CARD_LIVE });
  }
  // 2. The full map's own list with only those lit; never you (no pin, no "You're here": meHold 'out', no playing).
  const all = mapMarkers({ model, expanded: true, me, shown, selectedId: null, selectedCourtId: null, selectedHitId: null, hidden: true, playing: null, glow: glow ? kept : null, today, meHold: 'out' });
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
  // 3. Then courts with an open hit, flags (the soonest first), and (C) the courts played on: each where it has room.
  later.sort((a, b) => a.rank - b.rank || (a.m.r ?? 0) - (b.m.r ?? 0));
  for (const it of later) {
    if (!free(it.box) || (nameZone && hits(nameZone, it.box))) continue;
    taken.push(it.box);
    keep(it.m, it.box, it.o);
  }
  return { markers: out, avoid };
}

/**
 * A value that changes only while nobody can see it change (headingTweaks MAP_ALIVE's "nothing new while the card is in
 * view"): a new one (a new `sig`) is taken at once while `seen()` is false, else as soon as it is (checked a few times a
 * second), as the card's place is held (cardHold).
 */
export function useHeldWhileSeen<T>(value: T, sig: string, seen: () => boolean): T {
  const [held, setHeld] = useState({ value, sig });
  const now = useRef({ value, sig });
  now.current = { value, sig };
  const seenNow = useRef(seen);
  seenNow.current = seen;
  useEffect(() => {
    if (held.sig === sig) return undefined;
    if (!seenNow.current()) { setHeld({ value, sig }); return undefined; }
    const t = setInterval(() => { if (!seenNow.current()) setHeld(now.current); }, 400);
    return () => clearInterval(t);
  }, [sig, held.sig]); // eslint-disable-line react-hooks/exhaustive-deps
  // The same `sig` is the same value: the one held is kept (so what reads it is not made again for nothing).
  return held.value;
}
