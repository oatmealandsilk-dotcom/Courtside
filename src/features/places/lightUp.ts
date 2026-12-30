import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from 'expo-router/build/react-navigation/core/useNavigation';

import type { CourtAccess, CourtNow, CourtRightNow, ID, User } from '@/data/types';
import { hitShort } from '@/features/hits/format';
import { isMapCourtId } from '@/features/places/courtName';
import { checkInEnds, clock } from '@/features/players/checkIn';
import { fetchCourts, peekCourts, type Court } from '@/features/players/courts';
import { NOW_LABEL } from '@/features/players/courtSummary';
import { notKnownAdult } from '@/features/players/age';
import { onTheMinute } from '@/features/players/openToHit';
import { milesBetween } from '@/features/players/geo';
import { canCheckIn } from '@/features/players/mapPrivacy';
import type { MapModel, Placed } from '@/features/players/mapModel';
import type { LatLng } from '@/features/players/positions';
import { useOpenClock } from '@/features/players/useOpenClock';
import { courtAt } from '@/features/places/courtReach';
import { useApp } from '@/store/AppContext';
import { mapPeopleOn } from '@/features/players/mapPeople';

/*
 * Light up (Oct 27, owner: "what if courts light up when people check in
 * there"; then, of the word "Check in": "i dont like how it says check in,
 * whats a better thing more encourgaing to peplel", and "go" to "Light up").
 *
 * 1. The words, for everyone (Oct 27, the owner's pick: "Up to hit"): the
 *    button that shares your spot with friends says "Up to hit"; while on,
 *    "Up to hit · till 10pm" (on the Find Players card's button and in the
 *    toast; "for 2 hours" late in the day); "Turn off" stops it. What
 *    it does is unchanged (migration 189): one tap, read once, friends who
 *    follow each other with you, until 10pm, never on its own.
 *
 * 2. Courts light up (LIGHT_UP_COURTS_FOR_EVERYONE, admins first): on the
 *    full map (phone and browser alike: the pins are the same HTML in both,
 *    markers.ts), a court glows by how much is on
 *    there right now: people playing there ("I'm playing here", which Up to
 *    hit at a court now says too) and open hits there today. Quiet as ever
 *    with nothing on; warm (1), lit (2 or 3), hot (4 or more). Oct 27 review
 *    (owner: "way more noticble ... the courts can be bigger ... a live
 *    gradient that flahes and animates ... really eye catching"): a lit court
 *    is a big tile (2 to 3 times a quiet one, bigger each level) with a ring
 *    of the theme's colours travelling round it, a sheen sweeping across, and
 *    a soft glow breathing behind; hot courts move fastest (markers.ts
 *    litCourtPinHtml). Oct 28 (owner: "give me a couple to pick
 *    from"): three looks, A floodlit court, B story ring, C raised pin
 *    (markers.ts LIT_LOOK). Round 5 (owner, of A: "get rid of the dots
 *    silver in corner, but also the flash, should be more of a gradient
 *    change then a actual flash. It should feel more like a loading
 *    screen"): no lamps, and its light drifts through it as a slow, soft
 *    gradient of its own colours (markers.ts LIT_FLOW). Who is there shows on it, in place of their own
 *    pins beside it (pinList): one or two people, their circles and no
 *    number; three or more, two circles then "+5" ("anything more, should
 *    show the icon and then +x never just person emoji with the number").
 *    Friends who follow each other with you show as their faces; a
 *    stranger only ever as a plain disc, the same for everyone (no face,
 *    no initials, no name: Apple 5.1.2(i)).
 *    Only counts, as the server already gives
 *    them (court_right_now, migration 189): a stranger is counted only once
 *    two or more adults are there, never named or shown (no face, no pin:
 *    only a plain disc and the "+5"); a teen is never counted, and a teen sees no one else's
 *    count.
 *
 *    Busy and Full light a court too (Oct 29, owner: "It should glow when someone taps busy or full"): the
 *    latest "How is it now?" answer there, for 90 minutes, Busy as lit (2) and Full as hot (3), taking the
 *    higher of that and what the people and hits there make it. That answer is already shown to everyone,
 *    teens too, with no name on it (court_right_now's status), so the glow carries no one: no face, no
 *    count, only "Busy" or "Full" beside it when the answer is what lights it most. Free, Wet, Locked or
 *    older than 90 minutes: nothing from it.
 *
 *    Only answers given AT the court (Oct 30, owner: "If someone flips it to light it up, we will pop smth up
 *    like turn on location or smth, and when they turn it on and are within the radius it will turn on"):
 *    Busy and Full send where the phone is with the answer, and the server says whether that is within the
 *    court's reach (atCourtMiles; migration 207, which never keeps the spot). Only those light it (litStatus);
 *    an answer from anywhere else, with Location off, or from an older app still shows on the court's card as
 *    before (status), it just lights nothing. The sheet asks (app/court-now.tsx; the demo decides with courtReach's atCourtFor).
 *
 *    Tapping Up to hit while standing at a court (within atCourtMiles of its
 *    pin: further at a big club) also says "I'm playing here" there:
 *    the same tap, never on its own. Not for a teen or at someone's home
 *    court (canCheckIn, the server's own rule too; a club's court is fine since
 *    Oct 29, migration 203). Turn off
 *    takes both away (checkOutOfMap; the server drops both).
 *
 * Turned on for everyone by setting the switch to true and shipping an
 * over-the-air update: no database change, no new native code. In the web
 * demo, ?admin=1 makes the demo's player an admin.
 */
