import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, cubicBezier } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FoldChevron } from '@/components/ui/FoldChevron';
import { Avatar } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { FoldTogether } from '@/components/ui/Fold';
import { Collapse } from '@/components/ui/Collapse';
import { Toggle } from '@/components/ui/Toggle';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { InkButton } from '@/components/plain/Plain';
import type { HitAudience, HitRequest, User } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { AUDIENCES, EVERYONE_FRIENDS_LINE, MAX_SPOTS, spotsFor } from '@/features/hits/audience';
import { FORMAT_LABEL, daysAhead, hitShort, levelText } from '@/features/hits/format';
import { useJoinHit } from '@/features/hits/useJoinHit';
import { clockWords } from '@/features/players/openToHit';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { TextScale, colors, font, radius, spacing, typography, withAlpha } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

import { brandOn } from './HitFormE';
import { DayStrip, type DayItem } from './DayStrip';
import { WHEEL_ROW, WHEEL_ROWS, Wheel, type WheelItem } from './WhenWheel';

/*
 * The "Schedule a hit" sheet, look 1 "Ready to go" (Dec 17, owner: "1 is best show all screens in 1 like the drop downs";
 * pictures: ~/Desktop/CourtSide-Schedule-Hit-10/1-flow). It opens already filled in, one line each for When, Where, the
 * game, who can join and a note, so the quickest post is two taps. A tap on a line opens it in place like a drop-down:
 * the others shrink to their one line and stay, and picking an answer folds it back. When opens a row of days
 * (DayStrip) and a time wheel (WhenWheel), "in our way" (owner: "I like the apple dropdown more where you scroll on their thing for time etc").
 * The page (app/hit-request/new.tsx) keeps every bit of state and every rule; these are only its pieces.
 */

/**
 * How long a line takes to open or fold: every part of it (its choices, the line under its answer, its ground, Done), and
 * the line that folds as another opens, on the same clock and curve, so the sheet moves once (Dec 28, owner: "The
 * animations here is not optimal and good"). The sheet itself follows its contents (app/hit-request/new.tsx).
 */
export const LINE_MS = 300;
const EASE: [number, number, number, number] = [0.22, 0.61, 0.36, 1];
/** A look that eases to its new value on the line's clock; what it rests at is always the plain style. */
const eased = (still: boolean, property: 'opacity' | 'backgroundColor') => ({ transitionProperty: property, transitionDuration: still ? 0 : LINE_MS, transitionTimingFunction: cubicBezier(...EASE) } as const);

/**
 * Dec 22 polish: on Clean an open line's ground (bgElevated) and the white choices on it (surface) are all but the same
 * white, so the unpicked pills, the stepper's discs and the lists lost their edges. There only, they take
 * the thin outline the court's "How is it right now?" tiles take on Clean (court-now, Nov 3); every other court is as before.
 */
const useEdged = () => useTheme().theme === 'clean';

/** A line at rest (its answer and the line under it), small (another line is open: its answer alone), or open. */
export type LineState = 'rest' | 'small' | 'open';

/**
 * One line of the sheet: an icon, the answer as its words (a quieter line under it at rest), a chevron. Open, it takes a
 * soft ground of its own, its icon in the brand, and its choices unfold under it. `done`: open, its header says Done
 * instead of the chevron (the wheel and the note, which have no single pick to fold them).
 */
