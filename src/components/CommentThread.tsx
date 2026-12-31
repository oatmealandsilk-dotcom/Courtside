import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { Press } from '@/components/Press';
import { CommentRow, replyIndent } from '@/components/CommentRow';
import { JumpFlash, useJump } from '@/components/JumpTo';
import type { Comment, ID } from '@/data/types';
import { shownInList } from '@/features/hiddenWords/hiddenWords';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { colors, spacing, typography, withAlpha } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { shownName } from '@/features/people/shownName';

/** A top-level comment and the replies under it. */
export interface Thread { top: Comment; replies: Comment[] }

const time = (c: Comment) => Date.parse(c.createdAt);

/**
 * A post's or Instant's comments as threads, the way Instagram lays them
 * out: top-level comments in `order`, each with its replies oldest first (the
 * newest at the bottom of its thread). A reply whose comment is not here (a
 * hidden or not-yet-loaded one) is left out rather than shown on its own.
 * One hidden by its owner's Hidden words (migration 117) shows only to `me`
 * when I wrote it (the owner finds it under "Hidden comments" instead).
 */
export function threadsOf(comments: Comment[], targetId: ID, order: 'oldest' | 'newest', me: ID | null = null): Thread[] {
  const here = comments.filter((c) => c.postId === targetId && shownInList(c, c.authorId, me));
  const tops = here.filter((c) => !c.parentId).sort((a, b) => (order === 'oldest' ? time(a) - time(b) : time(b) - time(a)));
  const under = new Map<ID, Comment[]>();
  for (const c of here) if (c.parentId) under.set(c.parentId, [...(under.get(c.parentId) ?? []), c]);
  return tops.map((top) => ({ top, replies: (under.get(top.id) ?? []).sort((a, b) => time(a) - time(b)) }));
}

/** The top-level comment a comment belongs under: its parent for a reply, itself otherwise. */
export function threadOf(comments: Comment[], commentId: ID | undefined): ID | undefined {
  const c = commentId ? comments.find((x) => x.id === commentId) : undefined;
  return c ? c.parentId ?? c.id : undefined;
}

/**
 * Who is being answered, whether "@them " was put in front of the words, and
 * whether it is your own comment (no "@you": the strip says "your comment").
 */
/** `handle` goes in the box ("@them ", the tag); `name` is who the strip over it says (their real name, Dec 15). */
export interface Replying { id: ID; handle: string; name: string; prefixed: boolean; self: boolean }

/**
 * Replying from a comment box, the way Instagram does it: "Reply" puts
 * "@them " at the front of the words (never "@you" on your own comment) and
 * remembers who is answered; taking that "@them" back out makes it a plain
 * comment again; the × takes it out too (and keeps the box open). Tapping
 * Reply again, or on someone else, swaps the handle rather than stacking a
 * second one. `words` is what was typed beyond that "@them ": nothing there
 * means nothing to send yet, so a bare "@them" never goes out on its own.
 * `kept`: who the words the box opens with were answering, when they were left here half-written.
 */