export const LIGHT_UP_COURTS_FOR_EVERYONE = true;

/** Whether courts light up for this person: everyone once released, admins until then. */
export const lightUpCourtsOn = (me: User | null | undefined): boolean => LIGHT_UP_COURTS_FOR_EVERYONE || !!me?.isAdmin;

/** The same, for a screen. */
export function useLightUpCourts(): boolean {
  const { currentUser } = useApp();
  return lightUpCourtsOn(currentUser);
}

/* ------------------------------------------------------------- the words */

/** The button, before a tap. */
export const LIGHT_UP = 'Up to hit';
/** How long Up to hit tapped now lasts: "till 10pm", or "for 2 hours" late in the day (checkInEnds). */
export const litSpan = (now: Date = new Date()): string => (now.getHours() >= 20 ? 'for 2 hours' : `till ${clock(checkInEnds(now))}`);
/** Until when yours shows: "till 10pm". */
export const litTill = (until: string): string => `till ${clock(onTheMinute(until))}`;
/** The state, said whole (the owner's words): "Up to hit · till 10pm", on the card's button and in the toast. */
export const litLine = (span: string): string => `Up to hit · ${span}`;

/* ---------------------------------------------------- the court you're at */

/* The reach of a court (atCourtMiles, placeCourts, courtAt, atCourtFor): features/places/courtReach, kept free of the
 * app's store so the store can use it too. */
export { atCourtFor, atCourtMiles, courtAt, placeCourts } from '@/features/places/courtReach';

/**
 * Lighting up at a court lights the court up too: "I'm playing here" there,
 * from the same tap and the same spot (checkIn: the store's checkInAtCourt).
 * Resolves the court's name when it went through, else null (and nothing
 * more is said: the light-up itself stands either way).
 */
export async function lightUpCourtHere(at: LatLng, a: {
  me: User | null | undefined;
  /** Who may play there, as players said (courtFacts), when the map's own answer is unknown. */
  accessOf: (courtId: string) => CourtAccess | undefined;
  checkIn: (courtId: string, at: LatLng) => Promise<{ until: string } | string>;
}): Promise<string | null> {
  if (!lightUpCourtsOn(a.me) || !canCheckIn(a.me)) return null;
  const list = peekCourts(at) ?? await Promise.race([
    fetchCourts(at).catch(() => [] as Court[]),
    new Promise<Court[]>((resolve) => { setTimeout(() => resolve([]), 5000); }),
  ]);
  const court = courtAt(at, list);
  if (!court) return null;
  const said = a.accessOf(court.id);
  if (!canCheckIn(a.me, said && said !== 'unknown' ? said : court.access)) return null;
  const got = await a.checkIn(court.id, at).catch(() => 'failed');
  return typeof got === 'string' ? null : court.name && court.name !== 'Tennis courts' ? court.name : 'The court';
}

