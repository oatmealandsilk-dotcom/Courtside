import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { MentionDrop } from '@/components/session/MentionDrop';
import { TextBox } from '@/components/ui/TextBox';
import { useMentionCandidates } from '@/features/mentions/useMentionCandidates';
import { useRevealOnFocus, type Measurable } from '@/lib/keyboardScroll';
import { activeMention, applyMention } from '@/lib/mentions';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, spacing, typography } from '@/theme';

/**
 * Writing a post's title and description on the improved New post page (features/compose/newPostPage; owner, Dec 14:
 * "on Instagram like typing your caption is like feels pretty good and Strava is pretty good too"). The words are
 * written where they will show, in the post's preview: no boxes, borders or labels around them (what made the old
 * page "feel too much like a google doc"), big comfortable type, the caret in the brand's green. A tap on the title or
 * on "How did it go?" puts you straight into writing; Return on the title goes on to the description. The page shows
 * Done in its top corner while you write (`onWriting`), and the names for an @ drop down right under the words
 * (MentionDrop; owner, Dec 26: "@ here should drop down not go over").
 */
export const DESCRIPTION_HINT = 'How did it go? Use @ to tag someone.';

export interface PostWritingHandle {
  /** Done: puts the keyboard away. */
  done: () => void;
}

const WEB = Platform.OS === 'web';
const BODY_LINE = 24;
/** The feed card's caption line (ActivitiesList's captionText). */
const CARD_LINE = 20;
/** "Score before the photo"'s caption line (ActivitiesList's captionTextScore). */
const SCORE_LINE = 21;

