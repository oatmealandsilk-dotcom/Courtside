import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { flameInk } from '@/features/streak/flameColor';
import { LiveDot } from '@/components/LiveDot';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { Duration } from '@/components/session/Duration';
import type { DetectedActivity } from '@/data/types';
import { activityTitle, spokenDuration } from '@/features/activity/format';
import { pickSource } from '@/features/activity/recent';
import { isTennisActivity, workoutIcon } from '@/features/activity/workouts';
import type { SessionSheetLook } from '@/features/session/sessionSheetLook';
import { startedWords, waitingLabel, waitingTitle } from '@/features/sessionChooser/parts';
import type { CalendarDay } from '@/features/sessionChooser/useSessionChoices';
import { duration } from '@/lib/format';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, readsOn, spacing, typography, withAlpha } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { TextScale, oneLine } from '@/theme/textScale';

/*
 * The Session sheet's refined looks (SESSION_SHEET_LOOK 'A' | 'B' | 'C', features/session/sessionSheetLook): the same
 * four parts in the same order as today's (parts.tsx), the same words and the same taps, drawn plainer. No uppercase
 * labels, no tags, no icons in tinted circles, no fade or sheen: the theme's one green is kept for the things to press
 * (and, in C, the week's time, as today). Every colour comes from the theme, so Night and the city courts follow.
 */

export type SheetLookProps = {
  look: Exclude<SessionSheetLook, 'today'>;
  minutes: number;
  streak: number;
  days: CalendarDay[];
  court: { name: string; why: string } | null;
  waiting: DetectedActivity[];
  hint: string;
  onStart: () => void;
  onLog: (id: string) => void;
  onByHand: () => void;
  /** In Start a session's place: the hit you are at (HitNow). */
  hero?: React.ReactNode;
};

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const START_LABEL = (court: SheetLookProps['court']) => `Start a session${court ? ` at ${court.name}` : ''}. A timer, from Start to Finish`;

/** The whole sheet's body in look A, B or C (what goes in the Session sheet's scroll view). */
export function SessionSheetBody(p: SheetLookProps) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={p.look === 'B' ? styles.bodyB : styles.body}>
      <Week {...p} />
      {p.hero ?? null}
      {p.hero ? null : p.look === 'A' ? <StartA {...p} /> : p.look === 'B' ? <StartB {...p} /> : <StartC {...p} />}
      <View style={p.look === 'B' ? styles.partB : styles.part}>
        {p.waiting.length ? (
          <>
            <View style={styles.head}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headTitle} accessibilityRole="header">
                Log one you played<Text style={styles.headCount}>{`  ${p.waiting.length}`}</Text>
              </Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headHint}>{p.hint}</Text>
            </View>
            <View style={p.look === 'B' ? styles.group : styles.list}>
              {p.waiting.map((x, i) => <Waiting key={x.id} look={p.look} first={i === 0} activity={x} onPress={() => p.onLog(x.id)} />)}
            </View>
          </>
        ) : null}
        <View style={p.look === 'B' ? [styles.group, p.waiting.length ? styles.groupGap : null] : [styles.list, p.waiting.length ? styles.listLast : null]}>
          <ByHand look={p.look} onPress={p.onByHand} />
        </View>
      </View>
    </View>
  );
}

/** What a screen reader hears for the week, the same words as today's strip. */
function weekSpoken(minutes: number, streak: number, days: CalendarDay[]): string {
  const played = days.filter((d) => d.minutes > 0).length;
  const todayOn = days.some((d) => d.today && d.minutes > 0);
  const shown = streak >= 2 ? streak : 0;
  return `This week: ${minutes > 0 ? `${spokenDuration(minutes)} on court, ${played} ${played === 1 ? 'day' : 'days'} played` : 'nothing on court yet'}${shown ? `, day ${shown} streak` : ''}. Today ${todayOn ? 'played' : 'not played yet'}.`;
}

/** The streak in words beside a small flame: no pill, no shadow. */
function Streak({ streak }: { streak: number }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.streak}>
      <Ionicons name="flame" size={14} color={flameInk(streak)} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.streakText}>{`Day ${streak} streak`}</Text>
    </View>
  );
}

