import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type TextStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';

import { useFormInk } from '@/components/hits/formTone';
import { PickBox, PickFill, PickMark, PickWords } from '@/components/PickEase';
import { Press } from '@/components/Press';
import { Chip, BrandWash } from '@/components/ui';
import { Collapse } from '@/components/ui/Collapse';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, lift, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { brandBoxShadow } from '@/theme/fillMode';
import { corner, trackCorner } from '@/theme/look';
import { usePathname } from 'expo-router';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/**
 * The sheets the no-boxes look leaves exactly as they are: the log-session sheet and the Session sheet (owner's
 * standing rule: never change the log-session sheet), and the live session sheet (the Start/Finish flow he signed off on Oct 7).
 */
const KEEP_SUBMIT = /^\/(log-session|new-session|live-session)(\/|$)/;

/*
 * The pieces every sheet's form is built from, in the app's own language
 * rather than a form's: the page titles' light weight, section heads like
 * "Ask a coach", the Community tab's chips (the chosen one filled with ink),
 * white fields and tiles lifted on a soft shadow instead of outlined boxes,
 * and green kept for the one thing to press.
 */

/** The sheet's title, a line under it that can change as you fill it in, and a round close. `lines`: how many lines the line may run to (one unless said). */
export function SheetTitle({ title, line, lineTone = 'muted', lines = 1, onClose, titleSize }: { title: string; /** Words, or words with a tappable part (nested Text). */ line?: React.ReactNode; lineTone?: 'muted' | 'brand'; lines?: number; onClose: () => void; /** A little smaller than the usual 24, for a longer title that should stay on one line on a phone. */ titleSize?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  // No boxes: the close is the plain ×, no disc and no shadow (not on the sheets it leaves as they are).
  const path = usePathname();
  const plainClose = noBoxes(42) && !KEEP_SUBMIT.test(path);
  return (
    <View style={styles.titleRow}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, titleSize ? { fontSize: titleSize, letterSpacing: -0.03 * titleSize } : null]}>{title}</Text>
        {line ? <Text style={[styles.line, lineTone === 'brand' && styles.lineBrand]} numberOfLines={lines}>{line}</Text> : null}
      </View>
      <Press accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={[styles.close, plainClose && styles.plainClose]}>
        <Ionicons name="close" size={plainClose ? 22 : 18} color={colors.textMuted} />
      </Press>
    </View>
  );
}

/**
 * A part of the form under a heading, the way the Coaching page heads its parts.
 * `strong`: the heading in the page's ink at reading size, for a sheet whose
 * choices are drawn light (`soft`) and so no longer carry the page on their own.
 */
export function Section({ title, hint, right, strong = false, children }: { title: string; hint?: string; right?: React.ReactNode; strong?: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.section, strong && styles.sectionStrong]}>
      <View style={[styles.sectionHead, strong && styles.sectionHeadStrong]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.sectionTitle, strong && styles.sectionTitleStrong]} accessibilityRole={strong ? 'header' : undefined}>{title}</Text>
          {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.sectionHint, strong && styles.sectionHintStrong]}>{hint}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** A small pill's reach: well past it above and below, barely sideways, so the two halves of a switch never take each other's taps. */
const SMALL_REACH = { top: 8, bottom: 8, left: 1, right: 1 } as const;
/** How wide the fade is at the end of a sideways row. */
const FADE = 32;

/**
 * One choice drawn light (`soft` on Chips and ChipStrip): a white pill on the
 * page's soft shadow that, once chosen, takes the brand's pale tint and a ring
 * in the brand, its words in ink. Quieter than an ink-filled chip, so a sheet
 * of several choices keeps the one filled thing for its button.
 */
function SoftPill({ label, a11y, on, onPress, fill = false, small = false, onLayout }: { label: string; a11y?: string; on: boolean; onPress: () => void; fill?: boolean; small?: boolean; onLayout?: (e: LayoutChangeEvent) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable onLayout={onLayout} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={a11y ?? label} hitSlop={small ? SMALL_REACH : 4} onPress={onPress} style={fill && styles.pillFill}>
      {({ pressed }) => (
        <PickBox style={[styles.pill, small && styles.pillSmall, fill && styles.pillFilled, on && styles.pillOn, pressed && !on && styles.pressed]}>
          <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, small && styles.pillTextSmall, on && styles.pillTextOn]} numberOfLines={1}>{label}</PickWords>
        </PickBox>
      )}
    </Pressable>
  );
}

