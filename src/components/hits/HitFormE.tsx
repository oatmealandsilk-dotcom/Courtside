import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { Avatar, Toggle } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { CourtMapThumb } from '@/components/map/CourtMapThumb';
import { MapCreditDot } from '@/components/map/MapCreditDot';
import { InkButton } from '@/components/plain/Plain';
import { PEEK_CARD_W, PeekCardBody } from '@/components/place/CourtsNearPeek';
import { surfaceTint } from '@/components/place/SurfaceTag';
import type { HitRequest, User } from '@/data/types';
import { spotsFor } from '@/features/hits/audience';
import { FLEXIBLE_LINE, FLEXIBLE_TITLE } from '@/features/hits/flexible';
import { FORMAT_LABEL, hitShort, levelText } from '@/features/hits/format';
import { useHitsClock } from '@/features/hits/useHitsClock';
import { useJoinHit } from '@/features/hits/useJoinHit';
import { canSeeHitAt, hitsAtCourt, openHits } from '@/features/hits/visible';
import { labelOf } from '@/features/places/courtName';
import { courtSurfaceOf, courtSurfaceWord } from '@/features/places/courtSurface';
import { useLoadedSurface, type Court, type CourtRow } from '@/features/players/courts';
import { awayWords, formatMiles } from '@/features/players/geo';
import { clockWords } from '@/features/players/openToHit';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, oneLine, radius, readsOn, spacing, typography, withAlpha } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The "Schedule a hit" page, look E: court and time first (Dec 16, owner: "b is a bit better, still need this to be
 * alot better"). The two choices that change every time are drawn as things rather than form rows: the court as its
 * own map (CourtMapThumb, the court card's picture) and the day as a week and a grid of hours, where a face marks a hit
 * already up at that court so joining it beats posting a twin. The rest (game, level, players, who sees it, the note)
 * sits compactly under a dotted break. The page (app/hit-request/new.tsx) keeps every bit of state and every rule;
 * these are only its pieces.
 */

/**
 * The theme's brand for small words where it reads (4.5:1) on every `fill` given; else its link colour (the same hue,
 * deeper: Melbourne's sky blue, Paris's clay on its own tint), else its ink. Read as it draws: `colors` is the live
 * palette, so it is never put in a style sheet.
 */
export function brandOn(...fills: string[]): string {
  for (const ink of [colors.brand, colors.link]) if (fills.every((f) => readsOn(ink, f))) return ink;
  return colors.text;
}

/** The court's map band: tall enough to read as a place, short enough that the week and hours still open in view. */
const BAND_H = 116;
/** How close in: the court's own block and paths (Start a session's). */
const BAND_ZOOM = 16;
/** A court card in the strip: Courts near you's own width, so a long name ("Bellwood Recreation Center") takes two whole lines. */
const PEEK_W = PEEK_CARD_W;
const PEEK_MAP_H = 76;
/** The hours' rows: the part of the day in the gutter, four hours to a row (6am to 9pm). */
const PARTS = ['Morning', 'Midday', 'Afternoon', 'Evening'] as const;
/** Start a session's pin, a drop with the court's badge in its head (same drawing, its own size here). */
const PIN_W = 34;
const PIN_H = 45;
const PIN_PATH = 'M17 42 C12.2 35.8 2.7 27.7 2.7 17 A14.3 14.3 0 1 1 31.3 17 C31.3 27.7 21.8 35.8 17 42 Z';
const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/* --------------------------------- Where --------------------------------- */

/**
 * The court once it is chosen: its map across the column with the pin on it, and under it the name, how far, how many
 * courts, what surface, lights. Flexible and a place only typed have no spot, so a drawn court stands where the map
 * would be. "Change" puts the nearest courts back.
 */
export function CourtHeader({ place, court, miles, onChange }: {
  place: HitRequest['place'];
  /** The court as the courts list knows it (count, lights, surface), when it is there. */
  court?: Court;
  miles: number | null;
  onChange: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const [w, setW] = useState(0);
  const [real, setReal] = useState(false);
  const loadedSurface = useLoadedSurface(place.id);
  const spot = !place.flexible && typeof place.lat === 'number' && typeof place.lng === 'number' ? { lat: place.lat, lng: place.lng } : null;
  const surface = courtSurfaceWord({ surface: court?.surface ?? loadedSurface, playerSurface: court?.playerSurface });
  const meta = place.flexible ? FLEXIBLE_LINE
    : !spot ? 'The place you typed'
      : [miles !== null ? awayWords(miles) : null, court && court.count > 1 ? `${court.count} courts` : null, surface, court?.lit ? 'lights' : null].filter(Boolean).join(' · ');
  const name = place.flexible ? FLEXIBLE_TITLE : place.name;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.header}>
      <View style={styles.band} onLayout={(e) => { const next = Math.round(e.nativeEvent.layout.width); if (next && next !== w) setW(next); }}>
        {spot ? (
          <>
            {w ? <CourtMapThumb lat={spot.lat} lng={spot.lng} width={w} height={BAND_H} zoom={BAND_ZOOM} onShown={setReal} /> : null}
            <CourtPin />
            {/* The map's credit, as quiet as on Courts near you's cards: the small ⓘ, its words on a tap. */}
            {real ? <MapCreditDot style={styles.credit} size={10} fontSize={6.5} /> : null}
          </>
        ) : <CourtArt height={BAND_H} icon={place.flexible ? 'chatbubbles' : 'location'} />}
      </View>
      <View style={styles.nameRow}>
        <View style={styles.nameWords}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.courtName} numberOfLines={2} accessibilityRole="header">{name}</Text>
          {meta ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.courtMeta} numberOfLines={2}>{meta}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Change where: ${name}`} hitSlop={8} onPress={onChange} style={({ pressed }) => [styles.change, pressed && styles.dim]}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.changeText, { color: brandOn(colors.bg) }]}>Change</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

/** The court's pin, its point on the middle of the map. */
function CourtPin() {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View pointerEvents="none" style={styles.pin}>
      <View style={[styles.pinGround, { backgroundColor: withAlpha(colors.court, 0.38) }]} />
      <Svg width={PIN_W} height={PIN_H} viewBox={`0 0 ${PIN_W} ${PIN_H}`}>
        {/* A mark over the map keeps a plain dark shadow, as Start a session's pin: the map is its ground. */}
        <Path d={PIN_PATH} fill="rgba(0, 0, 0, 0.2)" transform="translate(0 1.4)" />
        <Path d={PIN_PATH} fill={colors.court} stroke={colors.surface} strokeWidth={2.2} strokeLinejoin="round" />
      </Svg>
      <View style={styles.pinBadge}><CourtGlyph size={12} color={colors.surface} /></View>
    </View>
  );
}

/**
 * A court drawn from above, for a place with no spot on the map (Flexible, a place typed): its lines in the page's
 * strong tan on a quiet ground, the net across the middle, and in the centre what the place is (a chat, a pin).
 */
export function CourtArt({ height, icon }: { height: number; icon: 'chatbubbles' | 'location' }) {
  const styles = useThemedStyles(styleDefinitions);
  const line = withAlpha(colors.borderStrong, 0.75);
  return (
    <View style={[styles.art, { height }]} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 300 100" preserveAspectRatio="xMidYMid slice">
        <Rect x={0} y={0} width={300} height={100} fill={colors.surfaceAlt} />
        {/* A court lying across the band: doubles box, singles lines, service boxes, the net. */}
        <Rect x={40} y={14} width={220} height={72} rx={2} fill="none" stroke={line} strokeWidth={1.6} />
        <Line x1={40} y1={23} x2={260} y2={23} stroke={line} strokeWidth={1.1} />
        <Line x1={40} y1={77} x2={260} y2={77} stroke={line} strokeWidth={1.1} />
        <Line x1={92} y1={23} x2={92} y2={77} stroke={line} strokeWidth={1.1} />
        <Line x1={208} y1={23} x2={208} y2={77} stroke={line} strokeWidth={1.1} />
        <Line x1={92} y1={50} x2={208} y2={50} stroke={line} strokeWidth={1.1} />
        <Line x1={150} y1={8} x2={150} y2={92} stroke={line} strokeWidth={2.2} />
      </Svg>
      <View style={styles.artBadge}><Ionicons name={icon} size={18} color={colors.brand} /></View>
    </View>
  );
}

/** The open hits this person may see (the Find Players filters), for the strip's "Tmrw 9am" and the hours' faces. */
function useSeenHits(): HitRequest[] {
  const { hitRequests, users, followingIds, currentUserId, blockedIds, mutedIds, seeing } = useApp();
  const clock = useHitsClock(hitRequests);
  return useMemo(() => {
    const usersById = new Map(users.map((u) => [u.id, u]));
    return openHits(hitRequests, { blockedIds, mutedIds }).filter((h) => canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing }));
  }, [hitRequests, users, followingIds, currentUserId, blockedIds, mutedIds, seeing, clock]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** No court yet: the nearest courts as small maps (Courts near you's map peek), each with its soonest open hit. A tap chooses it. */
export function CourtStrip({ rows, onPick }: { rows: CourtRow[]; onPick: (c: Court) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const seen = useSeenHits();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripRow} keyboardShouldPersistTaps="handled">
      {rows.map(({ c, miles }) => {
        const next = hitsAtCourt(seen, c)[0];
        const hit = next ? hitShort(next.startsAt).replace(/^Tomorrow/, 'Tmrw') : null;
        const kind = courtSurfaceOf(c);
        const meta = [formatMiles(miles), c.count > 1 ? `${c.count} courts` : null].filter(Boolean).join(' · ');
        return (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={[labelOf(c), meta, hit ? `open hit ${hit}` : null].filter(Boolean).join(', ')}
            onPress={() => onPick(c)} style={({ pressed }) => [styles.peek, pressed && styles.shrink]}>
            <PeekCardBody name={labelOf(c)} lat={c.lat} lng={c.lng} meta={meta} kind={kind} tint={surfaceTint(kind)} hit={hit} draw width={PEEK_W} mapHeight={PEEK_MAP_H} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Flexible, as a quiet row under the courts, always in view (it was the strip's last card, off the edge of a phone):
 * no court yet, whoever joins picks it with you in the chat.
 */
export function FlexibleRow({ onPress }: { onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${FLEXIBLE_TITLE}. ${FLEXIBLE_LINE}`} onPress={onPress}
      style={({ pressed }) => [styles.flexRow, pressed && styles.rowPressed]}>
      <View style={styles.flexGlyph}><Ionicons name="chatbubbles-outline" size={18} color={colors.textMuted} /></View>
      <View style={styles.flexWords}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.flexName}>{FLEXIBLE_TITLE}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>{FLEXIBLE_LINE}</Text>
      </View>
    </Pressable>
  );
}