/* ------------------------------------------------------- the courts' glow */

/** How lit a court is: 1 warm, 2 lit, 3 hot. */
export type GlowLevel = 1 | 2 | 3;
/** A court with something on right now, as the map draws it. */
export interface CourtGlow {
  level: GlowLevel;
  /** "4 here", "You + 2 here", "You’re here", "Playing now" (one or two: their circles say who), "Hit 6pm", "2 hits today", "Busy", "Full". */
  label: string;
  court: Court;
  /** How many people are there now, you included (strangers only as the server counts them). */
  people: number;
  /** You are there (said "I'm playing here", or playing a live session there). */
  you: boolean;
  /**
   * Friends who follow each other with you, there now, most recently seen first: the only faces a
   * court may wear (on its corner, pinList). Never a stranger, never someone who only follows you.
   */
  friends: User[];
  /** Everyone it counts by name (atCourtNow, the server's friends there): their pins fold into it, nobody else's (pinList). */
  here: ReadonlySet<ID>;
  /** Its light moves (the liveliest LIVE_MAX courts); the rest glow, still. */
  live: boolean;
}

/**
 * At most this many lit courts move at once (their ring travelling, their sheen and glow): the liveliest,
 * hot first. The rest wear the same gradient, still, so a busy city never has dozens of pins animating.
 * Only pins in or near the view are ever made (pinEngine), so these are the ones on screen.
 */
export const LIVE_MAX = 6;

/** Quiet (0), warm (1), lit (2 or 3), hot (4 or more). */
export const glowLevel = (score: number): GlowLevel | 0 => (score >= 4 ? 3 : score >= 2 ? 2 : score >= 1 ? 1 : 0);

/** How long a "How is it now?" answer lights its court: as long as it shows (court_right_now: 90 minutes). */
const STATUS_GLOW_MS = 90 * 60_000;

/**
 * How lit the latest "How is it now?" answer GIVEN AT THE COURT makes it (litStatus, migration 207): Busy lit (2),
 * Full hot (3); Free, Wet, Locked, none, or older than 90 minutes: 0. Anonymous, as the answer already shows to
 * everyone. An answer from anywhere else lights nothing.
 */
export function statusGlow(row: Pick<CourtRightNow, 'litStatus' | 'litAt'> | undefined, now: Date = new Date()): GlowLevel | 0 {
  if (!row?.litStatus || !row.litAt) return 0;
  const at = Date.parse(row.litAt);
  if (!Number.isFinite(at) || now.getTime() - at > STATUS_GLOW_MS) return 0;
  return row.litStatus === 'full' ? 3 : row.litStatus === 'wait' ? 2 : 0;
}

/** The answers that can light a court (statusGlow): only these ask where you are. */
export const lightsCourt = (status: CourtNow | null): boolean => status === 'wait' || status === 'full';

/** Standing on a court: within about 20 m of its pin (the same as pinList's ON_COURT_MILES). */
const ON_COURT_MILES = 0.0125;

/** The court an exact spot stands on (the nearest within ON_COURT_MILES), as pinList's courtUnder finds it. */
function standingOn(at: LatLng, courts: Court[]): string | undefined {
  let best: string | undefined;
  let bestMiles = ON_COURT_MILES;
  for (const c of courts) {
    const miles = milesBetween(at, c);
    if (miles < bestMiles) { bestMiles = miles; best = c.id; }
  }
  return best;
}

/**
 * How long a shared spot says someone is at the court it stands on: 2 hours, the server's own limit for it (map_players,
 * migration 204). Up to hit lasts till 10pm, so with no limit here a friend who left in the morning still read "Playing
 * now" there in the evening (sweep Dec 29).
 */
