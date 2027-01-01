import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Platform, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { PickBox, PickWords } from '@/components/PickEase';
import { Press } from '@/components/Press';

/**
 * The pieces of the no-boxes look (features/noBoxes): the website sign-up ask
 * the owner chose (D, "Plain", Nov 28) taken apart so every other spot can be
 * put together from it. Words left-aligned in sentence case, a medium-weight
 * headline, the main action a compact ink button sized to its word (the
 * theme's text colour: near-black on a light court, cream on a dark one), the
 * other choice as words, small corners, no icon tile, no glow, no green slab.
 */

/** A browser evens out a wrapped line, so a sentence never ends on one word alone. */
const EVEN_WEB = Platform.OS === 'web' ? ({ textWrap: 'pretty' } as unknown as TextStyle) : null;
/** A headline's lines evened out as a whole (a browser; an iPhone pushes a lone last word down by itself). */
const BALANCE_WEB = Platform.OS === 'web' ? ({ textWrap: 'balance' } as unknown as TextStyle) : {};
const PRETTY_WEB = Platform.OS === 'web' ? ({ textWrap: 'pretty' } as unknown as TextStyle) : {};

/**
 * Which side a row of answers sits on. In a note on a page (start) the words have no side padding of their own,
 * so a choice that wraps under the button starts on the page's own left edge, as the words above it do.
 */
const ActionsSide = React.createContext<'end' | 'start' | null>(null);

type Tone = 'ink' | 'danger' | 'brand' | 'quiet';

