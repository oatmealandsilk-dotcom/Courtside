import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar } from '@/components/ui/Avatar';
import { BrandMark } from '@/components/BrandMark';
import { TileCover } from '@/components/TileCover';
import { useQuickFollow } from '@/components/FollowPill';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { PRESS_DIM } from '@/theme/press';
import * as haptics from '@/lib/haptics';
import { TextScale, buttonShape, colors, readsOn, spacing, typography, withAlpha } from '@/theme';
import type { NotifsLook } from './look';

/*
 * The Notifications page's rows in its two new looks (features/notifications/look): 'A', Instagram's Activity page,
 * and 'B', an iPhone list like Messages and Mail. The page works out what each row says and where it goes, exactly as
 * it does for today's rows; these only draw it. Nothing here animates: a row is simply there, and changes in place.
 */

export type PlainLook = Exclude<NotifsLook, 'today'>;

/** A person's face: their photo, or their initials on one of the court's quiet tones (Avatar `quiet`). */
export interface Person { name: string; seed: string; uri?: string }
/** Who a row is from: one person, two overlapped (several did it), or CourtSide itself (its mark, like an app's picture). */
export type Face = { kind: 'person'; who: Person } | { kind: 'pair'; front: Person; back: Person } | { kind: 'app' };

const FACE: Record<PlainLook, number> = { A: 44, B: 40 };
const PAIR: Record<PlainLook, number> = { A: 32, B: 28 };

/** The face at the start of a row. */
export function PlainFace({ look, face }: { look: PlainLook; face: Face }) {
  const styles = useThemedStyles(styleDefinitions);
  const size = FACE[look];
  if (face.kind === 'app') {
    // CourtSide's own rows (a recap, a session found, a take-down, the welcome): one face for all of them, the mark on
    // the page's raised ground with a hairline edge, the way the app's icon is the mark on cream. A circle on
    // Instagram's page (an account's picture), a rounded square on the iPhone list (an app's icon in Notification Center).
    return (
      <View style={[styles.appFace, look === 'A' ? styles.appFaceA : styles.appFaceB]}>
        <BrandMark size={look === 'A' ? 24 : 22} />
      </View>
    );
  }
  if (face.kind === 'pair') {
    const small = PAIR[look];
    return (
      <View style={{ width: size, height: size }}>
        {/* The face behind: no initials (`plain`), which it would only show cut in half. */}
        <View style={styles.pairBack}><Avatar quiet plain name={face.back.name} seed={face.back.seed} uri={face.back.uri} size={small} /></View>
        <View style={[styles.pairFront, { borderRadius: small / 2 + 2 }]}><Avatar quiet name={face.front.name} seed={face.front.seed} uri={face.front.uri} size={small} /></View>
      </View>
    );
  }
  return <Avatar quiet name={face.who.name} seed={face.who.seed} uri={face.who.uri} size={size} />;
}

/** A post's picture on the right: the picture, or (`uri` left out) its room kept, empty, while it is still being asked for. */
export interface Thumb { uri?: string; clip: boolean }

export function PlainThumb({ look, thumb }: { look: PlainLook; thumb: Thumb }) {
  const styles = useThemedStyles(styleDefinitions);
  const size = FACE[look];
  return (
    <View style={[styles.thumb, { width: size, height: size }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Simply there: no fade in (transition 0), no stand-in tile before it. */}
      {thumb.uri ? <TileCover uri={thumb.uri} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={0} /> : null}
      {thumb.uri && thumb.clip ? <View style={styles.thumbPlay}><Ionicons name="play" size={8} color={colors.onMedia} /></View> : null}
    </View>
  );
}

/** True once `on` has held for `ms`: a spinner only for an answer that is slow to come back. */
function useLate(on: boolean, ms = 400): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) { setLate(false); return undefined; }
    const t = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return on && late;
}

/** The words a GET-style (B) button wears on its light brand fill: the brand where it reads there, else the text's. */
const getInk = () => (readsOn(colors.brand, colors.bg) ? colors.brand : colors.text);

export interface Ask { label: string; a11y: string; onPress: () => void; busy?: boolean; disabled?: boolean }