export function useReplyDraft(setDraft: React.Dispatch<React.SetStateAction<string>>, focus: () => void, kept: Replying | null = null) {
  const { users, currentUserId } = useApp();
  const [replyingTo, setReplyingTo] = useState<Replying | null>(kept);
  // The same, read at once: two quick taps must not each add a handle.
  const now = useRef<Replying | null>(kept);
  const set = (next: Replying | null) => { now.current = next; setReplyingTo(next); };
  const without = (words: string, handle: string | null) => (handle && words.startsWith(`@${handle}`) ? words.slice(handle.length + 1).trimStart() : words);
  const start = (comment: Comment) => {
    const who = byId(users).get(comment.authorId);
    const prefixed = !!who && comment.authorId !== currentUserId;
    const before = now.current?.prefixed ? now.current.handle : null;
    setDraft((d) => (prefixed ? `@${who!.handle} ` : '') + without(without(d, before), prefixed ? who!.handle : null));
    set({ id: comment.id, handle: who?.handle ?? 'them', name: who ? shownName(who) : 'them', prefixed, self: comment.authorId === currentUserId });
    haptics.tap();
    setTimeout(focus, 30);
  };
  const change = (text: string) => {
    setDraft(text);
    if (now.current?.prefixed && !text.startsWith(`@${now.current.handle}`)) set(null);
  };
  const stop = () => {
    const before = now.current?.prefixed ? now.current.handle : null;
    haptics.untap();
    setDraft((d) => without(d, before));
    set(null);
    // The × sits outside the box; tapping it must not close the keyboard.
    setTimeout(focus, 30);
  };
  /**
   * Left without writing anything (the keyboard went away with only "@them "
   * in the box): the reply is let go, as on Instagram. The same as the ×, but
   * with no tap and no keyboard brought back.
   */
  const cancel = () => {
    if (!now.current) return;
    const before = now.current.prefixed ? now.current.handle : null;
    setDraft((d) => without(d, before));
    set(null);
  };
  /** After sending: the box is empty again and answers nobody. */
  const done = () => set(null);
  /** Sent words refused (migration 117): back in the box, answering whoever they answered. */
  const resume = (text: string, was: Replying | null) => {
    setDraft(text);
    set(was);
  };
  const words = (text: string) => (replyingTo?.prefixed ? without(text, replyingTo.handle) : text);
  return { replyingTo, start, change, stop, cancel, done, resume, words };
}

/**
 * One thread: the comment, then its replies a step in, folded away behind
 * "View 2 replies" until asked for, with "Hide replies" to fold them again.
 * The rows are siblings in the list rather than nested, so each one reports
 * its own place in it (the sheet scrolls to a row by that).
 */
/**
 * In the comments sheet (`glide`): replies shown with "View replies" fade in,
 * and in a browser hidden ones and deleted comments fade out and the rows
 * below glide to their new places rather than jumping (Oct 22 sweep, item 17).
 * Not on a phone: there a row left mid-glide could stay drawn over the next
 * comment ("Hide replies" over a name, Oct 25 recording), so rows simply take
 * their new places.
 */
const ROW_GLIDE = LinearTransition.duration(220);
const ROW_OUT = FadeOut.duration(160);
const REPLY_IN = FadeIn.duration(200);
/**
 * A comment you just sent settles in where it lands (Oct 26, owner: "not
 * satisfying"): it fades in as it rises the last 6 points into its place,
 * easing to a stop, the way a new comment arrives on Instagram and TikTok. Only
 * from below and only 6 points (the old 25-point slide drew it over the row
 * above for a moment).
 */
const SETTLE_MS = 280;
const FRESH_IN = FadeInDown.duration(SETTLE_MS).easing(Easing.bezier(0.2, 0.8, 0.2, 1)).withInitialValues({ transform: [{ translateY: 6 }] });
/**
 * In a browser the rows below glide out of the way first (ROW_GLIDE); what
 * comes in (your reply, the replies it unfolds, "Hide replies") waits for
 * that room, so it is never drawn over the comment still gliding down (Oct
 * 25, v3: posting a reply drew "Hide replies" over the next name for a moment).
 */
const AFTER_GLIDE = 200;
const REPLY_IN_WEB = FadeIn.duration(200).delay(AFTER_GLIDE);
const TOGGLE_IN_WEB = FadeIn.duration(160).delay(AFTER_GLIDE);
/**
 * FRESH_IN there is plain CSS, on what is in the row. As the row's own
 * entering animation it had Reanimated pin the row, 2.4 s later, to where it
 * was first measured (RailCount.web.tsx has the whole story): in a list
 * scrolled down, the comment you had just sent left the screen (Dec 14).
 * From a style sheet, with the rise in CSS's own words: react-native-web makes
 * a real animation of it only there, and drops a transform written as a list.
 */