/** The one filled button: ink, sized to its word. `danger` for an answer that deletes or cuts someone off; `brand` is the app's green; `quiet` for one that repeats down a list. */
export function InkButton({ label, icon, onPress, onPressIn, tone = 'ink', small = false, loading = false, disabled = false, accessibilityLabel, style, nativeRef }: {
  label: string;
  /** A small mark before the word. */
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  onPressIn?: () => void;
  tone?: Tone;
  small?: boolean;
  loading?: boolean;
  /** Can't be tapped yet: quiet grey with quiet words, never a faded dark one (as Submit and Button have it). */
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  nativeRef?: React.Ref<View>;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const off = disabled || loading;
  const light = disabled && !loading;
  const own = StyleSheet.flatten(style);
  // Words on a red button are read from the colours when drawing (theme's onDanger note: white is also a page colour).
  const labelColor = tone === 'danger' ? { color: colors.onDanger } : tone === 'brand' ? { color: colors.brandInk } : tone === 'quiet' ? { color: colors.text } : null;
  return (
    <Press
      dip
      reach={false}
      ref={nativeRef}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      onPressIn={onPressIn}
      hitSlop={small ? buttonShape.smallSlop : 0}
      style={[styles.ink, small ? styles.inkSmall : styles.inkFull, off && !light && styles.off, style, own?.backgroundColor ? styles.clear : null]}
    >
      {/* Its fill, on a layer of its own under the word, so waiting to ready eases over instead of changing in one frame. */}
      <PickBox pointerEvents="none" style={[styles.inkFill, { borderRadius: own?.borderRadius ?? (small ? buttonShape.smallRadius : buttonShape.radius) }, tone === 'danger' && styles.danger, tone === 'brand' && styles.green, tone === 'quiet' && styles.quiet, own?.backgroundColor ? { backgroundColor: own.backgroundColor } : null, light && styles.lightOff]} />
      {loading ? <ActivityIndicator size="small" color={tone === 'danger' ? colors.onDanger : tone === 'brand' ? colors.brandInk : tone === 'quiet' ? colors.text : colors.bg} /> : (
        // Two lines before it ever cuts a word off (a long label, a small phone, large text).
        icon ? <View style={styles.inkWithIcon}><Ionicons name={icon} size={16} color={labelColor?.color ?? colors.bg} /><PickWords maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={[styles.inkText, small && styles.inkTextSmall, labelColor, light && styles.lightOffText]}>{label}</PickWords></View> : <PickWords maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={[styles.inkText, small && styles.inkTextSmall, labelColor, light && styles.lightOffText]}>{label}</PickWords>
      )}
    </Press>
  );
}

/** A choice as words: no box, no fill. `muted` for the quiet one ("Not now"), `brand` for a small green accent. */
export function TextAction({ label, onPress, onPressIn, tone = 'ink', small = false, accessibilityLabel, style, nativeRef, disabled = false, loading = false, hitSlop = 8 }: {
  label: string;
  onPress: () => void;
  onPressIn?: () => void;
  tone?: 'ink' | 'muted' | 'brand' | 'danger';
  small?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  nativeRef?: React.Ref<View>;
  disabled?: boolean;
  /** While it works: a small wheel before the same words (as today's button keeps its label and turns a wheel). */
  loading?: boolean;
  /** The finger's extra reach past its edges. 0 where answers are stacked edge to edge (each would reach into the next). */
  hitSlop?: number;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const side = React.useContext(ActionsSide);
  const words = <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={[styles.linkText, small && styles.linkTextSmall, tone === 'muted' && styles.muted, tone === 'brand' && styles.brand, tone === 'danger' && styles.dangerText]}>{label}</Text>;
  return (
    <Press
      ref={nativeRef}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={onPressIn}
      hitSlop={hitSlop}
      style={[styles.link, small ? styles.linkSmall : styles.linkFull, side === 'start' && styles.linkFlush, disabled && styles.off, style]}
    >
      {loading ? (
        <View style={styles.linkBusy}>
          <ActivityIndicator size="small" color={tone === 'danger' ? colors.danger : tone === 'muted' ? colors.textMuted : tone === 'brand' ? colors.brand : colors.text} />
          {words}
        </View>
      ) : words}
    </Press>
  );
}

/**
 * The answers. A sheet, a bar or a footer (end): at the right, the words first and the one filled button last.
 * When they do not fit on one line (a small phone, large text) they wrap in reading order, every line at the
 * right: the words on the upper line, the button under them, so what a screen reader reads first is drawn
 * first. A note on a page (start): at the page's left edge, the filled button first and the words after it,
 * or under it. A statement in the middle of a page (center): the same, centred under the words.
 */
export function PlainActions({ children, align = 'end', style }: { children: React.ReactNode; align?: 'end' | 'start' | 'center'; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <ActionsSide.Provider value={align === 'center' ? 'start' : align}>
      <View style={[styles.actions, align === 'start' ? styles.actionsStart : align === 'center' ? styles.actionsCenter : styles.actionsEnd, style]}>{children}</View>
    </ActionsSide.Provider>
  );
}

/**
 * The words: a regular-weight headline and one plain line under it, left-aligned (or centred, for a single
 * statement in the middle of a page). The headline's size follows the surface it sits on: `xl` a whole page,
 * `lg` a sheet or pop-up, `md` a note in a list, `sm` a note under a section heading of its own (the heading
 * leads; the note's first line reads as words, not as a second heading).
 */
export function PlainWords({ title, body, size = 'md', center = false, titleId, bodyId, titleRef, children, style }: {
  title: string;
  body?: string | null;
  size?: PlainSize;
  center?: boolean;
  titleId?: string;
  bodyId?: string;
  titleRef?: React.Ref<Text>;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const titleStyle = size === 'xl' ? styles.titleXl : size === 'lg' ? styles.titleLg : size === 'sm' ? styles.titleSm : styles.titleMd;
  const bodyStyle = size === 'xl' || size === 'lg' ? styles.bodyLg : styles.bodyMd;
  return (
    <View style={style}>
      <Text ref={titleRef} nativeID={titleId} accessibilityRole="header" maxFontSizeMultiplier={size === 'xl' ? TextScale.TITLE : TextScale.CARD} style={[titleStyle, center && styles.center, EVEN_WEB]}>{title}</Text>
      {body ? <Text nativeID={bodyId} maxFontSizeMultiplier={TextScale.CARD} style={[bodyStyle, center && styles.center, EVEN_WEB]}>{body}</Text> : null}
      {children}
    </View>
  );
}

type PlainSize = 'sm' | 'md' | 'lg' | 'xl';

/**
 * A note in place of a list or a page (nothing here yet, a failed load, a locked page): the words at the
 * left of the page's own margin, the way out as a button or words under them. No mark on top.
 *
 * `size` follows the surface (PlainWords): `xl` when the note is the whole page (put it in a PlainPage), with
 * a full-size button; `md` in a list, with a compact one; `sm` under a section heading, with no air of its own
 * (the section owns it). `center` for a single statement centred on its page or in its frame.
 */
export function PlainNote({ title, body, action, secondary, style, size = 'md', center = false, children }: {
  title: string;
  body?: string | null;
  action?: { label: string; onPress: () => void; loading?: boolean; accessibilityLabel?: string } | null;
  secondary?: { label: string; onPress: () => void; accessibilityLabel?: string } | null;
  style?: StyleProp<ViewStyle>;
  size?: PlainSize;
  center?: boolean;
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const page = size === 'xl';
  return (
    <View style={[styles.note, page && styles.notePage, size === 'sm' && styles.noteUnder, center && styles.noteCenter, style]}>
      <PlainWords title={title} body={body} size={size} center={center} />
      {children}
      {action || secondary ? (
        <PlainActions align={center ? 'center' : 'start'} style={page ? styles.pageActions : size === 'sm' ? styles.underActions : styles.noteActions}>
          {action ? <InkButton small={!page} label={action.label} onPress={action.onPress} loading={action.loading} accessibilityLabel={action.accessibilityLabel} /> : null}
          {secondary ? <TextAction small={!page} label={secondary.label} onPress={secondary.onPress} accessibilityLabel={secondary.accessibilityLabel} /> : null}
        </PlainActions>
      ) : null}
    </View>
  );
}

/**
 * A page that states one thing (a locked page, an error, a done page, an empty page of its own): the group
 * sits in the upper middle, its top a third of the way down the free height (PLAIN_ABOVE / PLAIN_BELOW, 1:2), so
 * it is never glued under the header with a void below and never floating at the dead centre. The free height is whatever the screen
 * leaves (header, tab bar, a foot bar, safe areas), so it holds on a small phone and a tall one; on a small
 * phone or at large text both spaces fall to their floor and the page scrolls. Put it where it can fill the
 * height: a Screen with `fill`, or a ScrollView whose content container has `flexGrow: 1`.
 *
 * `foot` pins a bar to the bottom (a flow step's way on). `center` centres the group's words.
 */
export function PlainPage({ children, foot, center = false, style, groupStyle }: {
  children: React.ReactNode;
  foot?: React.ReactNode;
  center?: boolean;
  style?: StyleProp<ViewStyle>;
  groupStyle?: StyleProp<ViewStyle>;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.page, style]}>
      <View style={styles.pageAbove} />
      <View style={[styles.pageGroup, center && styles.pageGroupCenter, groupStyle]}>{children}</View>
      <View style={styles.pageBelow} />
      {foot}
    </View>
  );
}

/**
 * PlainPage's two spaces, for a page that places its group itself (a scroller of its own, a page outside the
 * theme): the free height split 1:2 above and below the group, neither under 32.
 */
export const PLAIN_ABOVE = { flexGrow: 1, flexBasis: 0, minHeight: spacing.xxl } as const;
export const PLAIN_BELOW = { flexGrow: 2, flexBasis: 0, minHeight: spacing.xxl } as const;

/** The widest a column of words gets: about 65 characters of 15pt body. Past it the column stays put. */
export const PLAIN_MEASURE = 480;

/**
 * The widest a centred statement's lines get (an empty page, a done page, a gate): about 45 characters of 15pt
 * body. Centred lines are read from a moving left edge, so they stay shorter than a left-aligned column's.
 */
export const PLAIN_CENTER_MEASURE = 340;

/**
 * The space under a sheet's or a bar's answers: the home bar's own inset on a Face ID phone, never less than
 * the side gutter elsewhere (a browser, a phone with a home button), and a step of air above either.
 */
export function plainFoot(insetBottom: number): number {
  return Math.max(insetBottom, spacing.lg) + spacing.sm;
}

/** The plain look's spacing roles, on the app's scale (theme spacing). */
export const plainSpace = {
  /** Inside a group: a headline to its line. */
  tight: spacing.sm,
  /** Between the groups of a page or a sheet (the words, the proof, the answers). */
  group: spacing.xl,
  /** Between sections of a page. */
  section: spacing.xxl,
} as const;

/** The sheet's box: the screen's width on a phone; on an iPad or a phone on its side no wider than the pull-up sheets (DragSheet.web's 640), in the middle. */
export const plainSheetBox = { maxWidth: 640, alignSelf: 'center' } as const;

/** The sheet a pop-up becomes on a phone: the surface from the foot, small top corners, a hairline edge. */
export const plainSheet = {
  backgroundColor: colors.surface,
  borderTopLeftRadius: radius.lg,
  borderTopRightRadius: radius.lg,
  borderWidth: StyleSheet.hairlineWidth,
  borderBottomWidth: 0,
  borderColor: colors.border,
  // The same 24 on top and at the sides; the foot is plainFoot(insets.bottom), which the sheet sets itself.
  paddingTop: spacing.xl,
  paddingHorizontal: spacing.xl,
  boxShadow: '0px -4px 16px rgba(0, 0, 0, 0.10)',
  ...buttonShape.curve,
} as const;

/** The same words as a card in the middle of a computer's window: small corners, the theme's overlay shadow. */
export const plainDialog = {
  backgroundColor: colors.surface,
  borderRadius: radius.md,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.border,
  padding: spacing.xl,
  boxShadow: '0px 6px 16px rgba(0, 0, 0, 0.14)',
  ...buttonShape.curve,
} as const;

/** Plain-look text styles for spots that keep their own layout. */
export const plainText = {
  /** A whole page's headline (a locked page, an error, a done page). Medium, not regular (Nov 29, owner on "Log out?": "a tiny hair too thin"). */
  titleXl: { ...font('500'), fontSize: 28, lineHeight: 34, letterSpacing: -0.5, color: colors.text, ...BALANCE_WEB },
  titleLg: { ...font('500'), fontSize: 22, lineHeight: 29, letterSpacing: -0.3, color: colors.text, ...BALANCE_WEB },
  titleMd: { ...font('500'), fontSize: 17, lineHeight: 23, letterSpacing: -0.2, color: colors.text, ...BALANCE_WEB },
  bodyLg: { ...typography.body, lineHeight: 22, color: colors.textMuted, marginTop: spacing.sm, ...PRETTY_WEB },
  bodyMd: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: spacing.xs, ...PRETTY_WEB },
  /** A note's first line under a section heading of its own: words at body size, not a second heading. */
  titleSm: { ...font('500'), fontSize: 15, lineHeight: 21, color: colors.text, ...PRETTY_WEB },
  /** Lines evened out (a browser): never one word alone on the last line. */
  even: { ...PRETTY_WEB },
  /** A line of facts under a name (how many members, open or ask): small, muted, no air of its own. */
  meta: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  /** Small print under a note's words: the same width as them, regular, muted. */
  fine: { ...typography.small, lineHeight: 18, color: colors.textMuted, marginTop: spacing.sm, ...PRETTY_WEB },
} as const;

const styleDefinitions = StyleSheet.create({
  off: { opacity: 0.45 },
  lightOff: { backgroundColor: colors.surfaceAlt },
  lightOffText: { color: colors.textMuted },
  ink: { flexShrink: 1, alignItems: 'center', justifyContent: 'center', ...buttonShape.curve },
  inkFill: { ...StyleSheet.absoluteFill, backgroundColor: colors.text, ...buttonShape.curve },
  clear: { backgroundColor: 'transparent' },
  inkFull: { minHeight: buttonShape.height, paddingHorizontal: spacing.xl, borderRadius: buttonShape.radius },
  inkSmall: { minHeight: buttonShape.smallHeight, paddingHorizontal: spacing.lg, borderRadius: buttonShape.smallRadius },
  danger: { backgroundColor: colors.danger },
  green: { backgroundColor: colors.brand },
  quiet: { backgroundColor: colors.surfaceAlt },
  inkText: { ...font('600'), fontSize: buttonShape.label, color: colors.bg, textAlign: 'center' },
  inkWithIcon: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inkTextSmall: { fontSize: buttonShape.smallLabel },
  link: { flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
  linkFull: { minHeight: buttonShape.height, paddingHorizontal: spacing.md },
  linkSmall: { minHeight: buttonShape.smallHeight, paddingHorizontal: spacing.sm },
  linkFlush: { paddingHorizontal: 0, alignItems: 'flex-start' },
  linkText: { ...font('600'), fontSize: buttonShape.label, color: colors.text },
  linkTextSmall: { fontSize: buttonShape.smallLabel },
  linkBusy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  muted: { ...font('500'), color: colors.textMuted },
  brand: { color: colors.brand },
  dangerText: { color: colors.danger },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xl },
  // When they wrap, they wrap in reading order: the words on the upper line, the button under them, all at the right.
  actionsEnd: { flexWrap: 'wrap', justifyContent: 'flex-end', columnGap: spacing.sm, rowGap: spacing.xs },
  actionsStart: { flexWrap: 'wrap', justifyContent: 'flex-start', columnGap: spacing.xl, rowGap: spacing.sm },
  actionsCenter: { flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.xl, rowGap: spacing.sm },
  titleXl: plainText.titleXl,
  titleLg: plainText.titleLg,
  titleMd: plainText.titleMd,
  titleSm: plainText.titleSm,
  bodyLg: plainText.bodyLg,
  bodyMd: plainText.bodyMd,
  center: { textAlign: 'center' },
  // No side padding of its own: the page it sits on owns the margin, so the note starts on the page's left edge.
  note: { alignSelf: 'stretch', paddingVertical: spacing.xxl },
  // A whole page: the PlainPage around it places it, so it brings no air of its own.
  notePage: { paddingVertical: 0, maxWidth: PLAIN_MEASURE },
  // Under a section heading: the section owns the air above and below.
  noteUnder: { paddingTop: spacing.sm, paddingBottom: 0 },
  noteCenter: { alignItems: 'center', alignSelf: 'center' },
  noteActions: { marginTop: spacing.lg },
  underActions: { marginTop: spacing.md },
  pageActions: { marginTop: spacing.xl },
  page: { flexGrow: 1, alignSelf: 'stretch' },
  pageAbove: PLAIN_ABOVE,
  pageBelow: PLAIN_BELOW,
  pageGroup: { alignSelf: 'stretch' },
  pageGroupCenter: { alignItems: 'center' },
});
