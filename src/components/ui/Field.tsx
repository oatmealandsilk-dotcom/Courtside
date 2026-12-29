import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, useWindowDimensions, type KeyboardTypeOptions } from 'react-native';

import { colors, font, radius, spacing, typography } from '@/theme';
import { MentionSuggestions } from '@/components/MentionSuggestions';
import { useMentionCandidates } from '@/features/mentions/useMentionCandidates';
import { activeMention, applyMention } from '@/lib/mentions';
import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { TextScale } from '@/theme/textScale';
import { TextBox } from '@/components/ui/TextBox';
import { inputCorner } from '@/theme/look';

interface Props {
  inputRef?: React.Ref<TextInput>;
  label?: string;
  /**
   * What a screen reader calls the box when it has no label of its own (one
   * sitting under a section title, say). Falls back to the label, then to the
   * placeholder, so a box with neither still gets a name.
   */
  accessibilityLabel?: string;
  /** Something small on the label's line, at the right: a link, a count. */
  labelRight?: React.ReactNode;
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  multiline?: boolean;
  minHeight?: number;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  hint?: string;
  /**
   * Called when Enter is pressed on a computer (Shift+Enter still adds a
   * line). Phones keep Enter as a new line in multiline boxes, since the
   * send button is right there.
   */
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  /** Tapping in selects what is there, so typing replaces it (a prefilled number, say). */
  selectTextOnFocus?: boolean;
  onBlur?: () => void;
  /** Where the caret (or the selection) is, each time it moves: a page that inserts something at the caret (the comments' emoji row). */
  onSelectionChange?: (selection: { start: number; end: number }) => void;
  autoCorrect?: boolean;
  /** Square off the bottom corners so a list can hang straight off the box. */
  flush?: boolean;
  /** Typing "@" offers people to mention, following first. */
  mentions?: boolean;
  /** The soft look of the app's own ask boxes: rounder, on a hairline like every other box. Used in sheets. */
  soft?: boolean;
  /** With `soft`: a thin outline in the theme's border colour as well (Ask the room on Clean, Nov 3, owner: "almost invisible"). */
  edged?: boolean;
  /** A slim one-line pill that grows as you type (a comment box, a message box). */
  compact?: boolean;
  /**
   * With `soft`: one line of words in a box that grows with them up to this many lines, then scrolls (Ask the room's
   * question, Dec 15, fix 10). Still one line of words: return never adds a line, and pasted line breaks become spaces.
   */
  growTo?: number;
  /** No box at all: the words on the page, beside an avatar (a session's caption). */
  bare?: boolean;
  /** With `bare`: the words a little larger and semibold (a session post's title). */
  strong?: boolean;
  /** A quiet filled box with no outline, for a field sitting inside a card's grouped list (a settings page). */
  well?: boolean;
  /** One row of an inset list, its label drawn beside it by the caller (sign-up's Name and Town): no box, 48pt, 15/500. */
  row?: boolean;
  /**
   * What the box holds, for the phone's password manager and autofill
   * ('email', 'password', 'new-password', 'name', 'username-new'). Passed on
   * Android only by its callers: on an iPhone React Native turns it into
   * iOS's own content type, which would change its autofill and strong
   * password suggestions.
   */
  autoComplete?: React.ComponentProps<typeof TextInput>['autoComplete'];
  /** The most characters the box takes (what the database keeps, so nothing longer looks saved and is lost). */
  maxLength?: number;
  /**
   * A button drawn inside the box at its right end, on its last line as it grows (the comments box's photo
   * button and send, features/inspo/comments). The words keep clear of it by `insideRightWidth` points.
   */
  insideRight?: React.ReactNode;
  insideRightWidth?: number;
}

/**
 * The web toolkit only fires onSubmitEditing for a multiline box when it is
 * told to blur on submit, so that is what "Enter sends" means on the web.
 */
const submitOnEnter = Platform.OS === 'web';

/** The soft one-line box's height and, in a growing one (growTo), each line's. */
const SOFT_HEIGHT = 52;
const SOFT_LINE = 22;
/** Return in a growing one-line box: nothing to send, only no new line (and the keyboard goes, as a one-line box's does). */
const keepOneLine = () => undefined;