const FRESH_IN_WEB = Platform.OS === 'web' ? StyleSheet.create({
  row: {
    animationKeyframes: [{
      '0%': { opacity: 0, transform: 'translateY(6px)' },
      '100%': { opacity: 1, transform: 'translateY(0)' },
    }],
    animationDuration: `${SETTLE_MS}ms`,
    animationDelay: `${AFTER_GLIDE}ms`,
    animationTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    animationFillMode: 'backwards',
  } as unknown as ViewStyle,
}).row : null;

/** What is in a row, settling in when the comment is `fresh`. Plain again once it has, or a page shown again after being hidden would play it a second time. */
function FreshIn({ fresh, children }: { fresh: boolean; children: React.ReactNode }) {
  const still = useReducedMotion();
  const [coming, setComing] = useState(fresh && !still);
  useEffect(() => {
    if (!coming) return;
    const t = setTimeout(() => setComing(false), AFTER_GLIDE + SETTLE_MS + 40);
    return () => clearTimeout(t);
  }, [coming]);
  return <View style={coming ? FRESH_IN_WEB : null}>{children}</View>;
}

export function CommentThread({ thread, big = false, plain = false, open, onToggle, onReply, onPressBody, onRowLayout, isFresh, glide = false }: {
  thread: Thread;
  big?: boolean;
  /** The comments sheet's Instagram-style rows (features/inspo/comments; see CommentRow). */
  plain?: boolean;
  /** The replies are showing. */
  open: boolean;
  /** "View N replies" / "Hide replies". */
  onToggle: () => void;
  /** "Reply" under each row. */
  onReply?: (comment: Comment) => void;
  onPressBody?: (comment: Comment) => void;
  /** Where each row sits in the list, and how tall it is. */
  onRowLayout?: (commentId: ID, y: number, height: number) => void;
  /** Rows that just arrived slide in; the ones already there just appear. */
  isFresh?: (comment: Comment) => boolean;
  /** Rows come, go and move smoothly (the comments sheet; a still preview keeps its plain rows). */
  glide?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const moves = glide && Platform.OS === 'web';
  // Replies already open when the sheet first draws are simply there; ones opened later fade in.
  const drawn = useRef(false);
  useEffect(() => { drawn.current = true; }, []);
  // The comment the sheet was opened at (a reported one, from Reports): it lights up for a moment as it is scrolled to.
  const jump = useJump();
  const count = thread.replies.length;
  // Under a comment that was taken down (migration 108) nobody can reply any
  // more, the replies under it included (a reply joins its thread), so none
  // of its rows offer Reply. Its author and the admins are the ones who see it.
  const replyHere = thread.top.removed ? undefined : onReply;
  const row = (c: Comment, reply: boolean) => {
    const fresh = !!isFresh?.(c);
    const inside = (
      <>
        {jump && jump.at === c.id ? <JumpFlash lit={jump.lit} inset={8} calm={jump.calm} /> : null}
        <CommentRow
          comment={c}
          big={big}
          plain={plain}
          reply={reply}
          onReply={replyHere ? () => replyHere(c) : undefined}
          onPressBody={onPressBody ? () => onPressBody(c) : undefined}
        />
      </>
    );
    return (
      <Animated.View
        key={c.id}
        entering={fresh ? (moves ? undefined : FRESH_IN) : glide && reply && drawn.current ? (moves ? REPLY_IN_WEB : REPLY_IN) : undefined}
        exiting={moves ? ROW_OUT : undefined}
        layout={moves ? ROW_GLIDE : undefined}
        onLayout={onRowLayout ? (e) => onRowLayout(c.id, e.nativeEvent.layout.y, e.nativeEvent.layout.height) : undefined}
      >
        {moves ? <FreshIn fresh={fresh}>{inside}</FreshIn> : inside}
      </Animated.View>
    );
  };
  return (
    <>
      {row(thread.top, false)}
      {open ? thread.replies.map((c) => row(c, true)) : null}
      {count ? (
        <Animated.View key={`${thread.top.id}:toggle`} entering={moves && drawn.current ? TOGGLE_IN_WEB : undefined} layout={moves ? ROW_GLIDE : undefined} exiting={moves ? ROW_OUT : undefined} style={[styles.toggleWrap, { marginLeft: replyIndent(big, plain) }]}>
        <Press
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? 'Hide replies' : `View ${count} ${count === 1 ? 'reply' : 'replies'}`}
          hitSlop={{ top: 4, bottom: 8, left: 8, right: 24 }}
          onPress={onToggle}
          style={styles.toggle}
        >
          <View style={styles.dash} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.toggleText, big && styles.toggleTextBig, plain && styles.toggleTextPlain]}>{open ? 'Hide replies' : `View ${count} ${count === 1 ? 'reply' : 'replies'}`}</Text>
        </Press>
        </Animated.View>
      ) : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  // Clips what does not fit; never scrolls (see CommentsPeek).
  peek: { overflow: 'hidden' },
  // The comments at their own full height, whatever room the box has: the box cuts them, they never squeeze.
  peekInner: { flexShrink: 0 },
  peekHidden: { opacity: 0 },
  peekFade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // Tucked up under the comment (or its last reply), closer than the gap
  // between comments. A full finger's height (44pt: a browser ignores
  // hitSlop), the extra hanging into the gap below, so the words sit where they did.
  toggle: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, minHeight: 44, paddingTop: 6, paddingRight: spacing.lg },
  // Tucked up under the comment, the extra hanging into the gap below (the margins sit here so the whole button stays inside what holds it).
  toggleWrap: { alignSelf: 'flex-start', marginTop: -12, marginBottom: -16 },
  dash: { width: 24, height: StyleSheet.hairlineWidth * 2, marginTop: 8, backgroundColor: colors.textFaint, opacity: 0.6 },
  toggleText: { ...typography.smallStrong, fontSize: 12, color: colors.textFaint },
  toggleTextBig: { fontSize: 13 },
  toggleTextPlain: { fontSize: 14, color: colors.textMuted },
});