const SPOT_FRESH_MS = 2 * 60 * 60_000;

/** When a friend's spot stops saying they are at its court: the end they chose there ("here till 6:30pm"), else 2 hours after they shared it. Null when its age isn't known (they hide when they were last seen): it then says nothing about now. */
export function atCourtUntil(p: Pick<Placed, 'hereUntil' | 'seenAt'>): string | null {
  if (p.hereUntil) return p.hereUntil;
  const seen = Date.parse(p.seenAt ?? '');
  return Number.isFinite(seen) ? new Date(seen + SPOT_FRESH_MS).toISOString() : null;
}

/**
 * The court a friend on the map is at right now, if any: checked in there, or placed exactly and standing on it (a rough
 * spot never puts anyone at a court), and only while that is fresh (atCourtUntil). A friend the server names at a court
 * ("I'm playing here") is at that one alone: the spot they shared earlier, at another court, no longer counts there.
 * `checkInsOnly`: the server's courts name nobody to this person (court_right_now names friends to adults only), so
 * there is nothing to hold an earlier spot against, and only a check-in the map itself placed counts (sweep Dec 29).
 */
function atCourtNow(p: Placed, courts: Court[], named: Map<ID, Set<string>>, now: Date, checkInsOnly = false): string | undefined {
  if (checkInsOnly && !p.hereUntil) return undefined;
  const at = p.court?.id ?? (p.rough ? undefined : standingOn(p.at, courts));
  if (!at) return undefined;
  const said = named.get(p.user.id);
  if (said) return said.has(at) ? at : undefined;
  const until = atCourtUntil(p);
  return until && Date.parse(until) > now.getTime() ? at : undefined;
}

/** The lit court someone is counted at (its `here`), if any: they show on it, with no pin of their own as well. */
export function litCourtOf(glow: ReadonlyMap<string, CourtGlow> | null | undefined, id: ID): string | undefined {
  for (const [courtId, g] of glow ?? []) if (g.here.has(id)) return courtId;
  return undefined;
}

/** Whether an hour is later today on this phone's clock (an open hit still to come, or under way). */
const today = (iso: string, now: Date) => new Date(iso).toDateString() === now.toDateString();

/**
 * What is on at each court, from what the app may already show: the server's
 * count of who is playing there (court_right_now: strangers only from two up),
 * friends who follow each other with you at it (named there already), you,
 * and the open hits there today that you may see.
 */
