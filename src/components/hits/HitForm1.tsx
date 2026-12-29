import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FoldChevron } from '@/components/ui/FoldChevron';
import { Avatar } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { FoldTogether } from '@/components/ui/Fold';
import { Collapse } from '@/components/ui/Collapse';
import { Toggle } from '@/components/ui/Toggle';
import { InkButton } from '@/components/plain/Plain';
import type { HitAudience, HitRequest, User } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { AUDIENCES, EVERYONE_FRIENDS_LINE, MAX_SPOTS, spotsFor } from '@/features/hits/audience';
import { FORMAT_LABEL, daysAhead, hitShort, levelText } from '@/features/hits/format';
import { useJoinHit } from '@/features/hits/useJoinHit';
import { clockWords } from '@/features/players/openToHit';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { brandOn } from './HitFormE';
import { ChoiceWords } from './ChoiceWords';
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

/** A line at rest (its answer and the line under it), small (another line is open: its answer alone), or open. */
export type LineState = 'rest' | 'small' | 'open';

/**
 * An answer you open in place: its words, a chevron right after them, and its choices unfolding under it. `big` is When, the
 * sheet's headline. No icon, box or name beside it: a time, a court and a note say what they are (Dec 28, owner: "seems too AI").
 */
export function Line({ name, title, big = false, muted = false, state, together, onToggle, nudged = false, onLayout, children }: {
  /** What the line is about, for a screen reader ("When"). */
  name: string;
  title: string;
  big?: boolean;
  /** The title as a quiet prompt ("Add a note"). */
  muted?: boolean;
  state: LineState;
  /** The sheet's folds, which all start in the same frame. */
  together?: FoldTogether;
  onToggle: () => void;
  /** Schedule was tapped while this line still needs an answer: its words say so for a moment. */
  nudged?: boolean;
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const open = state === 'open';
  // The narrowest phones: "Tomorrow at 6:00pm" stays on one line.
  const small = useWindowDimensions().width < 360;
  return (
    <View onLayout={onLayout}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${name}: ${title}`}
        accessibilityHint={open ? 'Folds it away' : 'Opens the choices'} onPress={onToggle}
        style={({ pressed }) => [styles.head, big && styles.headBig, pressed && styles.dim]}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2}
          style={[styles.title, big && styles.titleBig, big && small && styles.titleSmall, muted && styles.titleMuted, nudged && { color: brandOn(colors.bg) }]}>{title}</Text>
        <FoldChevron open={open} size={big ? 20 : 16} color={colors.textMuted} />
      </Pressable>
      <Collapse open={open} duration={LINE_MS} closeDuration={LINE_MS} together={together}>
        <View style={styles.panel}>{children}</View>
      </Collapse>
    </View>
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
  if (!rows.length) return null;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Places to play">
      {rows.map((r, i) => {
        const on = r.key === chosen;
        return (
          <Pressable key={r.key} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={`${r.name}. ${r.meta}`}
            onPress={() => onPick(r.place)} style={({ pressed }) => [styles.choice, pressed && styles.dim]}>
            <View style={[styles.choiceWords, i > 0 && styles.choiceRule]}>
              <View style={styles.choiceText}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.choiceName}>{r.name}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.choiceMeta}>{r.meta}</Text>
              </View>
              {on ? <Ionicons name="checkmark" size={20} color={colors.text} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------------------------- Game --------------------------------- */

const FORMATS: HitRequest['format'][] = ['singles', 'doubles', 'hit'];

/** Singles, Doubles or Just hitting. */
export function GameChoice({ format, onFormat }: { format: HitRequest['format']; onFormat: (f: HitRequest['format']) => void }) {
  return <ChoiceWords label="Game" options={FORMATS.map((f) => ({ value: f, words: FORMAT_LABEL[f] }))} value={format} onChange={onFormat} />;
}

/** Around your level (said as the levels it comes to), or any. Without a rating there is nothing to ask. */
export function LevelChoice({ level, onLevel, range }: { level: 'mine' | 'any'; onLevel: (v: 'mine' | 'any') => void; /** "NTRP 3.5 to 4.5"; none without a rating. */ range?: string }) {
  if (!range) return null;
  return <ChoiceWords label="Level" options={[{ value: 'mine', words: range }, { value: 'any', words: 'Any level' }]} value={level} onChange={onLevel} />;
}

/* -------------------------------- Players -------------------------------- */

/**
 * How many more players are needed, each number in view: one tap, however many (Dec 28, owner: "Players needed is tucked
 * away"; up to 8 in all, MAX_SPOTS besides you).
 */
export function PlayersChoice({ spots, fewest = 1, onSpots }: {
  spots: number; onSpots: (n: number) => void;
  /** The fewest it can say: a hit being edited never needs fewer than are in it already. */
  fewest?: number;
}) {
  return (
    <ChoiceWords label="Players needed, besides you" value={spots} onChange={onSpots}
      options={Array.from({ length: MAX_SPOTS }, (_, i) => i + 1).map((n) => ({ value: n, words: String(n), a11y: `${n} ${n === 1 ? 'player' : 'players'} needed`, disabled: n < fewest }))} />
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
  // An answer that opens: its words with the chevron right after them.
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start', maxWidth: '100%' },
  headBig: { minHeight: 48 },
  title: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
  titleBig: { fontSize: 28, lineHeight: 34, letterSpacing: -0.9 },
  titleSmall: { fontSize: 24, lineHeight: 30, letterSpacing: -0.7 },
  titleMuted: { color: colors.textMuted },
  panel: { paddingTop: spacing.xs, paddingBottom: spacing.md, gap: spacing.md },
  // When: the days, then the time wheel straight on the open line's ground, the middle row's band behind it.
  when: { gap: spacing.sm },
  anytime: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.xs },
  anytimeWords: { flex: 1, minWidth: 0 },
  wheels: { flexDirection: 'row', height: WHEEL_ROW * WHEEL_ROWS },
  band: { position: 'absolute', left: 0, right: 0, top: WHEEL_ROW * Math.floor(WHEEL_ROWS / 2), height: WHEEL_ROW, borderRadius: corner(12), backgroundColor: colors.brandDim },
  // Where: plain rows, a hairline between them.
  choice: { flexDirection: 'row', alignItems: 'stretch' },
  choiceWords: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, minHeight: 56 },
  choiceRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  choiceText: { flex: 1, minWidth: 0, gap: 2 },
  choiceName: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  choiceMeta: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  // A hit already up then: the brand's pale tint, the poster's face, one plain question and I'm in.
  join: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: corner(18), backgroundColor: colors.brandDim },
  joinWords: { flex: 1, minWidth: 0, gap: 2 },
  joinTitle: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  joinLine: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