/**
 * A row's button. `main` is the one that moves things on (Join, Accept, Message, the welcome's step): on A a flat
 * brand-filled pill, on B App Store's GET (a light brand fill, the word in the brand); the other (Not now, Decline) is
 * flat grey on both. 32 (A) or 30 (B) drawn, 44 to the finger. Busy, it dims, and spins only after 0.4 s.
 */
export function PlainButton({ look, ask, main }: { look: PlainLook; ask: Ask; main: boolean }) {
  useTheme();
  const styles = useThemedStyles(styleDefinitions);
  const spin = useLate(!!ask.busy);
  const ink = !main ? colors.text : look === 'A' ? colors.brandInk : getInk();
  const fill = !main ? colors.surfaceAlt : look === 'A' ? colors.brand : withAlpha(colors.brand, 0.15);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={ask.a11y}
      accessibilityState={{ busy: !!ask.busy, disabled: !!ask.disabled }}
      disabled={ask.disabled}
      hitSlop={look === 'A' ? SLOP_A : SLOP_B}
      onPress={ask.onPress}
      style={({ pressed }) => [styles.button, look === 'A' ? styles.buttonA : styles.buttonB, { backgroundColor: fill }, (pressed || (ask.disabled && !ask.busy)) && { opacity: PRESS_DIM }]}
    >
      {spin
        ? <ActivityIndicator size="small" color={ink} />
        : <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.buttonText, { color: ink }]}>{ask.label}</Text>}
    </Pressable>
  );
}

const SLOP_A = { top: 6, bottom: 6, left: 4, right: 4 } as const;
const SLOP_B = { top: 7, bottom: 7, left: 4, right: 4 } as const;

/**
 * Follow back from the row. A: his quiet Follow (a thin brand outline, the word in the brand), B: GET's light fill.
 * Tapped, it is a grey "Following" (or "Requested", a private account) at once: no tick, no dip, no colour fade. The
 * same quick answer and the same ask before an unfollow as every other Follow (useQuickFollow; the page's onPress).
 */
export function PlainFollow({ look, following, userId, name, onPress }: { look: PlainLook; following: boolean; userId: string; name: string; onPress: () => void }) {
  useTheme();
  const styles = useThemedStyles(styleDefinitions);
  const { followRequests, currentUserId } = useApp();
  const asked = !following && !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === userId);
  // The button gives the buzz on the tap (B: the light selection click), so the follow's own is left out.
  const quick = useQuickFollow(following ? 'following' : asked ? 'requested' : 'none', userId, () => haptics.quietly(onPress));
  const done = quick.shown !== 'none';
  const said = quick.shown === 'following' ? 'Following' : quick.shown === 'requested' ? 'Requested' : 'Follow';
  const restInk = look === 'A' ? (readsOn(colors.brand, colors.surface) ? colors.brand : colors.text) : getInk();
  const press = () => {
    if (look === 'B') haptics.tick(); else haptics.tap();
    quick.press();
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: done }}
      accessibilityLabel={`${said} ${name}`}
      onPress={press}
      hitSlop={look === 'A' ? SLOP_A : SLOP_B}
      style={({ pressed }) => [
        styles.button,
        look === 'A' ? styles.buttonA : styles.buttonB,
        styles.follow,
        done
          ? { backgroundColor: colors.surfaceAlt, borderColor: colors.surfaceAlt }
          : look === 'A' ? { backgroundColor: 'transparent', borderColor: colors.brand } : { backgroundColor: withAlpha(colors.brand, 0.15), borderColor: 'transparent' },
        pressed && { opacity: PRESS_DIM },
      ]}
    >
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.buttonText, { color: done ? colors.text : restInk }]}>{said}</Text>
    </Pressable>
  );
}

/** A section's heading: 16pt (A) or iOS's plain-list 17pt (B), with more air above it than below. */
export function PlainHeading({ look, words, first }: { look: PlainLook; words: string; first: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={[look === 'A' ? styles.headingA : styles.headingB, first && styles.headingFirst]}>
      {words}
    </Text>
  );
}

/** How the server's words follow the verb: a comment's own words after a colon, anything else as its own sentence. */
export type Join = ': ' | '. ';