export function courtGlows({ courts, courtNow, hits, shown, me, playingAt, users = [], checkInsOnly = false, now = new Date() }: {
  courts: Court[];
  courtNow: Record<string, CourtRightNow>;
  hits: MapModel['hits'];
  shown: Placed[];
  me: ID | null;
  /** Your live session's court, while you are playing there. */
  playingAt?: string | null;
  /** Everyone the app knows, for the faces of friends the server says are there but the map's filter left out. */
  users?: User[];
  /** Someone not known to be an adult: a friend counts at a court only by a check-in there (atCourtNow). */
  checkInsOnly?: boolean;
  now?: Date;
}): Map<string, CourtGlow> {
  // Where the server names each friend right now ("I'm playing here"), of the courts here.
  const named = new Map<ID, Set<string>>();
  for (const c of courts) for (const id of courtNow[c.id]?.friendIds ?? []) named.set(id, (named.get(id) ?? new Set<string>()).add(c.id));
  // Who the map places at each court now (atCourtNow): everyone counts; only friends who follow each other with you may wear a face.
  const placedAt = new Map<string, Set<ID>>();
  const faceAt = new Map<string, Placed[]>();
  for (const p of shown) {
    if (p.user.id === me) continue;
    const at = atCourtNow(p, courts, named, now, checkInsOnly);
    if (!at) continue;
    const set = placedAt.get(at) ?? new Set<ID>();
    set.add(p.user.id);
    placedAt.set(at, set);
    if (p.mutual) faceAt.set(at, [...(faceAt.get(at) ?? []), p]);
  }
  const hitsAt = new Map<string, string[]>();
  for (const h of hits) {
    const id = h.hit.place.id;
    if (!id || !today(h.hit.startsAt, now)) continue;
    hitsAt.set(id, [...(hitsAt.get(id) ?? []), h.hit.startsAt]);
  }
  const byId = new Map(users.map((u) => [u.id, u] as const));
  const out = new Map<string, CourtGlow>();
  const score = new Map<string, number>();
  for (const c of courts) {
    if (out.has(c.id)) continue;
    const row = courtNow[c.id];
    const friendIds = new Set<ID>(row?.friendIds ?? []);
    if (me) friendIds.delete(me);
    const placed = placedAt.get(c.id) ?? new Set<ID>();
    // People on the map off (mapPeople): only the server's anonymous count (2 or more adults, never fewer), the rule
    // strangers already follow, so a lone disc or "1 here" can never point at one particular friend.
    const here = new Set<ID>([...friendIds, ...placed]);
    const others = mapPeopleOn ? Math.max(row?.playing ?? 0, here.size) : row?.playing ?? 0;
    const you = !!row?.youHere || playingAt === c.id;
    const people = others + (you ? 1 : 0);
    const times = (hitsAt.get(c.id) ?? []).sort();
    const counted = glowLevel(people + times.length);
    // Busy or Full said there in the last 90 minutes: at least lit or hot (the higher of the two wins).
    const said = statusGlow(row, now);
    const level = Math.max(counted, said) as GlowLevel | 0;
    if (!level) continue;
    // One or two people: their circles on the court say who and how many, so its words carry no number
    // (Oct 28, owner: "if its 2 or less ppl hitting there. the icons of them should show up instead of it
    // just saying 2ppl"); three or more: the count. The answer lighting it more than they do: "Busy", "Full".
    const label = said > counted && row?.litStatus
      ? NOW_LABEL[row.litStatus]
      : people
        ? people <= 2 ? (you ? 'You’re here' : 'Playing now') : you ? `You + ${others} here` : `${people} here`
        : times.length > 1 ? `${times.length} hits today` : `Hit ${hitShort(times[0], now).replace(/^Today /, '')}`;
    // Faces: friends the map places here (most recently seen first), then friends only the server names here.
    const seen = (faceAt.get(c.id) ?? []).slice().sort((a, b) => (Date.parse(b.seenAt ?? '') || 0) - (Date.parse(a.seenAt ?? '') || 0)).map((p) => p.user);
    const extra = [...friendIds].filter((id) => !seen.some((u) => u.id === id)).map((id) => byId.get(id)).filter((u): u is User => !!u);
    // People on the map off (mapPeople): no friend's face on the court's corner; they count, as strangers' plain discs do.
    out.set(c.id, { level, label, court: c, people, you, friends: mapPeopleOn ? [...seen, ...extra] : [], here, live: false });
    score.set(c.id, level * 1000 + people * 10 + times.length);
  }
  // The liveliest few move; the rest stay still (LIVE_MAX).
  [...out.keys()].sort((a, b) => (score.get(b) ?? 0) - (score.get(a) ?? 0)).slice(0, LIVE_MAX).forEach((id) => { out.get(id)!.live = true; });
  return out;
}

/** At most this many courts are asked about at once (court_right_now takes 50). */
const ASK_MAX = 50;
/** How often a map left open asks again. */
const REFRESH_MS = 3 * 60_000;

/**
 * The courts nearest where the map came to rest (`at`, the model's courtsAt), at most ASK_MAX, as one key. Without it,
 * the middle of the list, as before Dec 20 (that middle could sit miles from the courts on screen: mapModel courtsAt).
 */
export function nearestKey(courts: Court[], at?: { lat: number; lng: number } | null): string {
  const real = courts.filter((c) => isMapCourtId(c.id));
  if (!real.length) return '';
  const mid = at ?? { lat: real.reduce((s, c) => s + c.lat, 0) / real.length, lng: real.reduce((s, c) => s + c.lng, 0) / real.length };
  return real.map((c) => ({ id: c.id, d: milesBetween(mid, c) })).sort((a, b) => a.d - b.d).slice(0, ASK_MAX).map((c) => c.id).sort().join(',');
}

