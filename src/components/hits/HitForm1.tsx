import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import type { FoldTogether, FoldTrack } from '@/components/ui/Fold';
import { FoldChevron } from '@/components/ui/FoldChevron';
import { useShowOpened } from '@/components/ui/useShowOpened';
import { Collapse } from '@/components/ui/Collapse';
import { PickBox, PickWords } from '@/components/PickEase';
import { Toggle } from '@/components/ui/Toggle';
import { InkButton } from '@/components/plain/Plain';
import type { HitRequest, User } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { spotsFor } from '@/features/hits/audience';
import { otherClockLine } from '@/features/hits/courtClock';
import { FORMAT_LABEL, daysAhead, hitShort, levelText } from '@/features/hits/format';
import { useJoinHit } from '@/features/hits/useJoinHit';
import { clockWords } from '@/features/players/openToHit';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { DayStrip, type DayItem } from './DayStrip';
import { useFormInk } from './formTone';
import { WHEEL_ROW, WHEEL_ROWS, Wheel, type WheelItem } from './WhenWheel';

/*
 * The "Schedule a hit" sheet (now "The court is the form", Dec 30: HitCourt over the time, the court, the game and three answers side by side). It began
 * as look 1 "Ready to go" (Dec 17, owner: "1 is best show all screens in 1 like the drop downs";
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
 * When and Where, the sheet's headline: the time large, the court under it in grey. A tap opens either in place (look B, "Black
 * and white (like Nike)", Dec 28: the owner's pick, after turning down icons, green and boxes as "toys").
 */
export function Line({ name, says, title, after, hint, big = false, state, together, track, onToggle, nudged = false, onLayout, children }: {
  /** What the line is about, for a screen reader ("When"). */
  name: string;
  /** Its answer for a screen reader, when it is written shorter on the sheet. */
  says?: string;
  title: string;
  /** Said after it in grey ("0.8 mi"). */
  after?: string;
  /** One quiet line under the answer, open or not: what to do when there is nothing to answer it with (noHomeLine). */
  hint?: string | null;
  big?: boolean;
  state: LineState;
  /** The sheet's folds, which all start in the same frame. */
  together?: FoldTogether;
  /** How open it is, for the court that gives it its room. */
  track?: FoldTrack;
  onToggle: () => void;
  /** Schedule was tapped while this line still needs an answer: its words turn to ink for a moment. */
  nudged?: boolean;
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const open = state === 'open';
  const tone = useFormInk();
  // The narrowest phones: "Tomorrow, 12:30pm" stays on one line.
  const small = useWindowDimensions().width < 360;
  // Only on the coaches' sheets: Schedule a hit holds its court still and moves its own page.
  const box = useShowOpened(open && tone.green, LINE_MS);
  return (
    <View ref={box} collapsable={false} onLayout={onLayout}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${name}: ${says ?? title}`}
        accessibilityHint={open ? 'Folds it away' : 'Opens the choices'} onPress={onToggle} style={({ pressed }) => [styles.head, big && styles.headBig, pressed && styles.dim]}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={[styles.title, big && styles.titleBig, big && small && styles.titleSmall, nudged && styles.titleNudged, tone.green && { color: tone.fill }]}>{title}{after ? <Text style={styles.after}>{`, ${after.replace(/ /g, '\u00A0')}`}</Text> : null}</Text>
        <Opens open={open} done />
      </Pressable>
      {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.courtClock}>{hint}</Text> : null}
      <Collapse open={open} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={track}>
        <View style={styles.panel}>{children}</View>
      </Collapse>
    </View>
  );
}

/**
 * What says a line opens: the same small arrow on every one of them (Jan 1, owner: "All this shit has to be abit more
 * intuitive"; before, two said "Change" and three said nothing, so they read as plain words). `done`: a line that stays open
 * until you close it says Done instead.
 */
function Opens({ open, done = false }: { open: boolean; done?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return open && done ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.done}>Done</Text> : <FoldChevron open={open} size={16} color={colors.textMuted} />;
}

/**
 * Under the time, only for a court in another time zone: whose clock it is, and what the court's says then. The time picked is
 * the phone's own, so someone planning a hit for a trip would otherwise be hours off without a word.
 */
export function CourtClock({ startsAt, place }: { startsAt: string; place: HitRequest['place'] | null | undefined }) {
  const styles = useThemedStyles(styleDefinitions);
  const words = otherClockLine(startsAt, place);
  return words ? <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityLiveRegion="polite" style={styles.courtClock}>{words}</Text> : null;
}

/** A few answers in words, one of them on: what a Cell opens. Picking one folds them back. */
export function Options<T extends string>({ label, options, value, onChange, onDone }: {
  label: string; options: { value: T; words: string; /** Said by a screen reader in place of the words. */ a11y?: string }[]; value: T; onChange: (v: T) => void; onDone: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const tone = useFormInk();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.rowPanel}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={o.a11y ?? o.words}
            onPress={() => { if (!on) onChange(o.value); onDone(); }} style={({ pressed }) => [styles.option, pressed && styles.dim]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.optionText, on && styles.optionOn]}>{o.words}</Text>
            {on ? <Ionicons name="checkmark" size={20} color={tone.fill} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * One plain line under the headline (the coaches' forms): what it is in bold, its answer in grey at the end. A tap unfolds what
 * it holds; with nothing to unfold, its answer is the control itself.
 */
export function Row({ label, value, control, state = 'rest', together, bare, onToggle, onLayout, children }: {
  label: string; value?: string; control?: React.ReactNode;
  state?: LineState; together?: FoldTogether; /** What it holds brings its own space under it. */ bare?: boolean; onToggle?: () => void; onLayout?: (e: LayoutChangeEvent) => void; children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const open = state === 'open';
  const box = useShowOpened(open, LINE_MS);
  const words = <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowLabel}>{label}</Text>;
  if (!onToggle) return <View onLayout={onLayout} style={[styles.rowWrap, styles.row]}>{words}{control}</View>;
  return (
    <View ref={box} collapsable={false} onLayout={onLayout} style={styles.rowWrap}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${label}: ${value ?? ''}`} accessibilityHint={open ? 'Folds it away' : 'Opens the choices'}
        onPress={onToggle} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
        {words}
        <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={open ? 1 : 2} style={styles.rowValue}>{value}</Text>
      </Pressable>
      <Collapse open={open} duration={LINE_MS} closeDuration={LINE_MS} together={together}>
        <View style={!bare && styles.rowPanel}>{children}</View>
      </Collapse>
    </View>
  );
}