/** Your week: its time on court, the streak, and Monday to Sunday (dots in A and C, a ring a day in B). */
function Week({ look, minutes, streak, days }: SheetLookProps) {
  const styles = useThemedStyles(styleDefinitions);
  const shown = streak >= 2 ? streak : 0;
  const played = days.filter((d) => d.minutes > 0).length;
  const fresh = (
    <View style={styles.fresh}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.freshTitle}>{shown ? 'Keep it going today' : 'Your week starts here'}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted13}>Play or log tennis today and it gets its tick.</Text>
    </View>
  );
  const time = look === 'A' ? (
    <View style={styles.timeLineA}>
      <Duration minutes={minutes} size={24} color={colors.text} unitColor={colors.textMuted} play />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.timeWordsA}>on court this week</Text>
    </View>
  ) : (
    <View style={styles.timeLine}>
      <Duration minutes={minutes} size={look === 'B' ? 34 : 32} color={look === 'B' ? colors.text : colors.brand} unitColor={colors.textMuted} play />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.timeWords}>on court</Text>
    </View>
  );
  return (
    <View style={styles.week} accessible accessibilityRole="summary" accessibilityLabel={weekSpoken(minutes, streak, days)}>
      <View style={styles.weekInner} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {look === 'A' ? (
          <View style={styles.weekTop}>
            {minutes > 0 ? time : fresh}
            {shown ? <Streak streak={shown} /> : null}
          </View>
        ) : (
          <>
            <View style={styles.weekTop}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.weekLabel}>This week</Text>
              {shown ? <Streak streak={shown} /> : null}
            </View>
            {minutes > 0 ? time : fresh}
          </>
        )}
        <View style={styles.days}>
          {days.map((d) => {
            const on = d.minutes > 0;
            const invite = d.today && !on;
            const quiet = d.later || (played === 0 && !d.today);
            const letter = d.today ? 'Today' : DAY_LETTER[new Date(`${d.day}T12:00:00`).getDay()];
            return (
              <View key={d.day} style={styles.dayCol}>
                {look === 'B' ? (
                  <View style={[styles.ring, on && styles.ringOn]}>{on ? <Ionicons name="checkmark" size={14} color={colors.brand} /> : invite ? <LiveDot size={7} color={colors.brand} /> : null}</View>
                ) : (
                  <View style={[styles.dot, on ? styles.dotOn : invite ? styles.dotInvite : quiet ? styles.dotQuiet : styles.dotPast]}>
                    {on ? <Ionicons name="checkmark" size={look === 'A' ? 13 : 14} color={colors.brandInk} /> : null}
                  </View>
                )}
                <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayLetter, d.today && styles.dayToday]}>{letter}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** A: the clock big on the sheet, your court beside it, and one full-width green Start button under them. */
function StartA({ court, onStart }: SheetLookProps) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={START_LABEL(court)} onPress={onStart} style={styles.startA}>
      {({ pressed }) => (
        <>
          <View style={styles.clockRowA}>
            <View style={styles.grow}>
              {/* Always one line: at a large iPhone text size on a 375pt-wide phone, beside a long court name, it would wrap mid-number. */}
              <Text style={styles.clockA} {...oneLine(1.2)}>0:00:00</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted13}>The clock runs from Start to Finish.</Text>
            </View>
            <View style={styles.courtA}>
              <View style={styles.courtNameRow}>
                <CourtGlyph size={14} color={colors.textMuted} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.courtName} numberOfLines={1}>{court ? court.name : 'Pick your court'}</Text>
              </View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.muted13, styles.right]} numberOfLines={1}>{court ? court.why : 'as you start'}</Text>
            </View>
          </View>
          <View style={[styles.buttonA, pressed && styles.pressed]}>
            <Ionicons name="play" size={17} color={colors.brandInk} />
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.buttonText}>Start a session</Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

/** B: one solid green card (no fade, no sheen): what it is, the clock, a round Start, your court at its foot. */
function StartB({ court, onStart }: SheetLookProps) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={START_LABEL(court)} onPress={onStart} style={({ pressed }) => [styles.cardB, pressed && styles.pressed]}>
      <View style={styles.cardBTop}>
        <View style={styles.grow}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.cardBTitle}>Start a session</Text>
          <Text style={styles.clockB} maxFontSizeMultiplier={1.2}>0:00:00</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardBNote}>The clock runs from Start to Finish.</Text>
        </View>
        <View style={styles.goB}><Ionicons name="play" size={26} color={colors.brand} style={styles.goIcon} /></View>
      </View>
      <View style={styles.cardBFoot}>
        <CourtGlyph size={14} color={colors.brandInk} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardBCourt} numberOfLines={1}>{court ? court.name : 'Pick your court as you start'}</Text>
        {court ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardBWhy} numberOfLines={1}>{court.why}</Text> : null}
      </View>
    </Pressable>
  );
}