export const PostWriting = forwardRef<PostWritingHandle, {
  title: string;
  onTitle: (next: string) => void;
  titleHint: string;
  titleMax: number;
  body: string;
  onBody: (next: string) => void;
  bodyMax: number;
  onWriting: (writing: boolean) => void;
  /**
   * Posting as steps, step 2 (features/compose/postFlow; owner, Dec 14 round 2: "make the post so that it looks like the
   * real post how it would"): the words in the feed card's own type, at its own sizes and gaps, so the post typed into is
   * the post the feed shows. At rest, the description shows as the card shows it: on one run of lines, cut at the card's
   * `bodyLines` with its "…"; a tap anywhere on it writes in the whole of it again.
   */
  look?: 'card';
  /** No title: a plain post's caption alone (with `look`). */
  noTitle?: boolean;
  /** Between the title and the description: a session's numbers, where the card has them. */
  between?: React.ReactNode;
  /**
   * With `look`, a session's card drawn as "Score before the photo" (features/inspo/score; GalleryStepPreview): its
   * picture and buttons, after the numbers and before the description, where that card has them. The words then take
   * that card's places and sizes: the title a step lower under who posts it, the description right under the buttons in
   * the card's larger caption type.
   */
  middle?: React.ReactNode;
  /** The description's grey example, in place of "How did it go?". */
  bodyHint?: string;
  /** What the description is called aloud ("Caption" for a plain post). */
  bodyLabel?: string;
  /** With `look`: the most lines the card shows of the description. */
  bodyLines?: number;
}>(function PostWriting({ title, onTitle, titleHint, titleMax, body, onBody, bodyMax, onWriting, look, noTitle = false, between, middle, bodyHint, bodyLabel = 'Description', bodyLines }, ref) {
  const styles = useThemedStyles(styleDefinitions);
  const titleBox = useRef<TextInput>(null);
  const bodyBox = useRef<TextInput>(null);
  const [focus, setFocus] = useState<null | 'title' | 'body'>(null);
  const [caret, setCaret] = useState(body.length);
  // A browser's text area does not grow by itself: it is given the height of what is in it.
  const card = look === 'card';
  // "Score before the photo": the picture and its buttons between the numbers and the description (`middle`).
  const score = card && middle != null;
  const line = score ? SCORE_LINE : card ? CARD_LINE : BODY_LINE;
  const [webHeight, setWebHeight] = useState(line);
  const reveal = useRevealOnFocus();
  const candidatesFor = useMentionCandidates();

  useImperativeHandle(ref, () => ({ done: () => { titleBox.current?.blur(); bodyBox.current?.blur(); Keyboard.dismiss(); } }), []);
  useEffect(() => { onWriting(focus !== null); }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const mention = focus === 'body' ? activeMention(body, caret) : null;
  const candidates = mention ? candidatesFor(mention.query) : [];
  const pick = (handle: string) => {
    if (!mention) return;
    const next = applyMention(body, mention.start, caret, handle);
    onBody(next.text);
    setCaret(next.caret);
    // The caret after the name, once the new words have landed. (A browser takes it on the box itself.)
    setTimeout(() => {
      if (WEB) (bodyBox.current as unknown as HTMLTextAreaElement | null)?.setSelectionRange?.(next.caret, next.caret);
      else bodyBox.current?.setNativeProps?.({ selection: { start: next.caret, end: next.caret } });
    }, WEB ? 16 : 0);
  };
  // What stays in sight over the names: from about the line the @ is on to the end of the description, so a long one
  // still leaves the list room.
  const spot = useRef(0);
  spot.current = mention && body.length ? mention.start / body.length : 0;
  const typingLine = useRef<Measurable>({
    measureInWindow: (cb) => bodyBox.current?.measureInWindow((x, y, w, h) => {
      const keep = Math.min(h, h * (1 - spot.current) + BODY_LINE);
      cb(x, y + h - keep, w, keep);
    }),
  }).current;

  // On an iPhone or Android, the box is kept clear of the keyboard if the keys would cover it (it sits high on the
  // page, so they seldom do). A browser does that itself: asked to as well, it moved the page.
  const shown = (box: TextInput | null) => { if (!WEB) reveal(box as unknown as Parameters<typeof reveal>[0]); };

  // At rest, the description as the card shows it (its line breaks as spaces, cut with "…"), over the box, which keeps
  // only that many lines; it lets a tap through to the box, which then shows all of it to write in.
  const atRest = card && !!bodyLines && focus !== 'body' && !!body.trim();
  const restWords = atRest ? body.replace(/\s+/g, ' ').trim() : '';
  // The box at rest is exactly as tall as the words drawn over it: one line for a one-line caption (no empty lines
  // under it), up to the card's `bodyLines`, and taller with the iPhone's larger Text Size as the words are. Until
  // those words have been measured, it is capped at the card's lines at the current text size.
  const { fontScale } = useWindowDimensions();
  const [restSize, setRestSize] = useState<{ words: string; height: number } | null>(null);
  const restHeight = atRest && restSize?.words === restWords ? restSize.height : 0;
  const restBox = atRest && bodyLines
    ? restHeight ? { height: restHeight, overflow: 'hidden' as const } : { maxHeight: bodyLines * line * Math.min(Math.max(fontScale, 1), TextScale.BODY), overflow: 'hidden' as const }
    : null;
  return (
    <View style={[styles.wrap, card && (noTitle ? styles.cardCaptionWrap : score ? styles.scoreWrap : styles.cardWrap)]}>
      {noTitle ? null : <View style={styles.titleRow}>
        <TextBox
          ref={titleBox}
          accessibilityLabel="Title"
          value={title}
          onChangeText={(t) => onTitle(t.replace(/\n/g, ' '))}
          placeholder={titleHint}
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.brand}
          maxLength={titleMax}
          maxFontSizeMultiplier={TextScale.TITLE}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => bodyBox.current?.focus()}
          onFocus={() => { setFocus('title'); shown(titleBox.current); }}
          onBlur={() => setFocus((f) => (f === 'title' ? null : f))}
          style={[styles.title, card && styles.cardTitle, WEB && styles.webText]}
        />
        {/* The pencil says "tap to change"; while writing it steps aside. */}
        <Pressable
          accessible={false}
          tabIndex={-1}
          importantForAccessibility="no-hide-descendants"
          hitSlop={12}
          onPress={() => titleBox.current?.focus()}
          style={[styles.pencil, card && styles.cardPencil, focus === 'title' && styles.pencilAway]}
        >
          <Ionicons name="pencil" size={card ? 15 : 17} color={colors.textMuted} />
        </Pressable>
      </View>}
      {between}
      {score ? middle : null}
      <View style={card && !noTitle ? (score ? styles.scoreDescription : styles.cardDescription) : null}>
      <TextBox
        ref={bodyBox}
        accessibilityLabel={bodyLabel}
        value={body}
        onChangeText={(t) => { onBody(t); setCaret((c) => c + (t.length - body.length)); }}
        onSelectionChange={(e) => setCaret(e.nativeEvent.selection.end)}
        placeholder={bodyHint ?? DESCRIPTION_HINT}
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.brand}
        multiline
        scrollEnabled={false}
        maxLength={bodyMax}
        maxFontSizeMultiplier={TextScale.BODY}
        // iPhone's keyboard with @ beside the space bar, as Instagram's caption has.
        keyboardType={Platform.OS === 'ios' ? 'twitter' : undefined}
        onContentSizeChange={WEB ? (e) => setWebHeight(Math.max(line, Math.ceil(e.nativeEvent.contentSize.height))) : undefined}
        onFocus={() => { setFocus('body'); shown(bodyBox.current); }}
        onBlur={() => setFocus((f) => (f === 'body' ? null : f))}
        style={[styles.body, card && styles.cardBody, score && styles.scoreBody, WEB && styles.webText, WEB && { height: webHeight }, restBox]}
      />
      {atRest ? (
        <View pointerEvents="none" style={styles.rest} onLayout={(e) => { const height = Math.ceil(e.nativeEvent.layout.height); setRestSize((r) => (r?.words === restWords && r.height === height ? r : { words: restWords, height })); }}>
          <Text numberOfLines={bodyLines} maxFontSizeMultiplier={TextScale.BODY} style={[styles.restText, score && styles.scoreRestText]}>{restWords}</Text>
        </View>
      ) : null}
      <MentionDrop candidates={candidates} typed={mention?.query ?? ''} onPick={pick} line={typingLine} />
      </View>
    </View>
  );
});