export function Field({
  inputRef,
  label,
  accessibilityLabel,
  labelRight,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  minHeight,
  autoCapitalize = 'sentences',
  keyboardType,
  secureTextEntry = false,
  hint,
  onSubmitEditing,
  onFocus,
  selectTextOnFocus,
  onBlur,
  onSelectionChange,
  autoCorrect,
  flush = false,
  mentions = false,
  soft = false,
  edged = false,
  compact = false,
  growTo,
  bare = false,
  strong = false,
  well = false,
  row = false,
  autoComplete,
  maxLength,
  insideRight,
  insideRightWidth = 44,
}: Props) {
  const styles = useThemedStyles(styleDefinitions);
  const submits = Boolean(onSubmitEditing) && (submitOnEnter || !multiline);
  // A one-line box that grows (growTo): a many-line box underneath, kept to one line of words. A phone's box grows
  // by itself up to its maxHeight; a browser's is measured as the words change (and as its width does).
  const grows = !!growTo && soft && !multiline;
  const { fontScale } = useWindowDimensions();
  const growLine = SOFT_LINE * (Platform.OS === 'web' ? 1 : Math.min(Math.max(fontScale, 1), TextScale.TITLE));
  const growBorder = edged ? 1 : 0;
  const growMax = SOFT_HEIGHT - SOFT_LINE + growLine * (growTo ?? 1);
  const [growWidth, setGrowWidth] = useState(0);
  const [growWeb, setGrowWeb] = useState(SOFT_HEIGHT);
  // Where the caret is, so the @ being typed is the one at the caret rather
  // than any @ in the text. Read from the box's own selection events.
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const candidatesFor = useMentionCandidates();
  const own = useRef<TextInput>(null);
  const wrap = useRef<View>(null);
  const reveal = useRevealOnFocus();
  const box = () => ((inputRef && typeof inputRef === 'object' && inputRef.current) || own.current) as unknown as Parameters<typeof reveal>[0];
  // A compact box of several lines (the comment box) in a browser: its textarea keeps the one row it opens with, so it is
  // sized to what is typed, between its 44 and 120 (past that it scrolls inside), as an iPhone's grows by itself. A bare
  // one (your bio, a caption) the same, from its own least height: a longer bio was cut under the last line it had room for.
  useEffect(() => {
    if (Platform.OS !== 'web' || !(compact || bare) || !multiline) return;
    const node = box() as unknown as HTMLTextAreaElement | null;
    if (!node?.style) return;
    // Its place holds its size while the box is measured, so a page scrolled to its foot is not pulled up as you type.
    const place = wrap.current as unknown as HTMLElement | null;
    if (place?.style) place.style.minHeight = `${place.offsetHeight}px`;
    node.style.height = 'auto';
    // Its border too: the height is measured border to border, the words' height without it.
    node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`;
    if (place?.style) place.style.minHeight = '';
  }, [value, compact, bare, multiline]); // eslint-disable-line react-hooks/exhaustive-deps
  const mention = mentions ? activeMention(value, caret) : null;
  const candidates = mention ? candidatesFor(mention.query) : [];
  // When the @ list opens under the box, the box and the list together are
  // lifted above the keyboard: lifting only the box left the names behind the keys.
  const listing = focused && !!mention && candidates.length > 0;
  // On a short phone (an iPhone SE) the box and a full list do not fit
  // between the top of the screen and the keyboard: the list shows about
  // three names and scrolls for the rest.
  const { height: windowHeight } = useWindowDimensions();
  const listHeight = windowHeight < 700 ? 150 : undefined;
  useEffect(() => {
    if (!listing) return undefined;
    if (Platform.OS !== 'web') { reveal(wrap.current); return undefined; }
    // A browser only moves the page if the list is not already in view.
    const node = wrap.current as unknown as { scrollIntoView?: (options: object) => void } | null;
    const t = setTimeout(() => node?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 30);
    return () => clearTimeout(t);
  }, [listing]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!grows || Platform.OS !== 'web') return;
    const el = ((inputRef && typeof inputRef === 'object' && inputRef.current) || own.current) as unknown as HTMLTextAreaElement | null;
    if (!el || typeof el.scrollHeight !== 'number' || !el.style) return;
    // Its words' own height: the box shrunk to nothing for a moment, so a shorter question makes it shorter again.
    const was = el.style.height;
    el.style.height = '0px';
    const words = el.scrollHeight;
    el.style.height = was;
    const next = Math.min(growMax, Math.max(SOFT_HEIGHT, words + 2 * growBorder));
    setGrowWeb((h) => (h === next ? h : next));
  }, [grows, value, growWidth, growMax, growBorder]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (handle: string) => {
    if (!mention) return;
    const next = applyMention(value, mention.start, caret, handle);
    onChangeText(next.text);
    setCaret(next.caret);
    const box = (inputRef && typeof inputRef === 'object' && inputRef.current) || own.current;
    // Put the caret after the inserted handle, once the new text has landed.
    setTimeout(() => box?.setNativeProps?.({ selection: { start: next.caret, end: next.caret } }), 0);
    // A browser ignores that: the text lands with the caret at the start. Place it on the box itself, after the render.
    if (Platform.OS === 'web') {
      const el = box as unknown as { focus?: () => void; setSelectionRange?: (a: number, b: number) => void } | null;
      setTimeout(() => { el?.focus?.(); el?.setSelectionRange?.(next.caret, next.caret); }, 16);
    }
  };
  return (
    <View ref={wrap} style={styles.wrap}>
      {label || labelRight ? (
        <View style={styles.labelRow}>
          {label ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{label}</Text> : <View />}
          {labelRight}
        </View>
      ) : null}
      <View>
      <TextBox
        maxFontSizeMultiplier={multiline ? TextScale.BODY : TextScale.TITLE}
        ref={inputRef ?? own}
        accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
        value={value}
        onChangeText={(typed) => {
          // A growing one-line box (growTo) keeps to one line of words: a line break pasted in becomes a space.
          const text = grows ? typed.replace(/\r?\n/g, ' ') : typed;
          onChangeText(text);
          // Typing moves the caret; the selection event that follows corrects it, but
          // this keeps the picker tracking on the same keystroke.
          if (mentions) setCaret((c) => c + (text.length - value.length));
        }}
        onSelectionChange={mentions || onSelectionChange ? (e) => {
          if (mentions) setCaret(e.nativeEvent.selection.end);
          onSelectionChange?.(e.nativeEvent.selection);
        } : undefined}
        // On a one-line box on an iPhone, TextBox draws the grey example centred: the phone's own
        // sat low (Oct 7, owner: "it's still not centered"; Oct 23, the Messages search).
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        multiline={multiline || grows}
        autoCapitalize={autoCapitalize}
        // Where @mentions work, iPhone's keyboard with @ and # beside the space bar, as Instagram's comment box has.
        keyboardType={keyboardType ?? (mentions && Platform.OS === 'ios' ? 'twitter' : undefined)}
        secureTextEntry={secureTextEntry}
        autoComplete={autoComplete}
        maxLength={maxLength}
        selectTextOnFocus={selectTextOnFocus}
        onFocus={() => { setFocused(true); reveal(box()); onFocus?.(); }}
        onBlur={() => { setFocused(false); onBlur?.(); }}
        autoCorrect={autoCorrect}
        // A growing one-line box: return closes the keyboard as a one-line box's does (and Enter on a computer adds no line).
        onSubmitEditing={submits ? onSubmitEditing : grows ? keepOneLine : undefined}
        blurOnSubmit={(submits && multiline) || grows ? true : undefined}
        returnKeyType={submits ? 'send' : undefined}
        // One row to start with on the web, where a box would otherwise open two lines tall. (Never on a growing box
        // on a phone: there a line count is the most it shows, so it would never grow.)
        numberOfLines={compact || (grows && Platform.OS === 'web') ? 1 : undefined}
        onLayout={grows && Platform.OS === 'web' ? (e) => { const w = Math.round(e.nativeEvent.layout.width); if (w !== growWidth) setGrowWidth(w); } : undefined}
        style={[
          styles.input,
          focused && styles.inputFocused,
          !multiline && !soft && !compact && !bare && !row && !well && styles.oneLine,
          soft && (multiline ? styles.softArea : grows ? styles.softGrow : styles.softLine),
          edged && styles.edged,
          grows && { paddingVertical: (SOFT_HEIGHT - SOFT_LINE) / 2 - growBorder, maxHeight: growMax, ...(Platform.OS === 'web' ? { height: growWeb } : null) },
          well && styles.well,
          well && focused && styles.inputFocused,
          multiline && { minHeight: minHeight ?? 110, textAlignVertical: 'top' },
          compact && styles.compact,
          flush && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
          bare && styles.bare,
          bare && strong && styles.strong,
          row && styles.row,
          insideRight ? { paddingRight: insideRightWidth } : null,
        ]}
      />
      {insideRight ? <View style={styles.insideRight} pointerEvents="box-none">{insideRight}</View> : null}
      </View>
      {mention && candidates.length ? <MentionSuggestions candidates={candidates} onPick={pick} maxHeight={listHeight} /> : null}
      {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  label: { ...typography.smallStrong, color: colors.textMuted },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: 15,
    // The browser's own blue ring; the border darkening is the focus mark instead.
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  // As tall as the choices often standing beside it (SegmentedControl), and an easy thing to tap.
  oneLine: { minHeight: 48 },
  inputFocused: { borderColor: colors.borderStrong },
  bare: { backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 0, paddingVertical: 6, fontSize: 16, lineHeight: 22 },
  strong: { ...font('600'), fontSize: 17, lineHeight: 23 },
  hint: { ...typography.small, color: colors.textFaint },
  row: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 0, height: 48, fontSize: 15, ...font('500') },
  // A fixed height and no top/bottom padding: iPhone then centres the words and the grey example
  // text itself. With padding, the example sat a line low, half under the box (Oct 6, owner).
  softLine: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, borderRadius: inputCorner(radius.pill), height: 52, paddingVertical: 0, fontSize: 16 },
  softArea: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, borderRadius: inputCorner(20), paddingVertical: 14, fontSize: 16, lineHeight: 22 },
  // The one-line box that grows (growTo): one line as tall as softLine, its corner never rounder than half of that.
  softGrow: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, borderRadius: Math.min(inputCorner(radius.pill), SOFT_HEIGHT / 2), minHeight: SOFT_HEIGHT, fontSize: 16, lineHeight: SOFT_LINE, textAlignVertical: 'top' },
  edged: { borderWidth: 1, borderColor: colors.border },
  well: { backgroundColor: colors.surfaceAlt, borderColor: 'transparent', borderRadius: inputCorner(14) },
  insideRight: { position: 'absolute', right: 0, bottom: 0 },
  compact: { minHeight: 44, maxHeight: 120, borderRadius: inputCorner(22), paddingTop: 11, paddingBottom: 11, paddingHorizontal: 16, fontSize: 16, lineHeight: 22 },
});