/** C: one compact solid green row: a round Start, the words and your court, the clock at rest at its end. */
function StartC({ court, onStart }: SheetLookProps) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={START_LABEL(court)} onPress={onStart} style={({ pressed }) => [styles.rowC, pressed && styles.pressed]}>
      <View style={styles.goC}><Ionicons name="play" size={20} color={colors.brand} style={styles.goIconC} /></View>
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.cardBTitle} numberOfLines={1}>Start a session</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardBNote} numberOfLines={1}>{court ? `${court.name} · ${court.why}` : 'Pick your court as you start'}</Text>
      </View>
      <Text style={styles.clockC} maxFontSizeMultiplier={1.2}>0:00:00</Text>
    </Pressable>
  );
}

/**
 * A tracker's session waiting: how long, what and when with the tracker in grey words, and "Log it". The whole row is
 * the button (64pt and up, so the finger always has room). In A, "Log it" is drawn as a small button in the theme's
 * soft green (owner, Dec 15, picking A: "the log it needs to also be more apparent"), a step quieter than the solid
 * Start a session above it, and it gives a little as the row is held.
 */
function Waiting({ look, activity: x, first, onPress }: { look: SheetLookProps['look']; activity: DetectedActivity; first: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const source = pickSource({ type: 'tracker', activity: x });
  // The theme's green on its soft green where it reads (4.5:1), else the theme's text (Melbourne's light blue).
  const logInk = readsOn(colors.brand, colors.brandDim) ? colors.brand : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={waitingLabel(x)}
      onPress={onPress}
      style={({ pressed }) => [look === 'B' ? styles.rowB : styles.row, pressed && styles.pressed]}
    >
      {({ pressed }) => (
        <>
          <Ionicons name={isTennisActivity(x) ? 'tennisball-outline' : workoutIcon(x.sport)} size={22} color={look === 'B' ? colors.brand : colors.textMuted} style={styles.rowIcon} />
          <View style={[styles.rowMain, !first && (look === 'B' ? styles.insetLine : styles.line)]}>
            <View style={styles.grow}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowTime}>{duration(x.minutes)}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted13} numberOfLines={2}>{`${waitingTitle(x)} · ${startedWords(x)} · ${source}`}</Text>
            </View>
            {look === 'B' ? (
              <View style={styles.logB}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.logBText}>Log it</Text></View>
            ) : look === 'A' ? (
              <View style={[styles.logA, pressed && styles.logAPressed]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.logAText, { color: logInk }]}>Log it</Text>
              </View>
            ) : (
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.logText}>Log it</Text>
            )}
          </View>
        </>
      )}
    </Pressable>
  );
}

/** Log one yourself, as a row with a chevron. */
function ByHand({ look, onPress }: { look: SheetLookProps['look']; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Log one yourself" onPress={onPress} style={({ pressed }) => [look === 'B' ? styles.rowB : styles.row, pressed && styles.pressed]}>
      <Ionicons name="add" size={24} color={look === 'B' ? colors.brand : colors.text} style={styles.rowIcon} />
      <View style={styles.rowMain}>
        <View style={styles.grow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.byHandTitle}>Log one yourself</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.muted13} numberOfLines={1}>Practice, a match or a workout.</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={colors.textFaint} />
      </View>
    </Pressable>
  );
}

const ICON_W = 26;