/** One choice among a few, as the Community tab's chips: the chosen one filled with ink. Tap it again to clear, if clearing is allowed. */
export function Chips<T extends string>({ options, value, onChange, clearable = false, brand = false, soft = false, fill = false, small = false, label }: {
  /** `a11y`: what a screen reader says for a chip whose words are shorthand (":30" is "Half past"). */
  options: { value: T; label: string; a11y?: string }[]; value: T | undefined; onChange: (v: T | undefined) => void; clearable?: boolean;
  /** The chosen one in the brand colour with a tick (a match's result). */ brand?: boolean;
  /** Drawn light: white pills, the chosen one tinted and ringed in the brand (see SoftPill). */ soft?: boolean;
  /** Soft only: the pills share the row's width equally (three game types across). */ fill?: boolean;
  /** Soft only: small pills held in one white capsule, a two-way switch beside a heading (":00 / :30"). */ small?: boolean;
  /** What a screen reader calls the group. */ label?: string;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.chips, fill && styles.chipsFill, soft && small && styles.chipsTrack]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => (soft ? (
        <SoftPill key={o.value} label={o.label} a11y={o.a11y} on={value === o.value} fill={fill} small={small} onPress={() => onChange(clearable && value === o.value ? undefined : o.value)} />
      ) : (
        <Chip key={o.value} label={o.label} selected={value === o.value} tint={brand ? undefined : colors.text} ink={brand ? colors.brandInk : colors.bg} icon={brand ? 'checkmark' : undefined} onPress={() => onChange(clearable && value === o.value ? undefined : o.value)} />
      )))}
    </View>
  );
}

/**
 * Choices as small white tiles on a shadow, a top line and a big one: days of the week, lengths of a session.
 * `reveal` (a sideways row only): opened on a choice further along than the screen shows (a session from two
 * weeks ago, being edited), the row starts scrolled to it.
 */
export function Tiles<T extends string | number>({ options, value, onChange, scroll = false, inCard = false, reveal = false, soft = false }: { options: { value: T; top: string; main: string; label?: string; /** Drawn in place of the two lines (a length as "1h 30m", big figures and small units). */ draw?: (on: boolean) => React.ReactNode }[]; value: T; onChange: (v: T) => void; scroll?: boolean; inCard?: boolean; reveal?: boolean; /** The chosen tile tinted and ringed in the brand rather than filled with ink, to match soft chips. */ soft?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const scroller = useRef<ScrollView>(null);
  // Where the chosen tile lies and how wide the row is, once each is laid out; brought into view once, never again under your thumb.
  const seen = useRef({ row: 0, x: -1, w: 0, done: !reveal });
  const bringIn = () => {
    const s = seen.current;
    if (s.done || !s.row || s.x < 0) return;
    s.done = true;
    if (s.x + s.w <= s.row - 32) return;
    scroller.current?.scrollTo({ x: Math.max(0, s.x - (s.row - s.w) / 2), animated: false });
  };
  const tiles = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable key={String(o.value)} onLayout={scroll && on && !seen.current.done ? (e) => { seen.current.x = e.nativeEvent.layout.x; seen.current.w = e.nativeEvent.layout.width; bringIn(); } : undefined} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.label ?? `${o.top} ${o.main}`} onPress={() => onChange(o.value)} style={({ pressed }) => [styles.tile, inCard && styles.tileInCard, scroll ? styles.tileFixed : styles.tileFlex, soft && styles.tileSoft, pressed && !on && { opacity: 0.8 }]}>
        <PickFill on={on} style={[styles.tilePick, soft ? styles.tileSoftOn : styles.tileOn]} />
        {o.draw ? o.draw(on) : (
          <>
            <PickWords style={[styles.tileTop, on && (soft ? styles.tileSoftTopOn : styles.tileInk)]}>{o.top}</PickWords>
            <PickWords style={[styles.tileMain, on && !soft && styles.tileInk]}>{o.main}</PickWords>
          </>
        )}
      </Pressable>
    );
  });
  if (!scroll) return <View style={styles.tileRow}>{tiles}</View>;
  return (
    <View style={[{ marginHorizontal: -spacing.lg }, soft && styles.shadowRoom]}>
      <ScrollView ref={scroller} onLayout={reveal ? (e) => { seen.current.row = e.nativeEvent.layout.width; bringIn(); } : undefined} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.tileRow, { paddingHorizontal: spacing.lg, paddingVertical: 6 }]}>{tiles}</ScrollView>
      <LinearGradient pointerEvents="none" colors={inCard ? [`${colors.surface}00`, colors.surface] : [`${colors.bg}00`, colors.bg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fadeRight} />
    </View>
  );
}