/**
 * The glow of the full map's court pins, asking the server how each is right
 * now as the map comes to rest and every few minutes while it stays open. Null
 * on the still Find Players card and while courts do not light up for you (the
 * map then looks exactly as before). Not on the card: at its zoom a town's
 * courts sit round its name and lines in the middle, so lit badges there piled
 * onto the words and the faces (Oct 27 review); and the card shows people and
 * hits only, courts live on the full map (Oct 3, owner).
 *
 * Except the Community card drawing the full map's pins (the check-in zoom's v5, admins: `card.full`): it glows exactly as
 * the full map will, from the same courts and the same answers (kept in the app, so the full map opens already lit). It
 * asks once for its courts, and again every few minutes only while it is on the screen (`card.seen`).
 */
export function useCourtGlow(model: MapModel, expanded: boolean, shown: Placed[], playingAt?: string | null, card?: { full: boolean; seen: () => boolean; /** false: reads the answers only (the card alive asks for the same courts itself: headingTweaks MAP_ALIVE). */ ask?: boolean }): Map<string, CourtGlow> | null {
  const on = useLightUpCourts() && (expanded || !!card?.full);
  const seen = useRef(card?.seen);
  seen.current = card?.seen;
  const { courtNow, actions, currentUserId, currentUser, users } = useApp();
  const checkInsOnly = !currentUser || notKnownAdult(currentUser);
  // Read when the timer goes, never a reason to ask again.
  const page = useNavigation();
  const navigation = useRef(page);
  navigation.current = page;
  const pool = model.courts;
  const at = model.courtsAt;
  const key = useMemo(() => (on ? nearestKey(pool, at) : ''), [on, pool, at]);
  const { loadCourtsNow, loadLastSeen } = actions;
  const ask = card?.ask !== false;
  useEffect(() => {
    if (!key || !ask) return undefined;
    const ids = key.split(',');
    void loadCourtsNow(ids);
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active' || !(seen.current?.() ?? true)) return;
      void loadCourtsNow(ids);
      // Friends' own spots with them, while the map is the page in front: a friend who had stopped went on reading
      // "Playing now" on a map left open, until the end they had chosen (sweep Dec 29).
      if (navigation.current.isFocused()) void loadLastSeen().catch(() => false);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [key, ask, loadCourtsNow, loadLastSeen]);
  // A friend's time at a court runs out while the map stays open: its light goes then, by itself.
  const clock = useGlowClock(on, shown, courtNow);
  return useMemo(
    () => (on ? courtGlows({ courts: pool, courtNow, hits: model.hits, shown, me: currentUserId, playingAt, users, checkInsOnly }) : null),
    [on, pool, courtNow, model.hits, shown, currentUserId, playingAt, users, checkInsOnly, clock],
  );
}

/** Now, moving on by itself the moment something that lights a court ends: a friend's time there (atCourtUntil), or a Busy or Full (STATUS_GLOW_MS). */
export function useGlowClock(on: boolean, shown: Placed[], courtNow: Record<string, CourtRightNow>): number {
  const ends = useMemo(() => (!on ? [] : [
    ...shown.map(atCourtUntil),
    ...Object.values(courtNow).flatMap((r) => { const at = Date.parse(r.litAt ?? ''); return Number.isFinite(at) ? [new Date(at + STATUS_GLOW_MS).toISOString()] : []; }),
  ]), [on, shown, courtNow]);
  return useOpenClock(ends);
}

/** One short key for a glow map, for a memo's list (the pins redraw only when a court's glow changes). */
export const glowKey = (glow: Map<string, CourtGlow> | null): string =>
  (glow ? [...glow].map(([id, g]) => `${id}:${g.level}:${g.label}:${g.live ? 1 : 0}:${g.friends.map((u) => `${u.id}${u.avatarUrl ?? ''}`).join(',')}`).join('|') : '');