/* --------------------------------- When ---------------------------------- */

/** The answer, as the When part's own heading: "Tomorrow at 6pm". Each new answer rolls up into place. */
export function WhenHeading({ words, nudged }: { words: string; nudged?: 'brand' | 'danger' | null }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  // A new answer comes up from just under its line: a transform on the words alone, never a fade on anything around them.
  const lift = useSharedValue(0);
  const first = React.useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (still) return;
    lift.value = 7;
    lift.value = withTiming(0, { duration: 220, easing: EASE });
  }, [words, lift]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return (
    <View style={styles.whenHeadWords} accessible accessibilityRole="header" accessibilityLabel={`When: ${words}`}>
      <Animated.Text {...oneLine(TextScale.TITLE, 0.8)} style={[styles.heading, nudged === 'brand' && { color: brandOn(colors.bg) }, nudged === 'danger' && styles.nudgedDanger, roll]}>
        {words}
      </Animated.Text>
    </View>
  );
}

/** On the hour or half past: two small pills on the heading's line, the chosen one in the page's picked look. */
export function HalfSwitch({ half, onChange }: { half: boolean; onChange: (half: boolean) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.pills} accessibilityRole="radiogroup" accessibilityLabel="Minutes past the hour">
      {([false, true] as const).map((v) => {
        const on = v === half;
        return (
          <Pressable key={String(v)} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={v ? 'Half past' : 'On the hour'}
            hitSlop={{ top: 4, bottom: 4 }} onPress={() => onChange(v)} style={({ pressed }) => [styles.pill, styles.halfPill, on && styles.chosen, pressed && !on && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, on && styles.pillTextOn]}>{v ? ':30' : ':00'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface DayChoice { value: number; top: string; main: string; a11y: string; hits: number }

/** The week, all of it in view: today (while there is time left) and the six days after, a dot under a day with hits at the court. */
export function WeekRow({ days, value, onChange }: { days: DayChoice[]; value: number; onChange: (d: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.week} accessibilityRole="radiogroup" accessibilityLabel="Day">
      {days.map((d) => {
        const on = d.value === value;
        return (
          <Pressable key={d.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }}
            accessibilityLabel={`${d.a11y}${d.hits ? `, ${d.hits} open ${d.hits === 1 ? 'hit' : 'hits'} here` : ''}`}
            onPress={() => onChange(d.value)} style={({ pressed }) => [styles.day, on && styles.chosen, pressed && !on && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayTop, on && styles.dayTopOn]} numberOfLines={1}>{d.top}</Text>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.dayMain}>{d.main}</Text>
            <View style={[styles.dayDot, d.hits ? { backgroundColor: brandOn(colors.surfaceAlt, colors.brandDim) } : null]} />
          </Pressable>
        );
      })}
    </View>
  );
}

export interface HourChoice {
  value: number;
  label: string;
  /** Already gone today (or not far enough ahead): shown, not offered. */
  off: boolean;
  /** Whose hits start in this hour at the court (yours too). */
  faces: User[];
}

/**
 * The day's hours, four to a row from 6am to 9pm with the part of the day in the gutter, so the evening (the most
 * booked) is in view rather than off the edge of a sideways row. A face on an hour is someone's hit already up at
 * this court then.
 */
export function HourGrid({ hours, value, onChange }: { hours: HourChoice[]; value: number; onChange: (h: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const rows = PARTS.map((part, r) => ({ part, cells: hours.slice(r * 4, r * 4 + 4) }));
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Start time">
      {rows.map(({ part, cells }) => (
        <View key={part} style={styles.gridRow}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.gutter} numberOfLines={1}>{part}</Text>
          {cells.map((c) => {
            const on = c.value === value && !c.off;
            const who = c.faces[0];
            const said = c.faces.length ? `, ${c.faces.length === 1 ? `${who.name.split(' ')[0]}’s hit is up here then` : `${c.faces.length} hits are up here then`}` : '';
            return (
              <Pressable key={c.value} disabled={c.off} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on, disabled: c.off }}
                accessibilityLabel={`${c.label}${c.off ? ', gone by' : ''}${said}`} onPress={() => onChange(c.value)}
                style={({ pressed }) => [styles.cell, c.off && styles.cellOff, on && styles.chosen, pressed && !on && styles.shrink]}>
                <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.cellText, on && styles.cellTextOn, c.off && styles.cellTextOff]} numberOfLines={1}>{c.label}</Text>
                {who ? (
                  <View style={styles.face} pointerEvents="none">
                    <Avatar name={who.name} seed={who.avatarSeed} uri={who.avatarUrl} size={18} />
                    {c.faces.length > 1 ? <View style={styles.faceMore}><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.faceMoreText}>{c.faces.length}</Text></View> : null}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * Under the hours, what is already up at this court in the hour picked: someone else's hit with room at exactly the
 * time and game picked, with "I'm in" (the quick step's own rule and words: same start to the minute, same game, a spot
 * free); one at another minute or game, said plainly with what to pick to join it; your own, one you're in, or one that
 * is full. With none in the hour but faces on other hours, a line says what the faces are.
 */
export function HereHint({ hit, poster, me, faces, start, format, onJoined }: {
  hit: HitRequest | null;
  poster?: User;
  me: string | null;
  /** Whether any hour this day carries a face. */
  faces: boolean;
  /** The start picked (ms), and the game: "I'm in" only on a hit that is the same. */
  start: number;
  format: HitRequest['format'];
  /** "I'm in" went through: the page closes, then "You're in" shows, with Open chat. */
  onJoined: (say: () => void) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  if (!hit) {
    if (!faces) return null;
    return (
      <View style={styles.legend}>
        <View style={styles.legendFace}><Ionicons name="person" size={9} color={colors.textMuted} /></View>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.legendText}>A face is a hit already up here. Pick its time to join it.</Text>
      </View>
    );
  }
  return <HereHit hit={hit} poster={poster} me={me} start={start} format={format} onJoined={onJoined} />;
}

function HereHit({ hit, poster, me, start, format, onJoined }: { hit: HitRequest; poster?: User; me: string | null; start: number; format: HitRequest['format']; onJoined: (say: () => void) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { join, busy } = useJoinHit(hit, { then: onJoined });
  const mine = hit.authorId === me;
  const inIt = !!me && hit.joinedIds.includes(me);
  const left = spotsFor(hit, me);
  const first = poster?.name.split(' ')[0] ?? 'Someone';
  const what = `${FORMAT_LABEL[hit.format]} · ${hitShort(hit.startsAt)}`;
  const at = new Date(hit.startsAt);
  const sameTime = at.getTime() === start;
  const sameGame = hit.format === format;
  const open = !mine && !inIt && left > 0;
  const canJoin = open && sameTime && sameGame;
  // Up in the same hour but at another minute or game: said plainly, with what to pick to join it.
  const need = [sameGame ? null : FORMAT_LABEL[hit.format], sameTime ? null : clockWords(at)].filter(Boolean).join(' at ');
  const spotsLeft = `${left} ${left === 1 ? 'spot' : 'spots'} left`;
  // The heading over the week already says the day and time: the title says only what is up then.
  const title = mine ? 'You already have a hit here then' : inIt ? `You’re in ${first}’s hit here then` : left <= 0 ? `${first}’s hit here then has no spot free`
    : `Already up here: ${FORMAT_LABEL[hit.format]}${sameTime ? '' : ` at ${clockWords(at)}`}`;
  const line = mine || inIt ? what
    : canJoin || left <= 0 ? [first, levelText(hit, poster?.profile.skillSystem), left > 0 ? spotsLeft : null].filter(Boolean).join(' · ')
      : `${first} · ${spotsLeft} · pick ${need} to join`;
  return (
    <Animated.View entering={FadeIn.duration(180)} style={[styles.here, !canJoin && styles.hereQuiet]} accessibilityLiveRegion="polite">
      {/* Their face opens their profile (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
      {poster && !mine ? <FaceLink userId={poster.id} name={poster.name}><Avatar name={poster.name} seed={poster.avatarSeed} uri={poster.avatarUrl} size={32} /></FaceLink> : null}
      <View style={styles.hereWords}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hereTitle}>{title}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hereLine} numberOfLines={2}>{line}</Text>
      </View>
      {canJoin ? <InkButton small label="I’m in" loading={busy} accessibilityLabel={`I’m in: ${first}’s ${FORMAT_LABEL[hit.format]} here ${hitShort(hit.startsAt)}`} onPress={() => { void join(); }} /> : null}
    </Animated.View>
  );
}

/* ------------------------------ Game, extras ------------------------------ */

const FORMATS: HitRequest['format'][] = ['singles', 'doubles', 'hit'];

/**
 * Singles, Doubles or Just hitting: three flat pills sharing the row, the chosen one in the page's one picked look
 * (the brand's pale tint and a ring, as the day, the hour, the level and the court card's quick step).
 */
export function GamePick({ value, onChange }: { value: HitRequest['format']; onChange: (f: HitRequest['format']) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.game} accessibilityRole="radiogroup" accessibilityLabel="Game">
      {FORMATS.map((f) => {
        const on = f === value;
        return (
          <Pressable key={f} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={FORMAT_LABEL[f]} onPress={() => onChange(f)}
            style={({ pressed }) => [styles.gameSeg, on && styles.chosen, pressed && !on && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.gameText, on && styles.gameTextOn]} numberOfLines={1}>{FORMAT_LABEL[f]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One of the compact rows: the question on the left (a hint under it), its answer or control on the right, on a hairline. */
export function FormRowE({ label, hint, right, first = false, onPress, a11y, nudged }: {
  label: string; hint?: string; right: React.ReactNode; first?: boolean;
  /** The whole row opens something (Who sees it): it is then one button. */
  onPress?: () => void; a11y?: string; nudged?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const words = (
    <View style={styles.rowWords}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.rowLabel, nudged && { color: brandOn(colors.bg) }]}>{label}</Text>
      {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>{hint}</Text> : null}
    </View>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} onPress={onPress} style={({ pressed }) => [styles.row, !first && styles.rule, pressed && styles.rowPressed]}>
        {words}{right}
      </Pressable>
    );
  }
  return <View style={[styles.row, !first && styles.rule]}>{words}{right}</View>;
}

/** A few small choices on a row's right (Level): flat, the chosen one tinted and ringed. */
export function PillsE<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.pills} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={o.label}
            onPress={() => onChange(o.value)} style={({ pressed }) => [styles.pill, on && styles.chosen, pressed && !on && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, on && styles.pillTextOn]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Players needed: minus, the number, plus, in one flat capsule. */
export function StepperE({ value, min, max, onStep }: { value: number; min: number; max: number; onStep: (by: 1 | -1) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="One fewer" disabled={value <= min} onPress={() => onStep(-1)} style={({ pressed }) => [styles.step, value <= min && styles.stepOff, pressed && styles.stepPressed]}>
        <Ionicons name="remove" size={18} color={colors.text} />
      </Pressable>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.stepValue} accessibilityLiveRegion="polite">{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={value >= max} onPress={() => onStep(1)} style={({ pressed }) => [styles.step, value >= max && styles.stepOff, pressed && styles.stepPressed]}>
        <Ionicons name="add" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
}

/** "My groups" as a line of the page: the same words and switch as its card on the other looks, with no box, tile or shadow. */
export function GroupsLine({ on, onChange, count, tint }: { on: boolean; onChange: (on: boolean) => void; count: number; /** The switch's colour when on (the theme's brand, unless given). */ tint?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const line = on ? `Everyone in your ${count === 1 ? 'group' : `${count} groups`} can see it and join.` : 'Only the people you tick.';
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="My groups" accessibilityHint={line}
      onPress={() => { (on ? haptics.untap : haptics.tap)(); onChange(!on); }} style={({ pressed }) => [styles.row, styles.rule, pressed && styles.rowPressed]}>
      <View style={styles.rowWords}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowLabel}>My groups</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowHint}>{line}</Text>
      </View>
      <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Toggle tint={tint} value={on} onChange={onChange} />
      </View>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  // A part's heading is its answer (No-Kicker: no label over it): 20 at medium weight, between the sheet's 24 and the rows' 15.
  heading: { ...font('500'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: colors.text },
  nudgedDanger: { color: colors.danger },
  // The chosen court.
  header: { gap: spacing.md },
  band: { height: BAND_H, borderRadius: corner(16), overflow: 'hidden', backgroundColor: colors.bgElevated },
  credit: { right: 6, top: 5 },
  pin: { position: 'absolute', left: '50%', top: BAND_H / 2 - 42, marginLeft: -PIN_W / 2, width: PIN_W, height: PIN_H },
  pinGround: { position: 'absolute', top: 42 - 4, left: PIN_W / 2 - 9, width: 18, height: 7, borderRadius: 9 },
  pinBadge: { position: 'absolute', top: 17 - 7.5, left: 17 - 6, width: 12, height: 15 },
  art: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  artBadge: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  nameWords: { flex: 1, minWidth: 0, gap: 3 },
  courtName: { ...font('500'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: colors.text },
  courtMeta: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  change: { minHeight: 44, minWidth: 44, marginTop: -10, marginRight: -spacing.sm, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  changeText: { ...typography.bodyStrong, color: colors.brand },
  // The strip of nearest courts, out to the sheet's edges so a card cut at the edge says there are more.
  strip: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  stripRow: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: 2 },
  peek: { width: PEEK_W, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', backgroundColor: colors.bg },
  // Flexible: a row under the strip, its glyph bare, as the rows below.
  flexRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: 8 },
  flexGlyph: { width: 24, alignItems: 'center' },
  flexWords: { flex: 1, minWidth: 0, gap: 2 },
  flexName: { ...typography.body, fontSize: 16, color: colors.text },
  // When.
  whenHeadWords: { flex: 1, minWidth: 0 },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minHeight: 56, paddingTop: 7, paddingBottom: 5, borderRadius: corner(14), backgroundColor: colors.surfaceAlt, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', gap: 1 },
  // Chosen, anywhere on the page: the brand's pale tint and a ring in the brand, the words in ink.
  chosen: { backgroundColor: colors.brandDim, borderColor: colors.brand },
  dayTop: { fontSize: 11.5, lineHeight: 14, ...font('500'), color: colors.textMuted },
  dayTopOn: { color: colors.text, ...font('600') },
  dayMain: { fontSize: 19, lineHeight: 23, ...font('600'), letterSpacing: -0.2, color: colors.text, fontVariant: ['tabular-nums'] },
  dayDot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  grid: { gap: 6 },
  gridRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gutter: { width: 70, ...typography.small, fontSize: 12.5, ...font('500'), color: colors.textMuted },
  // A full 44pt target, every hour.
  cell: { flex: 1, minHeight: 44, borderRadius: radius.chip, backgroundColor: colors.surfaceAlt, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  cellOff: { backgroundColor: 'transparent' },
  cellText: { fontSize: 14, ...font('500'), color: colors.text, fontVariant: ['tabular-nums'] },
  cellTextOn: { ...font('600') },
  cellTextOff: { color: colors.textFaint, opacity: 0.55 },
  // A face on an hour: the poster's picture in a ring of the page, on the cell's top right corner.
  face: { position: 'absolute', top: -6, right: -4, padding: 1.5, borderRadius: 11, backgroundColor: colors.bg },
  faceMore: { position: 'absolute', right: -5, bottom: -3, minWidth: 13, height: 13, paddingHorizontal: 2, borderRadius: 7, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  faceMoreText: { fontSize: 8.5, lineHeight: 11, ...font('600'), color: colors.bg },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  legendFace: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  legendText: { ...typography.small, lineHeight: 18, color: colors.textMuted, flex: 1 },
  // A hit already up then: the quick step's own tinted line.
  here: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.brandDim },
  hereQuiet: { backgroundColor: colors.surfaceAlt },
  hereWords: { flex: 1, minWidth: 0, gap: 2 },
  hereTitle: { ...typography.smallStrong, fontSize: 14, lineHeight: 18, color: colors.text },
  hereLine: { ...typography.small, lineHeight: 17, color: colors.textMuted },
  // Game: three flat pills sharing the row.
  game: { flexDirection: 'row', gap: 6 },
  gameSeg: { flex: 1, minHeight: 44, paddingHorizontal: 4, borderRadius: radius.chip, backgroundColor: colors.surfaceAlt, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  gameText: { ...typography.body, ...font('500'), color: colors.textMuted },
  gameTextOn: { ...font('600'), color: colors.text },
  // The compact rows.
  row: { flexDirection: 'row', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.md, minHeight: 56, paddingVertical: 8 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowPressed: { opacity: PRESS_DIM },
  rowWords: { flexShrink: 1, minWidth: 120, gap: 2 },
  rowLabel: { ...typography.body, fontSize: 16, color: colors.text },
  rowHint: { ...typography.small, lineHeight: 17, color: colors.textMuted },
  pills: { flexDirection: 'row', gap: 6 },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.chip, backgroundColor: colors.surfaceAlt, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  pillText: { ...typography.smallStrong, fontSize: 14, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  pillTextOn: { color: colors.text },
  // The minutes beside the heading: a size down from the rows' pills (36, 44 to the finger with its reach), so the answer leads.
  halfPill: { minHeight: 36, minWidth: 48, paddingHorizontal: 10 },
  // One flat capsule, minus and plus each a full 44pt.
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.chip, backgroundColor: colors.surfaceAlt },
  step: { width: 44, height: 44, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.3 },
  stepPressed: { backgroundColor: colors.surface },
  stepValue: { minWidth: 28, textAlign: 'center', fontSize: 17, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
});