/** A Row whose answers are a few words: they unfold under it, and picking one folds them back. */
export function PickRow<T extends string>({ label, options, value, onChange, onToggle, ...line }: {
  label: string; options: { value: T; words: string; a11y?: string }[]; value: T; onChange: (v: T) => void;
  state: LineState; together?: FoldTogether; onToggle: () => void; onLayout?: (e: LayoutChangeEvent) => void;
}) {
  return (
    <Row label={label} value={options.find((o) => o.value === value)?.words ?? 'Choose'} bare onToggle={onToggle} {...line}>
      <Options label={label} options={options} value={value} onChange={onChange} onDone={onToggle} />
    </Row>
  );
}

/** One of the answers side by side: `value` as short as it goes, `says` the whole of it for a screen reader. */
export interface CellItem<K extends string> { key: K; label: string; value: string; says?: string; /** Its share of the width. */ wide?: number }

/**
 * Level, Who can join and Repeat, side by side: a small label and its answer (Dec 30). A tap unfolds that one's answers under
 * them, over the whole width; the others go grey meanwhile.
 */
export function Cells<K extends string>({ items, open, onToggle }: { items: CellItem<K>[]; open: K | null; onToggle: (k: K) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.cells}>
      {items.map((c) => {
        const on = open === c.key;
        return (
          <Pressable key={c.key} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`${c.label}: ${c.says ?? c.value}`} accessibilityHint={on ? 'Folds it away' : 'Opens the choices'}
            onPress={() => onToggle(c.key)} style={({ pressed }) => [styles.cell, { flex: c.wide ?? 1 }, pressed && styles.dim]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.cellLabel}>{c.label}</Text>
            <View style={styles.cellAnswer}>
              <PickWords maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.cellValue, { color: open && !on && items.some((x) => x.key === open) ? colors.textMuted : colors.text }]}>{c.value}</PickWords>
              <Opens open={on} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Singles, Doubles or Just hitting: three words, the one chosen in ink over a line. One tap, nothing to open. */
export function GameTabs({ value, onChange }: { value: HitRequest['format']; onChange: (f: HitRequest['format']) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Game" style={styles.tabs}>
      {GAME_OPTIONS.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={o.words}
            onPress={() => { if (!on) onChange(o.value); }} style={({ pressed }) => [styles.tab, pressed && styles.dim]}>
            <PickWords maxFontSizeMultiplier={TextScale.CARD} style={[styles.tabText, { color: on ? colors.text : colors.textMuted }]}>{o.words}</PickWords>
            <PickBox style={[styles.tabLine, { backgroundColor: on ? colors.text : 'transparent' }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The name and the note, one quiet line until there is something in them. A tap turns that line into the name's own box,
 * right where it was, with the note under it: one label at a time (Jan 1; before, "Add a name or note" stayed over "Name this hit").
 */
export function WordsRow({ title, note, open, together, track, onToggle, onLayout, name, children }: {
  title: string; note: string; open: boolean; together?: FoldTogether; track?: FoldTrack; onToggle: () => void; onLayout?: (e: LayoutChangeEvent) => void;
  /** The name's box, in the line's own place while open. */ name: React.ReactNode; /** The note's. */ children: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const said = [title.trim(), note.trim()].filter(Boolean).join(' · ');
  return (
    <View onLayout={onLayout}>
      {open ? (
        <View style={styles.head}>
          <View style={styles.nameBox}>{name}</View>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: true }} accessibilityLabel={`Name and note: ${said || 'Add'}`} accessibilityHint="Folds it away" hitSlop={12} onPress={onToggle} style={({ pressed }) => [styles.doneReach, pressed && styles.dim]}>
            <Opens open done />
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }} accessibilityLabel={`Name and note: ${said || 'Add'}`} accessibilityHint="Opens the boxes to type in" onPress={onToggle} style={({ pressed }) => [styles.head, pressed && styles.dim]}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={[styles.wordsText, !!said && { color: colors.text }]}>{said || 'Add a name or note'}</Text>
          <Opens open={false} />
        </Pressable>
      )}
      <Collapse open={open} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={track}>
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
          <Toggle tint={colors.text} value={anytime} onChange={onAnytime} accessibilityLabel="Anytime that day" />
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
  const tone = useFormInk();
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
              {on ? <Ionicons name="checkmark" size={20} color={tone.fill} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------------------------- Game --------------------------------- */

const FORMATS: HitRequest['format'][] = ['singles', 'doubles', 'hit'];

/** Singles, Doubles or Just hitting: GameTabs's answers. */
export const GAME_OPTIONS = FORMATS.map((f) => ({ value: f, words: FORMAT_LABEL[f] }));

/** Around your level (said as the levels it comes to, "3.5 to 4.5"), or any: Options' answers. */
export const levelOptions = (range: string): { value: 'mine' | 'any'; words: string }[] => [{ value: 'mine', words: range }, { value: 'any', words: 'Any level' }];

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
  const { currentUserId } = useApp();
  const { join, busy } = useJoinHit(hit, { then: onJoined });
  const first = poster?.name.split(' ')[0] ?? 'Someone';
  // Yours to take, a spot saved for you included.
  const left = spotsFor(hit, currentUserId);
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
  courtClock: { ...typography.small, color: colors.textMuted, marginTop: -spacing.xs, marginBottom: spacing.sm },
  dim: { opacity: PRESS_DIM },
  // The headline.
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 44 },
  headBig: { minHeight: 46 },
  title: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
  titleBig: { ...font('700'), fontSize: 30, lineHeight: 36, letterSpacing: -1.2, color: colors.text },
  titleSmall: { fontSize: 25, lineHeight: 31, letterSpacing: -0.9 },
  titleNudged: { ...font('700') },
  done: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.text },
  panel: { paddingTop: spacing.xs, paddingBottom: spacing.md, gap: spacing.md },
  after: { color: colors.textMuted },
  // The game: words over a hairline, the chosen one's own line on it.
  tabs: { flexDirection: 'row', gap: 22, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { minHeight: 44, justifyContent: 'center' },
  tabText: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.3 },
  tabLine: { position: 'absolute', left: 0, right: 0, bottom: -StyleSheet.hairlineWidth, height: 2 },
  // Three answers side by side.
  cells: { flexDirection: 'row', gap: spacing.md, paddingTop: spacing.xs },
  cell: { minWidth: 0, minHeight: 56, paddingVertical: spacing.sm, gap: 2 },
  cellLabel: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  cellAnswer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cellValue: { flexShrink: 1, ...font('600'), fontSize: 15, lineHeight: 20, letterSpacing: -0.3 },
  // A line under it, as the note has its box: it reads as somewhere to write.
  nameBox: { flex: 1, minWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  doneReach: { minHeight: 44, justifyContent: 'center' },
  wordsText: { ...typography.body, fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.textMuted, flexShrink: 1 },
  // A coach's form: a line of its own for each answer (Row).
  rowWrap: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.lg, minHeight: 54 },
  rowLabel: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, flexShrink: 0 },
  rowValue: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
  rowPanel: { paddingBottom: spacing.md },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  optionText: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted },
  optionOn: { ...font('500'), color: colors.text },
  // When: the days, then the time wheel straight on the open line's ground, the middle row's band behind it.
  when: { gap: spacing.sm },
  anytime: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.xs },
  anytimeWords: { flex: 1, minWidth: 0 },
  wheels: { flexDirection: 'row', height: WHEEL_ROW * WHEEL_ROWS },
  band: { position: 'absolute', left: 0, right: 0, top: WHEEL_ROW * Math.floor(WHEEL_ROWS / 2), height: WHEEL_ROW, borderRadius: corner(12), backgroundColor: colors.surfaceAlt },
  // Where: plain rows, a hairline between them.
  choice: { flexDirection: 'row', alignItems: 'stretch' },
  choiceWords: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, minHeight: 56 },
  choiceRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  choiceText: { flex: 1, minWidth: 0, gap: 2 },
  choiceName: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  choiceMeta: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  // A hit already up then: the brand's pale tint, the poster's face, one plain question and I'm in.
  join: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: corner(18), backgroundColor: colors.surfaceAlt },
  joinWords: { flex: 1, minWidth: 0, gap: 2 },
  joinTitle: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  joinLine: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