const styleDefinitions = StyleSheet.create({
  wrap: { marginTop: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  // Strava's title: 20 semibold, the words on the page.
  title: { flex: 1, ...font('600'), fontSize: 20, lineHeight: 26, minHeight: 30, letterSpacing: -0.2, color: colors.text, padding: 0, paddingVertical: 2, borderWidth: 0, backgroundColor: 'transparent' },
  pencil: { width: 30, height: 30, alignItems: 'flex-end', justifyContent: 'center' },
  pencilAway: { opacity: 0 },
  // Instagram's caption: 17 regular, a generous line.
  body: { ...font('400'), fontSize: 17, lineHeight: BODY_LINE, minHeight: BODY_LINE, color: colors.text, padding: 0, paddingTop: 2, paddingBottom: 2, marginTop: 2, borderWidth: 0, backgroundColor: 'transparent', textAlignVertical: 'top' },
  // No browser ring or resize handle: the words are the field. The caret is the brand's green.
  webText: { outlineStyle: 'none', resize: 'none', caretColor: colors.brand } as object,
  // `look="card"`: the feed card's own type and gaps (ActivitiesList: block, title, description, caption, captionText).
  cardWrap: { marginTop: spacing.md - 4 },
  cardCaptionWrap: { marginTop: 10 },
  cardTitle: { ...typography.heading, lineHeight: 22, minHeight: 22, paddingVertical: 0 },
  cardPencil: { height: 22 },
  cardDescription: { marginTop: 6 },
  cardBody: { ...typography.body, fontSize: 14, lineHeight: CARD_LINE, minHeight: CARD_LINE, paddingTop: 0, paddingBottom: 0, marginTop: 0 },
  rest: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  restText: { ...typography.body, fontSize: 14, lineHeight: CARD_LINE, color: colors.text },
  // `middle` ("Score before the photo", ActivitiesList: blockScore, captionScore, captionTextScore): the title block a
  // step lower under who posts it, the description right under the buttons, a size up.
  scoreWrap: { marginTop: spacing.md },
  scoreDescription: { marginTop: 0 },
  scoreBody: { fontSize: 15, lineHeight: SCORE_LINE, minHeight: SCORE_LINE },
  scoreRestText: { fontSize: 15, lineHeight: SCORE_LINE },
});
