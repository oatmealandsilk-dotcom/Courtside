import { HoldFace } from '@/components/HoldFace';
import { PRESS_DIM } from '@/theme/press';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import { OpenRing } from '@/components/map/OpenRing';
import { NOTE_SHIFT, NoteBubble, noteRoom } from '@/components/NoteBubble';
import { TipBubble } from '@/components/TipBubble';
import type { ID, LastSeen, User } from '@/data/types';
import { FillDivider, FilledFace } from '@/features/cityBoard/BoardBits';
import type { FillFace } from '@/features/cityBoard/fill';
import { knownCityNear } from '@/data/locations';
import { formatSpotMiles, milesBetween, spotMilesKey } from '@/features/players/geo';
import { appleWouldAsk, appleWouldAskLast } from '@/lib/geo';
import { asSentence } from '@/lib/spoken';
import { IN_TOWN_MILES } from '@/features/players/mapModel';
import { notKnownAdult } from '@/features/players/age';
import { friendUp, friendUpEnds } from '@/features/players/friendUp';
import { isOpenToHit, laterUntil, tillLabel } from '@/features/players/openToHit';
import { isRoughSpot, type LatLng } from '@/features/players/positions';
import { useOpenClock } from '@/features/players/useOpenClock';
import { learned, useTip } from '@/features/tips/tips';
import { show as showToast, withdraw as withdrawToast } from '@/lib/toast';
import { eatClickAfterHold } from '@/lib/eatClick';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { mapPeopleOn, mapWords } from '@/features/players/mapPeople';

const FACE = 52;
/** Every face's slot, yours included, so the faces sit on one even rhythm (yours used to be wider). Wide enough for "You · till midnight" and its dot. */
const ITEM = 86;
/** The row's own padding: it runs out to the screen's edges, the faces starting a little in from the page's margin. */
const ROW_PAD = spacing.lg - 6;
/** Your own face's middle, from the page's left margin: the row's own padding, then half your item, less the margin the row runs out into. */
const MINE_CENTER = ROW_PAD + ITEM / 2 - spacing.lg;
/**
 * Room above the faces for their green halo, which the sideways scroller
 * would otherwise cut off flat. The scroller reaches up into the gap under
 * the heading by as much, so nothing on the page moves.
 */
const HALO = 12;
/** Room below the row, the same way, so nothing under the faces is cut off. Less than the page's 16 between parts, so it never reaches the next one. */
const BELOW = 12;
/** The ring's drawn box (OpenRing: face, gap, ring), a name's line and a caption's. */
const RING_BOX = FACE + 13;
const NAME_LINE = 16;
const META_LINE = 14;
/** A player's item (ring, name, how far, until when): yours is held at the same height, so the row never jumps as you turn on or off. */
const MINE_H = 2 + RING_BOX + 3 + 2 + NAME_LINE + 2 * (3 + META_LINE) + 2;

/** The small row under the map: its padding, so your ring starts on the title's own edge. */
const B_PAD = spacing.lg - (76 - (40 + 13)) / 2;
const NO_FILL: FillFace[] = [];
/** The small row over the map (compact: the iPhone's Community map, COMMUNITY_MAP_LOOK 'overlay'): smaller faces, narrower slots. */
const C_FACE = 42;
const C_ITEM = 68;
/** The small row under the map (belowMap, HOME_LOOK 'map-feed'): a touch smaller. Wide enough for "till midnight" under a face, so no words ever meet the next one's. */
const B_FACE = 40;
const B_ITEM = 76;
/** A regular's slot there: only a first name under it, so narrower. */
const B_REGULAR = 64;
/** The rings drawing one after the other (UpFace): the first wait, the wait while they unwind to draw again, each step, and how many steps at most. */
const WAVE_FIRST_MS = 180;
const WAVE_AGAIN_MS = 460;
const WAVE_STEP_MS = 120;
const WAVE_MOST = 6;

/**
 * The note after I'm free (here and the Open to hit sheet): who can see it. Players who share your profile's town see an
 * adult's ring (useUpToday), so the town is the profile's, never where the phone is; a teen's is friends only.
 */
export function openToHitNote(me: Pick<User, 'ageGroup' | 'location'>): string {
  const town = notKnownAdult(me) ? '' : (me.location ?? '').split(',')[0].trim();
  return town ? `Players in ${town} see you’re up, never where you are.` : 'Friends who follow you back can see it.';
}