/**
 * A row of chips that scrolls sideways, fading at the edge so it reads as "more this way".
 * `reveal`: the chosen chip is kept in view: brought in when it is chosen half under the fade, or when the
 * row changes around it (another day's hours, every time relabelled), and never moved under your thumb otherwise.
 */
export function ChipStrip<T extends string | number>({ options, value, onChange, inCard = false, soft = false, label, reveal = false }: { options: { value: T; label: string; a11y?: string }[]; value: T; onChange: (v: T) => void; inCard?: boolean; /** Drawn light, as soft Chips. */ soft?: boolean; /** What a screen reader calls the row. */ label?: string; reveal?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const scroller = useRef<ScrollView>(null);
  // How wide the row is, how far it has been scrolled, and how wide each chip is (by its value and words, so a
  // chip relabelled ":30" waits for its new width). Where a chip lies is added up from the widths: a browser
  // reports a size that changed, never a chip that only moved along.
  const geo = useRef({ row: 0, at: 0, content: 0, widths: new Map<string, number>(), pending: false, animate: false });
  // Scrolled to the end, the fade has nothing more to hint at and would only dim the last chip.
  const [atEnd, setAtEnd] = useState(false);
  const checkEnd = () => { const g = geo.current; const end = g.row > 0 && g.content > 0 && g.at + g.row >= g.content - 2; if (end !== atEnd) setAtEnd(end); };
  const keyOf = (o: { value: T; label: string }) => `${String(o.value)}|${o.label}`;
  /** Scrolls the chosen chip clear of the edge and the fade; false until every chip before it is measured. */
  const keepInView = () => {
    const g = geo.current;
    if (!g.row) return false;
    let x = spacing.lg;
    for (const o of options) {
      const w = g.widths.get(keyOf(o));
      if (w === undefined) return false;
      if (o.value === value) {
        const left = x - spacing.lg;
        const right = x + w + FADE - g.row;
        const to = left < g.at ? left : right > g.at ? right : null;
        if (to !== null) scroller.current?.scrollTo({ x: Math.max(0, to), animated: g.animate });
        return true;
      }
      x += w + spacing.sm;
    }
    return true;
  };
  // A new choice, or new choices around it (another day's hours, every time relabelled): bring it in once measured.
  const choices = options.map(keyOf).join(',');
  useEffect(() => {
    if (!reveal) return;
    const g = geo.current;
    g.pending = true;
    g.animate = g.row > 0;
    if (keepInView()) g.pending = false;
  }, [value, choices]); // eslint-disable-line react-hooks/exhaustive-deps
  const settle = () => { const g = geo.current; if (g.pending && keepInView()) g.pending = false; };
  const measured = (o: { value: T; label: string }) => (reveal ? (e: LayoutChangeEvent) => {
    geo.current.widths.set(keyOf(o), e.nativeEvent.layout.width);
    settle();
  } : undefined);
  return (
    <View style={[{ marginHorizontal: -spacing.lg }, soft && styles.shadowRoom]}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} accessibilityRole={soft ? 'radiogroup' : undefined} accessibilityLabel={label}
        scrollEventThrottle={reveal ? 32 : undefined}
        onScroll={reveal ? (e) => { geo.current.at = e.nativeEvent.contentOffset.x; checkEnd(); } : undefined}
        onContentSizeChange={reveal ? (w) => { geo.current.content = w; checkEnd(); } : undefined}
        onLayout={reveal ? (e) => { geo.current.row = e.nativeEvent.layout.width; settle(); checkEnd(); } : undefined}
        contentContainerStyle={[styles.chips, { flexWrap: 'nowrap', paddingHorizontal: spacing.lg }, soft && styles.stripSoft]}>
        {options.map((o) => (soft
          ? <SoftPill key={String(o.value)} onLayout={measured(o)} label={o.label} a11y={o.a11y} on={value === o.value} onPress={() => onChange(o.value)} />
          : reveal ? (
            <View key={String(o.value)} onLayout={measured(o)}>
              <Chip label={o.label} selected={value === o.value} tint={colors.text} ink={colors.bg} onPress={() => onChange(o.value)} />
            </View>
          ) : <Chip key={String(o.value)} label={o.label} selected={value === o.value} tint={colors.text} ink={colors.bg} onPress={() => onChange(o.value)} />))}
      </ScrollView>
      <LinearGradient pointerEvents="none" colors={inCard ? [`${colors.surface}00`, colors.surface] : [`${colors.bg}00`, colors.bg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.fadeRight, reveal && atEnd && styles.fadeGone]} />
    </View>
  );
}