const styleDefinitions = StyleSheet.create({
  body: { gap: spacing.xl },
  bodyB: { gap: spacing.xl },
  part: { gap: spacing.sm },
  partB: { gap: spacing.sm },
  grow: { flex: 1, minWidth: 0 },
  right: { textAlign: 'right' },
  pressed: { opacity: PRESS_DIM },
  muted13: { ...typography.small, lineHeight: 18, color: colors.textMuted },

  // The week.
  week: {},
  weekInner: { gap: spacing.md },
  weekTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  weekLabel: { ...typography.bodyStrong, color: colors.text },
  timeLineA: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, flexShrink: 1 },
  timeWordsA: { ...typography.small, color: colors.textMuted, flexShrink: 1, marginBottom: 4 },
  timeLine: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: -6 },
  timeWords: { ...typography.small, color: colors.textMuted, marginBottom: 6 },
  fresh: { gap: 2, flexShrink: 1 },
  freshTitle: { ...typography.heading, color: colors.text },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  streakText: { ...typography.smallStrong, color: colors.text },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { alignItems: 'center', gap: 5, minWidth: 34 },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.brand },
  dotInvite: { borderWidth: 1.5, borderColor: colors.brand },
  dotPast: { borderWidth: 1, borderColor: colors.borderStrong },
  dotQuiet: { backgroundColor: colors.surfaceAlt, transform: [{ scale: 0.3 }] },
  ring: { width: 30, height: 30, borderRadius: 15, borderWidth: 4, borderColor: withAlpha(colors.brand, 0.16), alignItems: 'center', justifyContent: 'center' },
  ringOn: { borderColor: colors.brand },
  dayLetter: { ...font('500'), fontSize: 12, color: colors.textMuted },
  dayToday: { ...font('600'), color: colors.text },

  // A: the clock and one green button.
  startA: { gap: spacing.md },
  clockRowA: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  clockA: { ...font('500'), fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: colors.text, fontVariant: ['tabular-nums'] },
  courtA: { alignItems: 'flex-end', flexShrink: 1, maxWidth: '50%' },
  courtNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  courtName: { ...typography.smallStrong, lineHeight: 18, color: colors.text, flexShrink: 1 },
  buttonA: { minHeight: 50, borderRadius: buttonShape.radius, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: spacing.lg },
  buttonText: { ...font('600'), fontSize: 16, color: colors.brandInk },

  // B: the solid green card.
  cardB: { borderRadius: corner(22), backgroundColor: colors.brand, padding: spacing.lg, gap: 14 },
  cardBTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardBTitle: { ...typography.heading, color: colors.brandInk },
  clockB: { ...font('500'), fontSize: 38, lineHeight: 44, letterSpacing: -1.1, color: colors.brandInk, fontVariant: ['tabular-nums'], marginTop: 4 },
  cardBNote: { ...typography.small, lineHeight: 18, color: withAlpha(colors.brandInk, 0.86) },
  goB: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.brandInk, alignItems: 'center', justifyContent: 'center' },
  goIcon: { marginLeft: 4 },
  cardBFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: withAlpha(colors.brandInk, 0.3) },
  cardBCourt: { ...typography.smallStrong, color: colors.brandInk, flexShrink: 1 },
  cardBWhy: { ...typography.small, color: withAlpha(colors.brandInk, 0.86), flexShrink: 0 },

  // C: the compact green row.
  rowC: { minHeight: 72, borderRadius: corner(18), backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, paddingLeft: 12, paddingRight: spacing.lg },
  goC: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brandInk, alignItems: 'center', justifyContent: 'center' },
  goIconC: { marginLeft: 3 },
  clockC: { ...font('500'), fontSize: 20, letterSpacing: -0.4, color: withAlpha(colors.brandInk, 0.86), fontVariant: ['tabular-nums'] },

  // The lists.
  head: { gap: 2 },
  headTitle: { ...typography.heading, color: colors.text },
  headCount: { ...font('400'), color: colors.textMuted },
  headHint: { ...typography.small, color: colors.textMuted },
  list: {},
  // Log one yourself under the list: a full-width hairline between the two.
  listLast: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, marginTop: spacing.xs },
  group: { borderRadius: corner(14), backgroundColor: colors.bgElevated, overflow: 'hidden' },
  groupGap: { marginTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64 },
  rowB: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingLeft: spacing.lg },
  rowIcon: { width: ICON_W, textAlign: 'center' },
  rowMain: { flex: 1, minWidth: 0, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 11, paddingRight: spacing.xs },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  insetLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowTime: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, fontVariant: ['tabular-nums'] },
  logText: { ...font('600'), fontSize: 15, color: colors.brand, paddingVertical: 8, paddingLeft: spacing.sm },
  // A's Log it: the app's compact button (Follow's size and corner) in the theme's soft green, never squeezed by the words.
  logA: { minHeight: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  logAText: { ...font('600'), fontSize: 15, color: colors.brand },
  logAPressed: { transform: [{ scale: PRESS_SHRINK }] },
  logB: { minHeight: 32, paddingHorizontal: 14, borderRadius: corner(10), backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md - spacing.xs },
  logBText: { ...font('600'), fontSize: 14, color: colors.brandInk },
  byHandTitle: { ...typography.bodyStrong, color: colors.text },
});