export function Line({ name, label, icon, title, sub, muted = false, state, together, onToggle, done = false, rule = false, nudged = false, onLayout, children }: {
  /** What the line is about, for a screen reader ("When"). */
  name: string;
  /**
   * What the line is, in words at its start, its answer at the end (Dec 28, owner: "more intuitive and hella clean"; look
   * B, "Tidy list"): inside a LineGroup. Without it, the answer leads and a line under it says more.
   */
  label?: string;
  icon: (color: string) => React.ReactNode;
  title: string;
  sub?: string | null;
  /** The title as a quiet prompt ("Add a note"). */
  muted?: boolean;
  state: LineState;
  /** The sheet's folds, which all start in the same frame. */
  together?: FoldTogether;
  onToggle: () => void;
  done?: boolean;
  /** A hairline above it (not on the first line, and not next to an open one). */
  rule?: boolean;
  /** Schedule was tapped while this line still needs an answer: its words say so for a moment. */
  nudged?: boolean;
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const open = state === 'open';
  const ground = colors.bgElevated;
  const iconColor = open ? colors.brand : nudged ? brandOn(colors.bg) : colors.text;
  const said = [title, state === 'rest' ? sub : null].filter(Boolean).join(', ');
  return (
    <View onLayout={onLayout} style={styles.lineWrap}>
      <Animated.View pointerEvents="none" style={[styles.rule, eased(still, 'opacity'), { opacity: rule ? 1 : 0 }]} />
      <Animated.View style={[!label && styles.line, eased(still, 'backgroundColor'), { backgroundColor: open && !label ? ground : withAlpha(ground, 0) }]}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${name}: ${said}`}
          accessibilityHint={open ? 'Folds it away' : 'Opens the choices'} onPress={onToggle}
          style={({ pressed }) => [styles.head, label ? styles.rowHead : null, pressed && styles.dim]}>
          {label ? <RowWords icon={icon(iconColor)} label={label} value={title} tone={nudged || open ? 'brand' : muted ? 'ask' : 'answer'} /> : <>
          <View style={styles.icon}>{icon(iconColor)}</View>
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={state === 'rest' ? 2 : 1}
              style={[styles.title, muted && styles.titleMuted, nudged && { color: brandOn(colors.bg) }]}>{title}</Text>
            <Collapse open={state === 'rest' && !!sub} duration={LINE_MS} closeDuration={LINE_MS} together={together}>
              <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.sub}>{sub}</Text>
            </Collapse>
          </View>
          {done ? (
            // Done and the chevron share the room Done needs, one fading into the other.
            <View style={styles.end}>
              <Animated.View style={[eased(still, 'opacity'), { opacity: open ? 1 : 0 }]} aria-hidden={!open} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.done, { color: brandOn(colors.bgElevated) }]}>Done</Text>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[styles.endOver, eased(still, 'opacity'), { opacity: open ? 0 : 1 }]}>
                <FoldChevron open={open} size={18} color={colors.textMuted} />
              </Animated.View>
            </View>
          ) : (
            <FoldChevron open={open} size={18} color={colors.textMuted} />
          )}
          </>}
          {label ? <FoldChevron open={open} size={16} color={colors.textFaint} /> : null}
        </Pressable>
        <Collapse open={open} duration={LINE_MS} closeDuration={LINE_MS} together={together}>
          <View style={styles.panel}>{children}</View>
        </Collapse>
      </Animated.View>
    </View>
  );
}

/** Lines that belong together, on one soft ground; the space between two groups is all that parts them. */
export function LineGroup({ children, onLayout }: { children: React.ReactNode; onLayout?: (e: LayoutChangeEvent) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View onLayout={onLayout} style={styles.group}>{children}</View>;
}

/** A group's hairline, above any of its lines but the first. */
function RowRule() {
  const styles = useThemedStyles(styleDefinitions);
  return <View pointerEvents="none" style={styles.rule} />;
}

/** What a line is at its start, and its answer at its end. A long answer (a court's whole name) takes a second line. */
function RowWords({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: 'answer' | 'ask' | 'brand' }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <>
      <View style={styles.icon}>{icon}</View>
      <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={styles.rowLabel}>{label}</Text>
      <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={[styles.rowValue, tone !== 'answer' && { ...font('600'), color: brandOn(colors.bgElevated) }]}>{value}</Text>
    </>
  );
}

/* --------------------------------- When ---------------------------------- */

/**
 * The When line, open: the days in a row (DayStrip, Dec 28), then the time on one wheel, its middle row large on a band in
 * the theme's pale brand. Under them, "Anytime": the day alone, the time settled in the chat; the time wheel folds away.
 */
export function WhenPanel({ days, day, onDay, times, time, onTime, timeMin, anytime, onAnytime }: {
  days: DayItem[]; day: number; onDay: (i: number) => void;
  times: WheelItem[]; time: number; onTime: (i: number) => void;
  /** Today: the first time not gone by (the ones before it show faint and are never chosen). */
  timeMin: number;
  anytime: boolean; onAnytime: (on: boolean) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.when}>
      <DayStrip days={days} day={day} onDay={onDay} />
      <Collapse open={!anytime} duration={LINE_MS} closeDuration={LINE_MS}>
        <View style={styles.wheels}>
          <View pointerEvents="none" style={styles.band} />
          <Wheel items={times} index={time} onIndex={onTime} min={timeMin} label="Start time" />
        </View>
      </Collapse>
      <Pressable accessibilityRole="switch" accessibilityLabel="Anytime that day" accessibilityState={{ checked: anytime }} aria-checked={anytime}
        onPress={() => onAnytime(!anytime)} style={({ pressed }) => [styles.anytime, pressed && styles.dim]}>
        <View style={styles.anytimeWords}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.choiceName}>Anytime that day</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.choiceMeta}>Pick the time together in the chat</Text>
        </View>
        <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Toggle value={anytime} onChange={onAnytime} accessibilityLabel="Anytime that day" />
        </View>
      </Pressable>
    </View>
  );
}

/* --------------------------------- Where --------------------------------- */

export interface WhereChoice {
  key: string;
  name: string;
  meta: string;
  place: HitRequest['place'];
}

/** The Where line, open: your court and the nearest ones (each with how far, how many courts, lights), then Flexible. */
export function WhereList({ rows, chosen, onPick }: { rows: WhereChoice[]; chosen: string | null; onPick: (p: HitRequest['place']) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const edged = useEdged();
  if (!rows.length) return null;
  return (
    <View style={[styles.box, edged && styles.edge]} accessibilityRole="radiogroup" accessibilityLabel="Places to play">
      {rows.map((r, i) => {
        const on = r.key === chosen;
        const flexible = !!r.place.flexible;
        const tint = on ? colors.brand : colors.textMuted;
        return (
          <Pressable key={r.key} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={`${r.name}. ${r.meta}`}
            onPress={() => onPick(r.place)} style={({ pressed }) => [styles.choice, pressed && styles.dim]}>
            <View style={styles.choiceIcon}>
              {flexible ? <Ionicons name="chatbubble-outline" size={19} color={tint} />
                : r.place.lat === undefined ? <Ionicons name="location-outline" size={19} color={tint} />
                  : <CourtGlyph size={17} color={tint} />}
            </View>
            <View style={[styles.choiceWords, i > 0 && styles.choiceRule]}>
              <View style={styles.choiceText}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.choiceName}>{r.name}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.choiceMeta}>{r.meta}</Text>
              </View>
              <Tick on={on} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The chosen one's mark: a filled brand disc with a tick; the others an empty ring (Who can join) or nothing (Where). */
function Tick({ on, ring = false }: { on: boolean; ring?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  if (on) {
    return (
      <Animated.View entering={FadeIn.duration(140)} style={styles.tick}>
        <Ionicons name="checkmark" size={16} color={colors.brandInk} />
      </Animated.View>
    );
  }
  return ring ? <View style={styles.ring} /> : <View style={styles.tickRoom} />;
}

/* ---------------------------------- Game --------------------------------- */

const FORMATS: HitRequest['format'][] = ['singles', 'doubles', 'hit'];

/** The narrowest phones (320): the lines with a control at their end leave their icon out, so no word is cut. */
const useTight = () => useWindowDimensions().width < 360;

/** Singles, Doubles or Just hitting, straight on the sheet: one tap, nothing to open. */
export function GamePills({ format, onFormat }: { format: HitRequest['format']; onFormat: (f: HitRequest['format']) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const tight = useTight();
  const edged = useEdged();
  return (
    <View style={[styles.pills, styles.pillsRow]} accessibilityRole="radiogroup" accessibilityLabel="Game">
      {FORMATS.map((f) => {
        const on = f === format;
        return (
          <Pressable key={f} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={FORMAT_LABEL[f]} onPress={() => onFormat(f)}
            style={({ pressed }) => [styles.pill, styles.pillFill, edged && styles.pillEdge, on && styles.chosen, pressed && !on && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} adjustsFontSizeToFit minimumFontScale={0.85} numberOfLines={1} style={[styles.pillText, tight && styles.pillTight, on && styles.pillTextOn]}>{FORMAT_LABEL[f]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Around your level, or any: both answers in view. */
export function LevelLine({ level, onLevel, rating, hint }: {
  level: 'mine' | 'any'; onLevel: (v: 'mine' | 'any') => void;
  /** Your rating, when you have one ("Around 4.0"); none, and the level is any level. */
  rating?: number;
  hint?: string;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const tight = useTight();
  const edged = useEdged();
  return (
    <View>
      <RowRule />
      <View style={[styles.head, styles.settingRow]}>
        {tight ? null : <View style={styles.icon}><Ionicons name="stats-chart-outline" size={19} color={colors.text} /></View>}
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={styles.rowLabel}>Level</Text>
          {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.settingHint}>{hint}</Text> : null}
        </View>
        {rating ? (
          <View style={[styles.track, edged && styles.edge]} accessibilityRole="radiogroup" accessibilityLabel="Level">
            {([['mine', `Around ${rating.toFixed(1)}`], ['any', 'Any']] as const).map(([v, words]) => {
              const on = v === level;
              return (
                <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={words} onPress={() => onLevel(v)} hitSlop={{ top: 6, bottom: 6 }}
                  style={({ pressed }) => [styles.seg, on && styles.chosen, pressed && !on && styles.dim]}>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.pillText, on && styles.pillTextOn]}>{words}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowValue}>Any level</Text>}
      </View>
    </View>
  );
}

/* -------------------------------- Players -------------------------------- */

/**
 * How many more players are needed, always in view with its own minus and plus: nothing to open (Dec 28, owner: "Players
 * needed is tucked away"). Up to MAX_SPOTS besides you.
 */
export function PlayersLine({ spots, fewest = 1, onStep }: {
  spots: number; onStep: (by: 1 | -1) => void;
  /** The fewest it can say: a hit being edited never needs fewer than are in it already. */
  fewest?: number;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const edged = useEdged();
  const tight = useTight();
  const least = spots <= fewest;
  const most = spots >= MAX_SPOTS;
  return (
    <View>
      <RowRule />
      <View style={[styles.head, styles.settingRow]}>
        {tight ? null : <View style={styles.icon}><Ionicons name="people-outline" size={22} color={colors.text} /></View>}
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.rowLabel}>Players needed</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.settingHint}>{fewest > 1 ? `${fewest} are in already` : `${spots + 1} counting you`}</Text>
        </View>
        <View style={styles.stepper}>
          <Pressable accessibilityRole="button" accessibilityLabel="One fewer player" accessibilityState={{ disabled: least }} disabled={least} onPress={() => onStep(-1)} style={({ pressed }) => [styles.step, edged && styles.edge, pressed && styles.shrink]}>
            <Ionicons name="remove" size={20} color={least ? colors.textFaint : colors.text} />
          </Pressable>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.stepValue} accessibilityLiveRegion="polite" accessibilityLabel={`${spots} ${spots === 1 ? 'player' : 'players'} needed`}>{spots}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="One more player" accessibilityState={{ disabled: most }} disabled={most} onPress={() => onStep(1)} style={({ pressed }) => [styles.step, edged && styles.edge, pressed && styles.shrink]}>
            <Ionicons name="add" size={20} color={most ? colors.textFaint : colors.text} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/* ------------------------- A hit already up then ------------------------- */

/** "tomorrow at 6pm", "Saturday at 6:30pm", "Saturday anytime": a hit's time as part of a sentence. */
function inSentence(startsAt: string, now = new Date()): string {
  const at = dayMoment(startsAt);
  const d = daysAhead(at, now);
  const day = d === 0 ? 'today' : d === 1 ? 'tomorrow' : d < 7 ? at.toLocaleDateString([], { weekday: 'long' }) : at.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return isAnytime(startsAt) ? `${day} anytime` : `${day} at ${clockWords(at)}`;
}

/**
 * Someone's hit is already up at this court within an hour of the time picked, the same game, a spot free: join theirs
 * with one tap instead of posting a twin. Schedule under it still posts yours ("Schedule mine").
 */
export function JoinInstead({ hit, poster, onJoined }: { hit: HitRequest; poster?: User; onJoined: (say: () => void) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { join, busy } = useJoinHit(hit, { then: onJoined });
  const first = poster?.name.split(' ')[0] ?? 'Someone';
  const left = spotsFor(hit, null);
  const line = [`${FORMAT_LABEL[hit.format]} here, ${inSentence(hit.startsAt)}`, levelText(hit, poster?.profile.skillSystem), `${left} ${left === 1 ? 'spot' : 'spots'} left`].join(' · ');
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.join} accessibilityLiveRegion="polite">
      {/* Their face opens their profile (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
      {poster ? <FaceLink userId={poster.id} name={poster.name}><Avatar name={poster.name} seed={poster.avatarSeed} uri={poster.avatarUrl} size={40} /></FaceLink> : null}
      <View style={styles.joinWords}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.joinTitle}>{`Join ${first}’s hit instead?`}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.joinLine}>{line}</Text>
      </View>
      <InkButton small label="I’m in" loading={busy} accessibilityLabel={`I’m in: ${first}’s ${FORMAT_LABEL[hit.format]} here ${hitShort(hit.startsAt)}`} onPress={() => { void join(); }} />
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  // A line. Open, its ground reaches a little past the column on each side, so its icon and words never move.
  lineWrap: {},
  rule: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  end: { alignItems: 'flex-end', justifyContent: 'center' },
  endOver: { ...StyleSheet.absoluteFill, alignItems: 'flex-end', justifyContent: 'center' },
  line: { marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm, borderRadius: corner(18) },
  // One height for a line with its answer alone, open or not, so nothing in it jumps as the line under the answer folds.
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingVertical: spacing.md },
  // Look B, "Tidy list": the lines in groups, each on one soft ground.
  group: { backgroundColor: colors.bgElevated, borderRadius: corner(18), paddingHorizontal: 14, marginBottom: spacing.md },
  rowHead: { gap: spacing.md, minHeight: 52, paddingVertical: spacing.sm },
  settingRow: { gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm },
  rowLabel: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text, flexShrink: 0 },
  rowValue: { ...typography.body, fontSize: 15, lineHeight: 20, letterSpacing: -0.2, color: colors.textMuted, flex: 1, textAlign: 'right' },
  pillsRow: { paddingVertical: spacing.md },
  icon: { width: 24, alignItems: 'center' },
  words: { flex: 1, minWidth: 0 },
  // The answer, as each line's words: 17 at medium (the Medium Top Rule), tracking a touch tight.
  title: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text },
  titleMuted: { color: colors.textMuted },
  sub: { ...typography.body, lineHeight: 20, color: colors.textMuted, paddingTop: 2 },
  done: { ...typography.bodyStrong, fontSize: 16, paddingLeft: spacing.sm },
  panel: { paddingBottom: spacing.md, gap: spacing.md },
  // When: the days, then the time wheel straight on the open line's ground, the middle row's band behind it.
  when: { gap: spacing.sm },
  anytime: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.xs },
  anytimeWords: { flex: 1, minWidth: 0 },
  wheels: { flexDirection: 'row', height: WHEEL_ROW * WHEEL_ROWS },
  band: { position: 'absolute', left: 0, right: 0, top: WHEEL_ROW * Math.floor(WHEEL_ROWS / 2), height: WHEEL_ROW, borderRadius: corner(12), backgroundColor: colors.brandDim },
  // Where and Who: the choices on one white ground, a hairline between them from the words on.
  box: { borderRadius: corner(16), backgroundColor: colors.surface, overflow: 'hidden' },
  choice: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: spacing.md },
  choiceIcon: { width: 24, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  choiceWords: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 11, paddingRight: spacing.md, minHeight: 60 },
  choiceRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  choiceText: { flex: 1, minWidth: 0, gap: 2 },
  choiceName: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  choiceMeta: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  tick: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.borderStrong },
  tickRoom: { width: 26 },
  // Game.
  pills: { flexDirection: 'row', gap: spacing.sm },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.chip, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  pillFill: { flex: 1, paddingHorizontal: 2 },
  // Clean only (useEdged): an unpicked pill's ring in the hairline's colour, the same width as a chosen one's, so nothing shifts.
  pillEdge: { borderColor: colors.border },
  // Chosen, anywhere on the sheet: the brand's pale tint and a ring in the brand, the words in ink.
  chosen: { backgroundColor: colors.brandDim, borderColor: colors.brand },
  pillText: { ...font('500'), fontSize: 15, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  pillTight: { fontSize: 13, letterSpacing: -0.2 },
  pillTextOn: { ...font('600'), color: colors.text },
  settingHint: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  track: { flexDirection: 'row', padding: 3, gap: 2, borderRadius: radius.chip, backgroundColor: colors.surface },
  seg: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.chip, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  step: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 24, textAlign: 'center', fontSize: 18, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
  // Clean only (useEdged): the thin outline round a white ground on the open line's near-white.
  edge: { borderWidth: 1, borderColor: colors.border },
  // A hit already up then: the brand's pale tint, the poster's face, one plain question and I'm in.
  join: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: corner(18), backgroundColor: colors.brandDim },
  joinWords: { flex: 1, minWidth: 0, gap: 2 },
  joinTitle: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  joinLine: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