/**
 * The one green thing on the sheet. Until the form is ready it waits quietly
 * in grey, saying what is missing; once pressed it stays green and turns a
 * small wheel while it works, saying what it is doing ("Signing in…").
 */
export function Submit({ label, onPress, disabled = false, busy = false, waiting, busyLabel, short = false, radius: corner, page = false, onWaiting, done = false }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean; waiting?: string; busyLabel?: string; /** A page's button height (44), for a small pop-up card rather than a sheet. */ short?: boolean; /** Its corner, when a small card it sits in has a tighter one than a button's own (buttonShape.radius). */ radius?: number; /** A whole page's main button, not a sheet's (the sign-in form, the reset-password page): it keeps today's green, as no board shows it in ink. */ page?: boolean;
  /**
   * While it waits (`disabled`, not busy), a tap is not lost: it shows what is missing (the hit form's look E scrolls to
   * the court or the time and marks it). It still looks waiting; without this a waiting button takes no taps, as before.
   */
  onWaiting?: () => void;
  /** It went through: a tick before the label ("Scheduled · Tomorrow 6pm"), in the ready look, taking no more taps (the hit form's look E). */
  done?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const off = disabled || busy;
  const tone = useFormInk();
  const toneFill = tone.green ? { backgroundColor: tone.fill } : null;
  const toneInk = tone.green ? { color: tone.ink } : null;
  // Waiting with somewhere to send you: pressable, and says what it does.
  const guides = disabled && !busy && !!onWaiting;
  const press = guides ? onWaiting! : onPress;
  const shut = off && !guides;
  const hint = guides ? 'Shows what is still missing' : undefined;
  const pathname = usePathname();
  if (done) return <SubmitDone label={label} radius={corner} />;
  // No boxes: today's arrangement kept, the full-width button at the sheet's foot (owner, Nov 28: "keep 42
  // but optimize again"), in ink instead of green: no wash, no green glow, the ink button's smaller corner. While it
  // waits for the form it is today's quiet grey with its hint, so a black slab never reads as pressable when it is not.
  if (noBoxes(42) && !page && !KEEP_SUBMIT.test(pathname)) {
    return (
      <Press dip reach={false} accessibilityRole="button" accessibilityState={{ disabled: shut, busy }} accessibilityHint={hint} disabled={shut} onPress={press} style={[styles.submit, short && styles.submitShort, busy && styles.submitBusy]}>
        <PickBox pointerEvents="none" style={[styles.submitFill, styles.plainSubmit, corner != null && { borderRadius: corner }, off && !busy ? styles.submitOff : [styles.plainSubmitOn, toneFill]]} />
        {busy ? (
          <View style={styles.submitRow}>
            <ActivityIndicator size="small" color={tone.ink} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.submitText, styles.plainSubmitText, toneInk]}>{busyLabel ?? label}</Text>
          </View>
        ) : (
          <PickWords maxFontSizeMultiplier={TextScale.CARD} style={[styles.submitText, off ? styles.submitTextOff : [styles.plainSubmitText, toneInk]]}>{disabled && waiting ? waiting : label}</PickWords>
        )}
      </Press>
    );
  }
  return (
    <Press dip reach={false} accessibilityRole="button" accessibilityState={{ disabled: shut, busy }} accessibilityHint={hint} disabled={shut} onPress={press} style={[styles.submit, short && styles.submitShort, busy && styles.submitBusy]}>
      <PickBox pointerEvents="none" style={[styles.submitFill, corner != null && { borderRadius: corner }, off && !busy ? styles.submitOff : styles.submitOn]} />
      {busy ? (
        <View style={styles.submitRow}>
          <ActivityIndicator size="small" color={colors.brandInk} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.submitText}>{busyLabel ?? label}</Text>
        </View>
      ) : (
        <>
          <PickMark fill on={!off}><BrandWash radius={corner ?? buttonShape.radius} curve /></PickMark>
          <PickWords maxFontSizeMultiplier={TextScale.CARD} style={[styles.submitText, off && styles.submitTextOff]}>{disabled && waiting ? waiting : label}</PickWords>
        </>
      )}
    </Press>
  );
}