/** Someone open to hit, near you: who, how far (not for a friend who only tapped Up to hit), when they were last there, and until when they are open. */
interface Up { user: User; miles?: number; rough: boolean; seenAt?: string; until?: string; /** Free today in your town (not a friend's check-in): their profile's town, never a spot or a distance. */ town?: string }

/**
 * The people near you who are up for a hit today, from the map's own pins
 * and nothing else: someone the map may not show you is never here, and
 * nobody is placed by the city on their profile. Up today means their own
 * "open to hit" is on (the map's `open_until`, or their profile), or, for a
 * friend, that they tapped Up to hit (friendUp; no distance for them). Nearest
 * first, as the distances read, within the map's "in town" reach of `from`:
 * the same spot Near you measures from (where you are, else your profile's
 * city), so the two never disagree. With no spot at all there is no "near",
 * so nobody is listed (and the row says how to fix that).
 */
export function useUpToday({ users, lastSeen, me, from, blockedIds, myTown = '', myTownAt = null, townHere = '', friendsOnly = false }: { users: User[]; lastSeen: Record<ID, LastSeen>; me: ID | null; from: LatLng | null; blockedIds: ID[]; /** Your profile's town ("Raleigh"), for players free today there. */ myTown?: string; /** Where that town is, when known: it counts only while `from` is near it. */ myTownAt?: LatLng | null; /** Away from it: the town you stand in, when known ("Cary", where the big town there is Raleigh). */ townHere?: string; /** A teen: friends only, never strangers. */ friendsOnly?: boolean }): Up[] {
  const { followingIds } = useApp();
  // Every "open until" the row could show, so it looks again the moment the soonest one ends (someone's "till 6pm" goes at 6pm).
  const byId = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const ends = useMemo(() => [...Object.values(lastSeen).flatMap((row) => (row.userId === me ? [] : [row.openUntil, friendUpEnds(row), byId.get(row.userId)?.openToHitUntil])), ...users.flatMap((u) => (u.id !== me && u.openToHitUntil ? [u.openToHitUntil] : []))], [lastSeen, byId, users, me]);
  const now = useOpenClock(ends);
  return useMemo(() => {
    if (!from) return [];
    const list: Up[] = [];
    for (const row of Object.values(lastSeen)) {
      if (row.userId === me || blockedIds.includes(row.userId)) continue;
      const user = byId.get(row.userId);
      if (!user) continue;
      const mapUntil = row.openUntil && Date.parse(row.openUntil) > now ? row.openUntil : undefined;
      const up = isOpenToHit(user) || !!mapUntil;
      if (!up && !friendUp(row, followingIds)) continue;
      const miles = milesBetween(from, row);
      if (miles > IN_TOWN_MILES) continue;
      // Only tapped Up to hit: up, till it ends, as the button tells them friends will see, and never how far.
      if (!up) { list.push({ user, rough: true, seenAt: row.seenAt, until: friendUpEnds(row) ?? undefined }); continue; }
      list.push({ user, miles, rough: isRoughSpot(row), seenAt: row.seenAt, until: laterUntil(isOpenToHit(user) ? user.openToHitUntil : undefined, mapUntil) });
    }
    // Free today in your town (Oct 26, owner: "free to hit in this city"): a player who turned on
    // "I'm free" themselves today, shown by the town on their profile, never a spot or a distance
    // (migration 189: a stranger's live position never reaches the phone). A teen's ring is private
    // to their friends (keep_open_to_hit_private), so never here; a teen sees friends only.
    if (!friendsOnly) {
      const listed = new Set(list.map((u) => u.user.id));
      // Away from home, the big town you are in stands for it (none near: nobody by name alone): with your profile's
      // town, somebody in Los Angeles read as near you while you stood in Cary (sweep Dec 29).
      const away = !!myTownAt && milesBetween(from, myTownAt) > IN_TOWN_MILES;
      // The town you stand in counts as well: its own people read as nobody's to a visitor (sweep Dec 30).
      const mine = (away ? [knownCityNear(from.lat, from.lng)?.name.split(',')[0] ?? '', townHere] : [myTown]).map((t) => t.trim().toLowerCase()).filter(Boolean);
      for (const user of users) {
        if (user.id === me || listed.has(user.id) || blockedIds.includes(user.id) || !isOpenToHit(user)) continue;
        const town = user.location.split(',')[0].trim();
        if (!town) continue;
        const inTown = user.cityAt ? milesBetween(from, user.cityAt) <= IN_TOWN_MILES : mine.includes(town.toLowerCase());
        if (inTown) list.push({ user, rough: true, town, until: user.openToHitUntil });
      }
    }
    // Friends checked in first, in the order the distances read (a rough "~1 mi" never before "0.8 mi"); on a tie,
    // a pin on a court or exact first, then the most recent. Then those free today in town, soonest to end last.
    return list.sort((a, b) => Number(!!a.town) - Number(!!b.town) || Number(a.miles === undefined) - Number(b.miles === undefined) || spotMilesKey(a.miles ?? 0, a.rough) - spotMilesKey(b.miles ?? 0, b.rough)
      || Number(a.rough) - Number(b.rough) || (b.seenAt ?? '').localeCompare(a.seenAt ?? '') || (b.until ?? '').localeCompare(a.until ?? ''));
  }, [byId, users, lastSeen, me, from?.lat, from?.lng, blockedIds, followingIds, now, myTown, myTownAt?.lat, myTownAt?.lng, townHere, friendsOnly]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * "Open to hit" (Oct 5, owner; was "Who's up today"), under the Find Players
 * map: your own "I’m free" first (one tap puts your green ring on until
 * midnight, the same switch as your card on the map; it never turns Location
 * on), then a face for each player near you who is open, with how far and
 * until when ("till 8pm"). A face opens the map on them, their card up.
 *
 * Once on, one line under your ring: "You · till midnight" (Oct 24, owner: "Instead
 * of your open just one line that says free today"). Your time and
 * distance: hold your ring, or tap that line. Either opens the sheet. The first tap on your ring shows
 * the tip about holding, but never alongside the "Turn on Location" note:
 * one thing on screen at a time, so with that note up the tip waits for a
 * later tap.
 *
 * For a teen (migration 78) it is the same row, between friends only: the
 * faces are friends who follow each other with them, and their own ring is
 * seen only by those friends; the words say so.
 */
/**
 * Under the map (UpToday's `belowMap`): the line beside Open to hit's title. It names a town only as one every stranger
 * in the row chose (the Apple reply: "I'm free today" shows with the town they chose): "free in" the players' own when
 * they all chose the same one, or yours when only friends' check-ins are in it (each within the map's "in town" reach of
 * you). Strangers from neighbouring towns together (Santa Monica, Pasadena…): "free near" yours, never one of theirs for
 * everyone; with no town of yours, '' (the row says "N near you"). `saysPlayers` (Community as one page, DISCOVER): it
 * names what it counts, "5 players free in Los Angeles", so it never reads as the map label's "7 open hits" told twice.
 * `townIsMap` (headingTweaks 1C: `town` is the town the map above names, big): the screen never names two towns, so
 * players who all chose another town (Raleigh's, under a map that says Cary) are "free near Cary".
 */
export function upFreeLine(people: Up[], town: string | undefined, saysPlayers = false, townIsMap = false): string {
  const n = saysPlayers ? `${people.length} ${people.length === 1 ? 'player' : 'players'}` : people.length;
  const towns = [...new Set(people.flatMap((p) => (p.town ? [p.town] : [])))];
  const mine = town?.trim();
  if (towns.length === 1) return townIsMap && mine && towns[0].trim().toLowerCase() !== mine.toLowerCase() ? `${n} up near ${mine}` : `${n} up in ${towns[0]}`;
  if (!towns.length && mine) return `${n} up in ${mine}`;
  if (towns.length > 1 && mine) return `${n} up near ${mine}`;
  return '';
}

export const UpToday = memo(function UpToday({ me, people, teen = false, locationOn, checkedIn = false, checkedInUntil, onCheckOut, finding = false, onLocation, onCheckIn, onToggle, fill = NO_FILL, fillTitle, compact = false, belowMap = false, town, saysPlayers = false, townIsMap = false, cap, calm = false, ringRef }: { me: User; people: Up[];
  /**
   * Put on your own ring and its "I'm free": the tutorial's first tip lights only that and points at it (Dec 15, fix 4,
   * owner: "Do what u think is best"), never the whole row (useTourTarget('map-lead') in discuss.tsx).
   */ ringRef?: (node: View | null) => void;
  /**
   * At most this many faces after your own (players first, then the regulars), then a "+N more" pill that opens the whole
   * row in place (headingTweaks 2B, Nov 30, owner: "The bottom is too many circle looking"). Unset: everyone, as always.
   */ cap?: number;
  /** The iPhone's Community map (COMMUNITY_MAP_LOOK 'overlay'): the row laid over the map's foot, small (a smaller title, smaller faces, first names only, never a distance). */ compact?: boolean;
  /**
   * With `compact`: the small row right under the map, on the page's own ground rather than over the map (HOME_LOOK
   * 'map-feed'; Apple 5.1.2(i), as told to Apple on Oct 27: "The map never shows a stranger's face or name", and outside
   * the map "I'm free today" is shown with the town they chose). It runs to the screen's edges as the page's row does;
   * the line beside its title carries the town for everyone ("5 free in Los Angeles", when every stranger in it chose
   * that town; "5 free near Los Angeles" when they chose neighbouring ones), the faces first names only, never a distance.
   */ belowMap?: boolean;
  /** With `belowMap`: your town (board city or profile), for that line when only friends are in it, or "free near" it when strangers chose different towns. */ town?: string;
  /** With `belowMap` (Community as one page, DISCOVER): that line names what it counts ("5 players free in Los Angeles"): upFreeLine. */ saysPlayers?: boolean;
  /** `town` is the town the map above names (headingTweaks 1C): the line never names another one (upFreeLine). */ townIsMap?: boolean;
  /**
   * With `belowMap` (headingTweaks OPEN_TO_HIT_POLISH, Nov 30, owner: "This part looks a little bit rough"): nobody up, the
   * line beside your face at regular weight (it was nearly as strong as "I'm free", the one thing to tap; "Turn
   * on Location" keeps its strong green), and its room grows with larger text rather than spilling over the title above;
   * once you're on, "You · till midnight" under your ring is whole (the small row's slot cut it to "Free t…").
   */ calm?: boolean;
  /** City boards (migration 196; round 3 of the approved design): your home city's regulars after the ringed faces, so the row never looks empty. Empty while city boards are off for you. */ fill?: FillFace[];
  /** The row's title while nobody is up and the regulars fill it ("Most active in Los Angeles"). */ fillTitle?: string; /** Not known to be an adult, with the map's teen rule on: friends only. */ teen?: boolean; locationOn: boolean; /** Checked in on the map (migration 189): your ring shows there, for friends. */ checkedIn?: boolean; /** Until when Up to hit is on. */ checkedInUntil?: string | null; /** Up to hit is on: turns it off, with your ring. */ onCheckOut?: () => void; /** Location is on, but this phone has no spot yet: the row says it is looking. */ finding?: boolean; /** Location off and no spot of yours: the way to give one. */ onLocation?: () => void | Promise<void>; /** Not checked in: the "Check in" on the note that says your ring is not on the map yet. */ onCheckIn?: () => void; /** Resolves false when the ring did not go on (a teen who closed "Who can see you?" without an answer). */ onToggle: (on: boolean) => Promise<boolean> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { hitNotes, hitNotesReady } = useApp();
  // headingTweaks 2B (`cap`): the first few faces, then "+N more" until it is tapped.
  const [allShown, setAllShown] = useState(false);
  const capped = cap !== undefined && !allShown && people.length + fill.length > cap;
  const shownPeople = capped ? people.slice(0, cap) : people;
  const shownFill = capped ? fill.slice(0, Math.max(0, (cap ?? 0) - people.length)) : fill;
  const moreCount = people.length + fill.length - shownPeople.length - shownFill.length;
  // Sizes: the page's own, or the small row over the map (compact).
  const face = compact ? (belowMap ? B_FACE : C_FACE) : FACE;
  const item = compact ? (belowMap ? B_ITEM : C_ITEM) : ITEM;
  const itemW = compact ? { width: item } : null;
  // (calm) The empty line's room: out to the page's right margin, so larger text wraps less (never under today's 210).
  const { width: winW } = useWindowDimensions();
  const calmWidth = Math.max(210, winW - spacing.lg - (belowMap ? B_PAD : ROW_PAD) - item - 2);
  // Your own held at a player's height: a ring and a name in the small row.
  const mineH = compact ? { minHeight: 2 + face + 13 + 3 + 2 + NAME_LINE + 3 + META_LINE + 2 } : null;
  // Under the map (belowMap): the line beside the title (upFreeLine); with no town of yours, "near you".
  const freeLine = useMemo(() => (belowMap ? upFreeLine(people, town, saysPlayers, townIsMap) : ''), [belowMap, people, town, saysPlayers, townIsMap]);
  // Your ring goes out by itself at the time you picked.
  useOpenClock([me.openToHitUntil, checkedInUntil]);
  // Lit by your ring, or by Up to hit on the map: one face, so it never asks you to turn on what the map says is on.
  const ringOn = isOpenToHit(me);
  const up = ringOn || checkedIn;
  const till = up ? tillLabel(laterUntil(ringOn ? me.openToHitUntil : undefined, checkedIn ? checkedInUntil : undefined)) : null;
  // The short notes (hit-note): room over the faces for them only while someone has one, or you could write one.
  const myNote = up ? hitNotes[me.id] : undefined;
  const notes = shownPeople.flatMap((p) => hitNotes[p.user.id] ?? []).concat(myNote ?? []);
  const room = (up && hitNotesReady) || notes.length ? noteRoom(notes, item) : 0;
  // Each time you turn on, the rings of everyone else who is up draw themselves again, one after the other.
  const [wave, setWave] = useState(0);
  const upWas = useRef(up);
  useEffect(() => {
    if (up && !upWas.current) setWave((n) => n + 1);
    upWas.current = up;
  }, [up]);
  // A tap on your own ring brings the tip (holding it is how you edit), unless the Location note is up then.
  const [tapped, setTapped] = useState(false);
  const holdTip = useTip('hold-to-edit', tapped);
  // An iPhone or iPad where the Location link brings Apple's own question next (Apple 5.1.1(iv), Nov 20): the link says
  // "Continue", never "Turn on Location". Read again when the app comes back (Apple's question closing does that).
  // Starts on the last read, so a phone that already answered Apple never shows "Continue" for a moment.
  const [appleNext, setAppleNext] = useState(appleWouldAskLast);
  const offering = !!onLocation;
  useEffect(() => {
    if (Platform.OS !== 'ios' || !offering) return undefined;
    let on = true;
    const look = () => { void appleWouldAsk().then((would) => { if (on) setAppleNext(would); }); };
    look();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') look(); });
    return () => { on = false; sub.remove(); };
  }, [offering]);
  // The link's tap, then a fresh read once it is over: after Don't Allow the link never stays on "Continue".
  const askLocation = () => {
    if (!onLocation) return;
    void Promise.resolve(onLocation()).finally(() => { if (Platform.OS === 'ios') void appleWouldAsk().then(setAppleNext); });
  };
  // Each tap's turn, and the note "You're open to hit" while it is up: a tap undone by a quicker one (two taps,
  // the ring back off) never says it, and a note already up is taken back when a later tap turns the ring off.
  const turn = useRef(0);
  const upNote = useRef<number | null>(null);
  const flip = () => {
    const next = !up;
    const tap = ++turn.current;
    haptics.tap();
    if (!next && upNote.current !== null) { withdrawToast(upNote.current); upNote.current = null; }
    // Up, but not on the map (not checked in, migration 189): say so, with the one tap that fixes it. Only once the ring is really on.
    const noting = next && !checkedIn;
    if (!noting) setTapped(true);
    // Off is off: your pin on friends' maps goes with it.
    if (!next && checkedIn) onCheckOut?.();
    if (!next && !ringOn) return;
    void onToggle(next).then(async (on) => {
      if (on && noting) {
        // Its Up to hit button only when that tap would not bring Apple's location question (Apple 5.1.1(iv), Nov 12):
        // a note that slides away may not lead to it. Up to hit itself still asks Apple first.
        const leads = !!onCheckIn && !(await appleWouldAsk());
        if (turn.current !== tap) return;
        upNote.current = showToast({
          title: 'You’re up to hit',
          body: openToHitNote(me),
          icon: 'navigate-outline',
          ...(leads && onCheckIn ? { action: { label: 'Show my pin', onPress: onCheckIn } } : {}),
        });
      }
    });
  };
  // Holding it, or its "You · till midnight": until when, and how far.
  const edit = () => {
    haptics.tap();
    learned('hold-to-edit');
    router.push('/open-to-hit');
  };
  const held = () => {
    // In a browser the lifted finger clicks whatever is under it by then: never the sheet that just opened.
    eatClickAfterHold();
    edit();
  };
  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={[styles.head, compact && styles.headCompact]}>
        {/* City boards (round 3): "Most active in Los Angeles" while the regulars fill an empty row; otherwise exactly as before. */}
        {!people.length && fill.length && fillTitle
          ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.title, compact && styles.titleCompact, styles.titleFit]}>{fillTitle}</Text>
          : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.title, compact && styles.titleCompact]}>Up to hit</Text>}
        {people.length ? <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={belowMap ? 1 : undefined} style={[styles.count, belowMap && styles.countFit]}>{freeLine || `${people.length} near you`}</Text> : null}
      </View>
      <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, compact && !belowMap && styles.rowCompact, compact && belowMap && styles.rowBelow, room ? { paddingRight: ROW_PAD + NOTE_SHIFT } : null]} style={[styles.scroll, compact && !belowMap && styles.scrollCompact]}>
        {/* Your own: the ring is the switch; once on, the "You · till midnight" under it opens the sheet. Two presses one above the other, never one inside the other. */}
        <View style={[styles.item, styles.mine, itemW, mineH, { paddingTop: 2 + room, minHeight: (mineH?.minHeight ?? MINE_H) + room }]}>
          {up && hitNotesReady ? <NoteBubble note={myNote} item={item} room={room} label={myNote ? `Your note: ${myNote}. Change it` : 'Add a note'} onPress={() => { haptics.tap(); router.push('/hit-note'); }} /> : null}
          <Pressable ref={ringRef} collapsable={false} accessibilityRole="switch" accessibilityState={{ checked: up }} accessibilityLabel={up ? `You’re up to hit${till ? ` ${till}` : ''}. Turn off` : 'Up to hit. Turn on'} accessibilityHint="Hold to edit your time and distance" accessibilityActions={[{ name: 'longpress', label: 'Edit your time and distance' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'longpress') edit(); }} onPress={flip} onLongPress={held} delayLongPress={400} style={({ pressed }) => [styles.face, pressed && styles.pressed]}>
            <View>
              <OpenRing open={up} size={face} hairline halo="small"><Avatar name={me.name} seed={me.avatarSeed} uri={me.avatarUrl} size={face} /></OpenRing>
              {up ? null : <Animated.View entering={FadeIn.duration(160)} style={styles.plus}><Ionicons name="add" size={14} color={colors.bg} /></Animated.View>}
            </View>
            {up ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>Up to hit</Text>}
          </Pressable>
          {/* On: one line where a player's name sits, ink words after a small green dot (green words were too faint on the court palettes).
              44pt to tap, all of it below the switch, so a near miss never turns your ring off. */}
          {up ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`You, up to hit${till ? ` ${till}` : ''}. Change your time and distance`} hitSlop={{ left: 8, right: 8 }} onPress={edit} style={({ pressed }) => [styles.freeLink, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.nameIn]} numberOfLines={1}>You</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.meta, styles.metaUp]} numberOfLines={1}>{till ?? 'Up now'}</Text>
            </Pressable>
          ) : null}
        </View>
        {shownPeople.map((p, i) => <UpFace key={p.user.id} p={p} note={hitNotes[p.user.id]} room={room} order={i} wave={wave} face={face} item={compact ? item : undefined} compact={compact} styles={styles} />)}
        {/* City boards (round 3): then your city's regulars, plain (the ring only ever means up today), each with when they usually play. A tap opens their profile. */}
        {shownFill.length ? <View style={{ paddingTop: room }}><FillDivider size={face} /></View> : null}
        {shownFill.map((f) => <FilledFace key={f.user.id} face={f} size={face} width={compact ? (belowMap ? B_REGULAR : C_ITEM) : item} bare={compact} top={2 + room} onPress={() => router.push(`/user/${f.user.id}`)} />)}
        {/* headingTweaks 2B: the rest behind one quiet pill (a word, not another face), level with the faces' middles. */}
        {capped && moreCount > 0 ? (
          <View style={[styles.moreSlot, { height: face + 13 + 4, marginTop: room }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Show ${moreCount} more`} hitSlop={8} onPress={() => { haptics.tap(); setAllShown(true); }} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.moreText}>{`+${moreCount} more`}</Text>
            </Pressable>
          </View>
        ) : null}
        {!people.length && !fill.length ? (
          <View style={[styles.empty, compact && (calm ? { height: 'auto', minHeight: face + 18, maxWidth: calmWidth } : { height: face + 18 }), { marginTop: room }]}>
            {onLocation ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`${teen ? 'See which friends are up' : 'See who’s up near you'}. ${appleNext ? 'Continue' : 'Turn on Location'}`} onPress={askLocation} hitSlop={6} style={({ pressed }) => pressed && styles.pressed}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.emptyText, calm && styles.emptyTextCalm]}>{teen ? 'See which friends are up.' : 'See who’s up near you.'}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.emptyLink}>{appleNext ? 'Continue' : 'Turn on Location'}</Text>
              </Pressable>
            ) : finding ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.emptyText, calm && styles.emptyTextCalm]}>Finding you…</Text>
              // Who is missing, in the section's own words, then (your ring off) what the "+" on your face is for.
              : (
                <>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.emptyText, calm && styles.emptyTextCalm]}>{teen ? 'No friends up near you yet' : 'No one’s up near you yet'}</Text>
                  {up ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.emptyHint}>Tap your face when you want a hit</Text>}
                </>
              )}
          </View>
        ) : null}
      </ScrollView>
      {/* Over the row, pointing down at your own face (the hand that tapped it is below). */}
      <TipBubble tip="hold-to-edit" shown={holdTip.shown} onClose={holdTip.close} pointer="down" pointerInset={(compact ? (belowMap ? B_PAD : ROW_PAD) + item / 2 - spacing.lg : MINE_CENTER) - 6} on="page" style={styles.tip} />
      </View>
    </View>
  );
});

/**
 * One player in the row, drawn on its own (memo): the row drawing again for a tip (useTip hears every tip on the page)
 * leaves the faces alone, so they measure themselves for their slide only when they really move (on the website each
 * measure lays the page out again, and the row stalled a scroll for a tenth of a second when a tip came up).
 */
const UpFace = memo(function UpFace({ p, note, room, face, item, compact, order, wave, styles }: { p: Up; /** Their short note. */ note?: string; /** The room over every face for the notes. */ room: number; /** Its place in the row: the rings draw one after the other. */ order: number; /** Goes up each time you turn on. */ wave: number; face: number; /** The small row's slot width; unset on the page's row. */ item?: number; compact: boolean; styles: typeof styleDefinitions }) {
  const itemW = item !== undefined ? { width: item } : null;
  const theirs = tillLabel(p.until);
  // The ring draws itself in turn as the row appears, and again when you turn on (not for Reduce Motion: simply there).
  const reduce = useReducedMotion();
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (reduce) { setDrawn(true); return undefined; }
    setDrawn(false);
    const t = setTimeout(() => setDrawn(true), (wave ? WAVE_AGAIN_MS : WAVE_FIRST_MS) + Math.min(order, WAVE_MOST) * WAVE_STEP_MS);
    return () => clearTimeout(t);
  }, [wave, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  // A friend's check-in: how far. Anyone else: only the town they chose ("Raleigh"), never a distance.
  const far = p.town ? p.town : p.miles !== undefined ? formatSpotMiles(p.miles, p.rough) : null;
  const open = () => (p.town || !mapPeopleOn ? router.push(`/user/${p.user.id}`) : router.push({ pathname: '/map', params: { user: p.user.id } }));
  return (
    <Animated.View entering={FadeIn.duration(220)} layout={LinearTransition.duration(220)} style={{ paddingTop: room }}>
      {note ? <NoteBubble note={note} item={item ?? ITEM} room={room} label={`${p.user.name.split(' ')[0]}’s note: ${asSentence(note)} Read it`} onPress={() => { haptics.tap(); router.push({ pathname: '/hit-note', params: { user: p.user.id } }); }} /> : null}
      <Pressable accessibilityRole="link" accessibilityLabel={p.town ? `${p.user.name}, up to hit in ${p.town}${theirs ? `, ${theirs}` : ''}. Open profile` : `${p.user.name}, up to hit${theirs ? ` ${theirs}` : ''}${far && !compact ? `, ${far}` : ''}. ${mapWords('Show on the map', 'Open profile')}`} onPress={open} style={({ pressed }) => [styles.item, itemW, styles.face, pressed && styles.pressed]}>
        <HoldFace nested onPress={open}><OpenRing open={drawn} size={face} hairline halo="small"><Avatar name={p.user.name} seed={p.user.avatarSeed} uri={p.user.avatarUrl} size={face} ring={p.user.isCoach} /></OpenRing></HoldFace>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{p.user.name.split(' ')[0]}</Text>
        {/* How far, then until when ("till 8pm"): two short lines, so neither is cut off. */}
        {far && !compact ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{far}</Text> : null}
        {theirs || compact ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.meta, styles.metaUp]} numberOfLines={1}>{theirs ?? 'Up now'}</Text> : null}
      </Pressable>
    </Animated.View>
  );
});

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: spacing.xs },
  title: { ...typography.title, color: colors.text },
  // The small row over the map (compact): the title at a heading's size, and the faces close under it.
  wrapCompact: { gap: spacing.xs },
  headCompact: { paddingTop: 0 },
  titleCompact: { ...typography.heading },
  titleFit: { flexShrink: 1 },
  // Under the map: "5 free in Los Angeles" on the title's line, giving way (cut at its end) before the title does.
  countFit: { flexShrink: 1, marginLeft: spacing.md, textAlign: 'right' },
  count: { ...typography.small, color: colors.textMuted },
  // Runs to the screen's edges, the way the stories rail does, and a little above and below the
  // faces' line (into the gaps around it), so the halos and your "You · till midnight" are never cut off.
  scroll: { marginHorizontal: -spacing.lg, marginTop: -HALO, marginBottom: -BELOW },
  row: { paddingHorizontal: ROW_PAD, paddingTop: HALO, paddingBottom: BELOW, gap: 2, alignItems: 'flex-start' },
  // The small row over the map (compact) sits in a panel 8 in from the screen's edges, with 8 of its own each side: the
  // faces run out to the panel's edges, never past them (nothing clips the panel, so a tip over the row shows whole),
  // the first slot 10 in from the screen's edge, as in the page's row.
  scrollCompact: { marginHorizontal: -spacing.sm },
  rowCompact: { paddingHorizontal: ROW_PAD - (spacing.lg - spacing.sm) },
  rowBelow: { paddingHorizontal: B_PAD },
  item: { width: ITEM, alignItems: 'center', paddingVertical: 2 },
  face: { alignItems: 'center', gap: 3 },
  pressed: { opacity: PRESS_DIM },
  plus: { position: 'absolute', right: 2, bottom: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.text, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  // Your item, held at a player's height (MINE_H).
  mine: { minHeight: MINE_H },
  // "You" and until when, where a player's name and time sit; its 44pt runs on down inside your item.
  freeLink: { marginTop: 5, height: 44, marginBottom: NAME_LINE + 3 + META_LINE - 44, alignItems: 'center', gap: 3 },
  name: { ...typography.smallStrong, color: colors.text, marginTop: 2, flexShrink: 1 },
  nameIn: { marginTop: 0 },
  meta: { ...typography.caption, letterSpacing: 0, color: colors.textMuted, ...font('500') },
  // Until when: in ink, so who is up reads stronger than the regulars beside them.
  metaUp: { color: colors.text },
  empty: { justifyContent: 'center', height: FACE + 18, paddingLeft: spacing.sm, maxWidth: 210 },
  emptyText: { ...typography.small, ...font('500'), color: colors.text },
  // OPEN_TO_HIT_POLISH (calm): regular weight, so "I'm free" under your face is the one strong word in the row.
  emptyTextCalm: { ...font('400') },
  emptyHint: { ...typography.small, color: colors.textMuted, marginTop: 2 },
  emptyLink: { ...typography.smallStrong, color: colors.brand, marginTop: 2 },
  tip: { bottom: '100%', left: 0, right: 0, alignItems: 'flex-start' },
  // headingTweaks 2B: "+N more" after the first faces.
  moreSlot: { justifyContent: 'center', paddingLeft: spacing.xs, paddingRight: spacing.sm },
  more: { height: 32, paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  moreText: { ...typography.smallStrong, color: colors.text },
});