export interface PlainRowProps {
  look: PlainLook;
  face: Face;
  /** Who (or what) it is from, in bold: "Sam Ortiz", "Sam, Alex and 12 others", "Tennis detected.". */
  who: string;
  /** What they did, as today's row says it: "called off the hit", "" when the heading says it all. */
  verb: string;
  /** What it was about, in the server's words: "Today at 7:00 AM · Alder Park", a comment's words. */
  detail?: string | null;
  join: Join;
  /** "24m", "2h", "Nov 3"; empty for a row that is not dated (the welcome). */
  time: string;
  /** B only: Mail's dot beside the face, until you leave the page (A says it with the New heading). */
  unread: boolean;
  /** The first row under its heading: B draws no line above it. */
  first: boolean;
  /** Nothing to open (a hidden session): no press. */
  dead?: boolean;
  onPress?: () => void;
  label: string;
  hint?: string;
  role?: 'link' | 'text' | 'none';
  /** At the right: a Follow, a Message, the post's picture. */
  trailing?: React.ReactNode;
  /** Under the words: the way to the rules, the line an answer left, Join and Not now. */
  below?: React.ReactNode;
}

/** The words after the verb, joined as a sentence: "called off the hit. Today at 7:00 AM · Alder Park". */
function afterVerb(verb: string, detail: string | null | undefined, join: Join): string {
  if (!detail) return verb;
  if (!verb) return detail;
  return /[.?!:…]$/.test(verb) ? `${verb} ${detail}` : `${verb}${join}${detail}`;
}

/**
 * A row: the face, the words, and what sits at the right. Pressed, the whole width goes grey, as an iPhone cell does.
 * A row that opens nothing of its own (the welcome) is not a button, so its own button stays reachable on its own.
 */
export function PlainRow(props: PlainRowProps) {
  useTheme();
  const styles = useThemedStyles(styleDefinitions);
  const { look, dead, onPress, label, hint, role = 'link' } = props;
  // A: a row with buttons (or an answer's line) under its words keeps its face level with the words' first line, not
  // floating halfway down beside the buttons.
  const style = look === 'A' ? (props.below ? [styles.rowA, styles.rowATop] : styles.rowA) : styles.rowB;
  if (!onPress) return <View style={style}><RowInside {...props} /></View>;
  return (
    <Pressable
      accessibilityRole={dead ? 'text' : role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      disabled={dead}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && !dead && styles.pressed]}
    >
      <RowInside {...props} />
    </Pressable>
  );
}

function RowInside({ look, face, who, verb, detail, join, time, unread, first, trailing, below }: PlainRowProps) {
  const styles = useThemedStyles(styleDefinitions);
  if (look === 'A') {
    // One sentence, the way Instagram's page reads: "Sam Ortiz called off the hit. Today at 7:00 AM · Alder Park  24m".
    // With nothing after the verb it ends on a full stop, as Instagram's do: "Sam Ortiz started following you.  2h".
    const rest = afterVerb(verb, detail, join);
    const said = detail || !rest || /[.?!:…”)]$/.test(rest) ? rest : `${rest}.`;
    return (
      <>
        <PlainFace look="A" face={face} />
        <View style={styles.bodyA}>
          <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={4} style={styles.sentence}>
            <Text style={styles.who}>{who}</Text>
            {said ? ` ${said}` : ''}
            {/* The time never breaks across lines ("Oct" at one line's end, "9" on the next): its own space is a no-break one. */}
            {time ? <Text style={styles.time}>{`  ${time.replace(/ /g, '\u00A0')}`}</Text> : null}
          </Text>
          {below}
        </View>
        {trailing}
      </>
    );
  }
  // B: Messages' and Mail's cell. The name with the time at its right; what happened under it in grey, the post's
  // picture or the Follow at its right; a line above that starts where the words start; Mail's dot in the margin.
  // Under the name the verb starts the line, as a message does: "Up for a hit today", "Playing at Rowena Courts" (the
  // sentence's "is" / "are" left to the name above it), "Called off the hit. Today at 7:00 AM · Alder Park".
  const rest = afterVerb(verb.replace(/^(?:is|are) (?=\S)/, ''), detail, join);
  const line = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : '';
  return (
    <>
      {unread ? <View style={styles.dotB} /> : null}
      <View style={styles.faceB}><PlainFace look="B" face={face} /></View>
      <View style={styles.bodyB}>
        {first ? null : <View style={styles.lineB} />}
        <View style={styles.topLineB}>
          {/* A title, as Mail's sender is: CourtSide's own ("Tennis detected.") without the sentence's full stop. */}
          <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={1} style={[styles.whoB, styles.flex]}>{face.kind === 'app' ? who.replace(/\.$/, '') : who}</Text>
          {time ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.timeB}>{time}</Text> : null}
        </View>
        {line || trailing ? (
          <View style={styles.underLineB}>
            <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={3} style={[styles.whatB, styles.flex]}>{line}</Text>
            {trailing}
          </View>
        ) : null}
        {below}
      </View>
    </>
  );
}