/** Submit once it went through: the ready look with a tick before its words, a moment before the sheet goes. */
function SubmitDone({ label, radius: corner }: { label: string; /** As the button it stands in for. */ radius?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const pathname = usePathname();
  const plain = noBoxes(42) && !KEEP_SUBMIT.test(pathname);
  const ink = plain ? colors.bg : colors.brandInk;
  return (
    <View accessible accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityLabel={label} accessibilityLiveRegion="polite"
      style={[styles.submit, plain ? [styles.plainSubmit, styles.plainSubmitOn] : styles.submitOn, corner != null && { borderRadius: corner }]}>
      <View style={styles.submitRow}>
        <Ionicons name="checkmark-circle" size={20} color={ink} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.submitText, { color: ink }]}>{label}</Text>
      </View>
    </View>
  );
}

/** A browser evens out its lines, so the small print never ends on one word alone. */
const EVEN_LINES = Platform.OS === 'web' ? ({ textWrap: 'balance' } as unknown as TextStyle) : null;

/** The small print under the button. */
export function Fine({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return <Text style={[styles.fine, EVEN_LINES]}>{children}</Text>;
}

/** The body of a sheet's form: its padding and the rhythm between parts. */
const FORM_GAP = 20;
export const formBody = { padding: spacing.lg, paddingTop: spacing.md, gap: FORM_GAP, paddingBottom: spacing.xxl } as const;

/**
 * A section of a form that comes and goes with another choice (Match adds
 * Result, Fitness adds What kind, Oct 22 sweep): it opens and folds shut with
 * a smooth height change and a fade, so the sections below and Save glide to
 * their new place instead of jumping. It carries the form's gap inside its
 * fold, so while shut it takes no room at all. `render` is only called while
 * open; while folding shut it keeps showing what it last drew.
 */
export function FormFold({ open, render }: { open: boolean; render: () => React.ReactNode }) {
  const last = useRef<React.ReactNode>(null);
  if (open) last.current = render();
  return (
    <View style={{ marginTop: -FORM_GAP }}>
      <Collapse open={open}>
        {last.current ? <View style={{ paddingTop: FORM_GAP }}>{last.current}</View> : null}
      </Collapse>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The × sits by the title's first line, so a title that wraps (a long goal) does not push it down the middle.
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  title: { ...typography.title, fontSize: 24, letterSpacing: -0.5, color: colors.text },
  line: { ...typography.small, color: colors.textMuted },
  lineBrand: { color: colors.brand, ...font('600') },
  close: { ...lift, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  // Quiet labels: the choices under them carry the page, not the headings.
  sectionTitle: { ...typography.smallStrong, color: colors.textMuted },
  sectionHint: { ...typography.small, color: colors.textFaint },
  // Strong: the heading reads first, then the light choices under it.
  sectionStrong: { gap: 10 },
  sectionHeadStrong: { alignItems: 'center' },
  sectionTitleStrong: { ...typography.bodyStrong, color: colors.text },
  sectionHintStrong: { color: colors.textMuted, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chipsFill: { flexWrap: 'nowrap' },
  // The small switch's capsule: white on the soft shadow, like a stepper; only the chosen side is drawn inside it.
  chipsTrack: { ...lift, flexWrap: 'nowrap', gap: 2, padding: 3, borderRadius: trackCorner(3), backgroundColor: colors.surface },
  // The soft pill: white on the page's shadow, with a ring on every pill (clear until chosen) so choosing never shifts the row.
  pill: { ...lift, minHeight: 38, paddingHorizontal: 15, borderRadius: radius.chip, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pillSmall: { minHeight: 30, minWidth: 46, paddingHorizontal: 10, backgroundColor: 'transparent', boxShadow: 'none' },
  pillFill: { flex: 1 },
  pillFilled: { paddingHorizontal: spacing.sm },
  pillOn: { backgroundColor: colors.brandDim, borderColor: colors.brand, boxShadow: 'none' },
  pillText: { ...typography.smallStrong, fontSize: 14, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  pillTextSmall: { fontSize: 13 },
  pillTextOn: { color: colors.text },
  pressed: { opacity: PRESS_DIM },
  // Room above and below a soft strip for the pills' shadow, which a sideways scroller would otherwise clip.
  stripSoft: { paddingVertical: 6 },
  // A soft sideways row hands that room back to the form, so its pills and tiles sit the same distance
  // from their heading, and from the next part, as every other choice on the sheet.
  shadowRoom: { marginVertical: -6 },
  tileRow: { flexDirection: 'row', gap: spacing.sm },
  tile: { minHeight: 64, borderRadius: corner(18), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 1 },
  // A day's tile: 58 wide, a little wider only for a longer word on top ("Yesterday").
  tileFixed: { minWidth: 58, paddingHorizontal: 8 },
  tileFlex: { flex: 1 },
  tileOn: { backgroundColor: colors.text },
  tileTop: { fontSize: 12, ...font('500'), color: colors.textMuted },
  tileMain: { fontSize: 20, ...font('600'), letterSpacing: -0.2, color: colors.text, fontVariant: ['tabular-nums'] },
  tileInk: { color: colors.bg },
  tileSoft: { borderWidth: 1.5, borderColor: 'transparent' },
  // The chosen tile's look, laid over its plain one (PickFill), so it fades in and out as you pick.
  tilePick: { borderRadius: corner(18) },
  tileSoftOn: { top: -1.5, left: -1.5, right: -1.5, bottom: -1.5, borderWidth: 1.5, backgroundColor: colors.brandDim, borderColor: colors.brand },
  tileSoftTopOn: { color: colors.text, ...font('600') },
  fadeRight: { position: 'absolute', right: 0, top: 0, bottom: 0, width: FADE },
  fadeGone: { opacity: 0 },
  // Instagram's shape (Oct 22): a rounded rectangle with Apple's smooth corner; a touch taller than a
  // page's button, as the one thing a sheet or sign-in asks you to tap.
  submit: { minHeight: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center' },
  // Its fill on a layer of its own under the words, so waiting to ready eases over instead of changing in one frame.
  submitFill: { ...StyleSheet.absoluteFill, borderRadius: buttonShape.radius, ...buttonShape.curve },
  submitShort: { minHeight: buttonShape.height },
  plainSubmit: { borderRadius: buttonShape.radius },
  plainSubmitOn: { backgroundColor: colors.text },
  plainSubmitText: { color: colors.bg },
  plainClose: { backgroundColor: 'transparent', boxShadow: 'none', shadowOpacity: 0, elevation: 0 },
  submitOn: { backgroundColor: colors.brand, boxShadow: brandBoxShadow },
  submitOff: { backgroundColor: colors.surfaceAlt },
  submitBusy: { opacity: 0.92 },
  submitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  submitText: { ...typography.bodyStrong, fontSize: buttonShape.label, color: colors.brandInk },
  submitTextOff: { color: colors.textMuted },
  fine: { ...typography.small, color: colors.textFaint, textAlign: 'center', marginTop: -spacing.md },
  tileInCard: { backgroundColor: colors.bg, boxShadow: 'none' },
});