/**
 * Less room than this (a name and one line of words) and the comments are
 * not shown at all: the top of a name under a fade reads as something
 * broken, not as "more below".
 */
const PEEK_MIN = 46;

/**
 * A post's comments on its own page in the feed (a photo post's, a written
 * post's): as many as fit between the buttons and "Add a comment…", newest
 * first. It is a still preview, never a box that scrolls (Oct 6 review): one
 * that scrolls inside the feed's own swipe caught the swipe meant for the
 * next post, and once scrolled it cut its top comment off mid-letter. Where
 * the room runs out mid-comment the last lines fade into the page, the way
 * the Q&A thread's replies do in the feed: plainly more, a tap away. A tap on
 * a comment (or "View 2 replies", or Reply) opens the comments sheet there.
 */
export function CommentsPeek({ style, contentContainerStyle, children }: { style?: StyleProp<ViewStyle>; contentContainerStyle?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const [box, setBox] = useState(0);
  const [content, setContent] = useState(0);
  const cut = box > 0 && content > box + 1;
  // Only a sliver of room (a long post on a small phone): nothing rather than half a name.
  // Still drawn, unseen, so it keeps its size and the page does not flicker between the two.
  const sliver = cut && box < PEEK_MIN;
  return (
    <View style={[style, styles.peek]} onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.height))}>
      <View
        style={[contentContainerStyle, styles.peekInner, sliver && styles.peekHidden]}
        pointerEvents={sliver ? 'none' : 'box-none'}
        aria-hidden={sliver || undefined}
        accessibilityElementsHidden={sliver}
        importantForAccessibility={sliver ? 'no-hide-descendants' : 'auto'}
        onLayout={(e) => setContent(Math.round(e.nativeEvent.layout.height))}
      >
        {children}
      </View>
      {cut && !sliver ? <LinearGradient pointerEvents="none" colors={[withAlpha(colors.bg, 0), colors.bg]} style={[styles.peekFade, { height: Math.max(16, Math.min(48, Math.round(box * 0.3))) }]} /> : null}
    </View>
  );
}