/** A line of muted words under a row's sentence: what an answer did ("You’re in. …"), or the reason for a take-down. */
export function PlainNote({ words }: { words: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.note}>{words}</Text>;
}

/** Two buttons side by side under a row's words: Join and Not now, Accept and Decline. */
export function PlainAsks({ look, yes, no }: { look: PlainLook; yes: Ask; no: Ask }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.asks}>
      <View style={styles.askCell}><PlainButton look={look} ask={yes} main /></View>
      <View style={styles.askCell}><PlainButton look={look} ask={no} main={false} /></View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  flex: { flex: 1 },
  // Full width under the finger: the row runs out over the page's side margins and brings its own.
  rowA: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
  },
  rowATop: { alignItems: 'flex-start' },
  rowB: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginHorizontal: -spacing.lg,
    paddingLeft: spacing.lg,
  },
  pressed: { backgroundColor: colors.surfaceAlt },
  bodyA: { flex: 1, gap: spacing.sm },
  sentence: { ...typography.body, color: colors.text, lineHeight: 20 },
  who: { ...typography.bodyStrong, color: colors.text },
  time: { ...typography.body, color: colors.textMuted },
  // B's words sit in a column that runs to the screen's edge, so the line above it starts where the words start.
  faceB: { paddingVertical: 10 },
  bodyB: { flex: 1, paddingVertical: 10, paddingRight: spacing.lg, gap: 2 },
  lineB: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  topLineB: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  whoB: { ...typography.bodyStrong, color: colors.text, lineHeight: 20 },
  timeB: { ...typography.body, color: colors.textMuted },
  underLineB: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  whatB: { ...typography.body, color: colors.textMuted, lineHeight: 20 },
  // Mail's unread dot, in the margin beside the face, level with its middle.
  dotB: { position: 'absolute', left: 4, top: 10 + 20 - 4.5, width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.brand },
  appFace: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  appFaceA: { width: 44, height: 44, borderRadius: 22 },
  appFaceB: { width: 40, height: 40, borderRadius: 9, ...buttonShape.curve },
  pairBack: { position: 'absolute', right: 0, top: 0 },
  pairFront: { position: 'absolute', left: 0, bottom: 0, borderWidth: 2, borderColor: colors.bg },
  thumb: { borderRadius: 6, ...buttonShape.curve, overflow: 'hidden' },
  thumbPlay: { position: 'absolute', right: 3, bottom: 3, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  buttonA: { minHeight: 32, borderRadius: buttonShape.smallRadius, ...buttonShape.curve },
  buttonB: { minHeight: 30, borderRadius: 15 },
  follow: { minWidth: 96, borderWidth: 1 },
  buttonText: { ...typography.smallStrong, fontSize: 14 },
  asks: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.sm },
  askCell: { minWidth: 92 },
  note: { ...typography.body, color: colors.textMuted, lineHeight: 20 },
  headingA: { ...typography.bodyStrong, fontSize: 16, color: colors.text, marginTop: 20, paddingBottom: spacing.xs },
  headingB: { ...typography.heading, color: colors.text, marginTop: spacing.xl, paddingBottom: spacing.xs },
  headingFirst: { marginTop: spacing.xs },
});
