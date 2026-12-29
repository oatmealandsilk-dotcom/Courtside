import { useThemedStyles } from '@/theme/ThemeProvider';
import { PlayerName } from '@/components/PlayerName';
import React, { memo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { Press } from '@/components/Press';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SaveMark } from '@/components/SaveMark';

import { VoteControls } from './VoteControls';
import { RichText } from '@/components/RichText';
import { PollView } from '@/components/PollView';
import { useActions, useMyId } from '@/store/AppContext';
import { LevelPill } from '@/components/LevelPill';
import { Avatar, Card, Chip } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { relativeTime } from '@/lib/format';
import type { Answer, Question, QuestionTopic, User } from '@/data/types';
import { TopReply } from '@/features/inspo/TopReplyLine';
import { Tappable } from '@/components/Tappable';
import { openTopic } from '@/features/community/openTopic';
import { colors, spacing, typography, radius } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { LESS_AI_DISCUSS, LESS_AI_ROUND2 } from '@/theme/look';
import { OfficialCheck } from '@/components/OfficialCheck';
import { tapFastOn } from '@/features/navigation/pressV2';
import { pressWaitedForLook } from '@/features/navigation/swipePress';
import { webHitArea } from '@/lib/webHitArea';
import { useAhead } from '@/lib/useAhead';
import { shownName } from '@/features/people/shownName';

/** The topic word's tap area on the website (hitSlop does nothing there): about 36 px tall, drawn where it was. */
const TOPIC_HIT = webHitArea(10, 8);
/** A window narrower than this squeezes the footer (`tight`): every phone at its usual display size is at least 320. */
const TIGHT_BELOW = 320;

export const TOPIC_META: Record<QuestionTopic, { label: string; tint: string; icon: keyof typeof Ionicons.glyphMap }> = {
  general: { label: 'General', tint: colors.textMuted, icon: 'chatbubbles-outline' },
  gear: { label: 'Gear', tint: colors.clay, icon: 'pricetag-outline' },
  technique: { label: 'Technique', tint: colors.hard, icon: 'hand-left-outline' },
  strategy: { label: 'Strategy', tint: colors.brand, icon: 'git-branch-outline' },
  injury: { label: 'Injury', tint: colors.danger, icon: 'medkit-outline' },
  fitness: { label: 'Fitness', tint: colors.court, icon: 'barbell-outline' },
  rules: { label: 'Rules', tint: colors.warning, icon: 'book-outline' },
  mental: { label: 'Mental', tint: '#8A6BE0', icon: 'bulb-outline' },
};

/** A thread's topic as the app knows it: one it doesn't (a row written outside the app) reads as General, never a crash. */
export function topicMeta(topic: string): (typeof TOPIC_META)[QuestionTopic] {
  return TOPIC_META[topic as QuestionTopic] ?? TOPIC_META.general;
}

/**
 * A topic's colour, read from the theme as the card draws. TOPIC_META's own
 * tints are the default palette's, copied when the app started, so on any
 * other court they were the wrong colour.
 */
export function topicTint(topic: string): string {
  const live: Record<string, string> = { general: colors.textMuted, gear: colors.clay, technique: colors.hard, strategy: colors.brand, injury: colors.danger, fitness: colors.court, rules: colors.warning, mental: TOPIC_META.mental.tint };
  return live[topic] ?? colors.textMuted;
}

interface Props {
  showBody?: boolean;
  /** The home feed: the page carries the CourtSide mark up by its eyebrow, so no date here. */
  brandCorner?: boolean;
  question: Question;
  author: User | undefined;
  onPress: () => void;
  answered: boolean;
  saved?: boolean;
  onToggleSave?: () => void;
  onShare?: () => void;
  /** Round 2 #10 (switch TOPREPLY_LOOK, off): the thread's most-voted reply, shown under the title, and who wrote it. */
  topReply?: Answer;
  topReplyBy?: User;
}

function QuestionCardInner({
  question,
  author,
  onPress,
  answered,
  saved = false,
  onToggleSave,
  onShare,
  showBody = false,
  brandCorner = false,
  topReply,
  topReplyBy,
}: Props) {
  const styles = useThemedStyles(styleDefinitions);
  const meta = topicMeta(question.topic);
  const currentUserId = useMyId();
  const actions = useActions();
  // The bookmark is drawn from the tap itself, the app's own redraw following behind (useAhead).
  const { shown: savedNow, send: sendSave } = useAhead(`sq:${question.id}`, saved);
  // Its replies here and, for one carried in from outside, the ones it came with.
  const replies = question.answerIds.length + (question.source?.replies ?? 0);
  // Narrower than a phone at its usual size (the website zoomed to 150%, a 320pt phone set to a bigger display): the
  // footer's buttons sit closer and give up the room kept for a first count, so Save stays on screen (sweep Dec 15: at
  // 268 it ran 49 past the edge). 320 and wider: exactly as before.
  const tight = useWindowDimensions().width < TIGHT_BELOW;

  // Taps that answer sooner (pressV2's TAP_FAST, admins first): the card's press look goes to the screen on its own,
  // then the thread is built. A quick tap (lifted before the look's wait was up) asked for both together, and the look
  // only showed with the new page, a third of a second later on a long thread (Nov 4, owner: "Tapping a discussion
  // thread is not instant response and open"). The thread is asked for straight after, as its own piece of work: asked
  // for in the same piece (even as a microtask), the phone still put the look on screen only with the new page.
  // Already held back by the card's own press (swipePress's wrapPress, inside anything that swipes): not a second time.
  const open = () => { if (tapFastOn() && !pressWaitedForLook()) setTimeout(onPress, 0); else onPress(); };

  return (
    <Card onPress={open} style={styles.card}>
      <View style={[styles.topLine, LESS_AI_DISCUSS && !LESS_AI_ROUND2 && { flexWrap: 'nowrap' }]}>
        {/* Who, kept together; the topic and date at the right, or where they do not fit, under it at the left, level with the title. */}
        <View style={[styles.who, LESS_AI_DISCUSS && !LESS_AI_ROUND2 && { flexWrap: 'nowrap' }]}>
        {/* The picture opens their profile (discoverPeople's TAPPABLE_FACES), as their name does; the rest of the card opens the thread. */}
        {author && <FaceLink userId={question.source ? undefined : author.id} name={author.name}><Avatar name={author.name} seed={author.avatarSeed} uri={author.avatarUrl} size={30} /></FaceLink>}
        {/* Who wrote it, the way the feed says it: the name first, the handle
            after it. A thread carried in from outside keeps to the handle —
            the badge beside it already says where it came from. */}
        {/* Oct 25 ("D all for less ai", item 6): the name alone, no @handle (it is on their profile), and the line may
            wrap rather than cut anything short. A thread from outside still goes by its handle. */}
        <PlayerName userId={author?.id} style={[styles.footerText, LESS_AI_DISCUSS && { flexShrink: 1 }]} numberOfLines={1}>
          {author && !question.source ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footerName}>{shownName(author)}{LESS_AI_ROUND2 ? '' : ' '}</Text> : null}
          {LESS_AI_ROUND2 && author && !question.source ? null : `@${author?.handle ?? 'player'}`}
        </PlayerName>
        <OfficialCheck userId={question.source ? undefined : author?.id} size={12} />
        {question.source ? (
          <View style={styles.sourceBadge}>
            <Ionicons name={question.source.name === 'reddit' ? 'logo-reddit' : 'globe-outline'} size={12} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sourceText}>{question.source.label}</Text>
          </View>
        ) : author ? (
          // The rating keeps its colour (Oct 25, owner: "I like the no @handle but I want to keep color for rating").
          <LevelPill profile={author.profile} userId={author.id} small style={styles.levelPill} />
        ) : null}
        </View>
        {/* The hand-made look (Oct 24): the topic is a muted word on this line, not a ringed pill; still a tap to its threads. */}
        {LESS_AI_DISCUSS ? (
          // On the website its own tap area (TOPIC_HIT) is the reach: no hitSlop there too, which SwipePressable would draw
          // as a second reach round it (WebHitSlop).
          <Press reach={false} accessibilityRole="button" accessibilityLabel={`${meta.label} threads`} onPress={() => openTopic(question.topic)} hitSlop={TOPIC_HIT ? undefined : 8} style={[{ flexShrink: 0 }, TOPIC_HIT]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.footerText}>{meta.label}{brandCorner ? '' : ` · ${relativeTime(question.createdAt)}${question.editedAt ? ' · Edited' : ''}`}</Text>
          </Press>
        ) : brandCorner ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footerText}>{relativeTime(question.createdAt)}{question.editedAt ? ' · Edited' : ''}</Text>}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{question.title}</Text>
      {showBody && !!question.body && <RichText maxFontSizeMultiplier={TextScale.CARD} style={styles.preview}>{question.body}</RichText>}
      {/* Its photo or video (migration 255): the picture only, a tap on it opens the thread like the rest of the card. */}
      {question.media ? (
        <View style={styles.media} accessible accessibilityLabel={question.media.kind === 'video' ? 'Video with this thread' : 'Photo with this thread'}>
          {question.media.thumb ? <ExpoImage source={{ uri: question.media.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
          {question.media.kind === 'video' ? <View style={styles.mediaPlay}><Ionicons name="play" size={18} color={colors.onMedia} /></View> : null}
        </View>
      ) : null}
      {question.poll ? <PollView question={question} compact /> : null}
      {topReply ? <TopReply answer={topReply} writer={topReplyBy} /> : null}
      {LESS_AI_DISCUSS ? null : <View style={styles.metaRow}>
        {/* The topic is a tag ringed in its own colour: a tap shows every thread under it.
            Its words are the page's quiet ink: the topic colours alone fell short of 4.5:1 on several courts. */}
        <Press accessibilityRole="button" accessibilityLabel={`${meta.label} threads`} onPress={() => openTopic(question.topic)} hitSlop={6} style={[styles.tag, { borderColor: topicTint(question.topic) }]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.tagText}>{meta.label}</Text>
        </Press>
      </View>}

      <View style={[styles.footer, tight && styles.footerTight]}>
        <VoteControls item={question} userId={currentUserId} onVote={direction => actions.voteQuestion(question.id, direction)} compact={tight} />

        {/* What a screen reader says is the number on screen (replies from outside counted too), in the right word: "1 reply". */}
        <Tappable
          accessibilityLabel={replies === 1 ? '1 reply' : `${replies} replies`}
          onPress={onPress ?? (() => undefined)}
          style={[styles.action, styles.counted, tight && styles.actionTight, tight && styles.countedTight]}
        >
          <Ionicons name="chatbubble-outline" size={20} color={colors.text} />
          {LESS_AI_DISCUSS && !replies ? null : <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.actionLabel}>{replies}</Text>}
        </Tappable>

        {onShare ? (
          <Tappable accessibilityLabel="Share this discussion" onPress={onShare} style={[styles.action, styles.counted, tight && styles.actionTight, tight && styles.countedTight]}>
            <Ionicons name="arrow-redo-outline" size={20} color={colors.text} />
            {LESS_AI_DISCUSS && !question.shares ? null : <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.actionLabel}>{question.shares ?? 0}</Text>}
          </Tappable>
        ) : null}

        <View style={styles.spacer} />

        {onToggleSave ? (
          <Tappable
            accessibilityLabel={savedNow ? 'Remove from saved' : 'Save this discussion'}
            onPress={() => sendSave((on) => !on, onToggleSave)}
            style={[styles.action, tight && styles.actionTight]}
          >
            <SaveMark saved={savedNow} size={20} color={savedNow ? colors.brand : colors.text} />
          </Tappable>
        ) : null}
      </View>
    </Card>
  );
}

const styleDefinitions = StyleSheet.create({
  media: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  mediaPlay: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
  card: { gap: 16, borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 20, backgroundColor: 'transparent' },
  topLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  who: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: spacing.lg },
  voteBox: { alignItems: 'center', width: 44, gap: 1 },
  voteCount: { ...typography.title, color: colors.brand },
  voteLabel: { ...typography.caption, color: colors.textFaint, fontSize: 9 },
  main: { flex: 1, gap: spacing.sm },
  title: { ...typography.heading, color: colors.text, lineHeight: 23 },
  preview: { ...typography.small, color: colors.textMuted, lineHeight: 20 },
  metaRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingTop: spacing.xs },
  footerText: { ...typography.small, color: colors.textFaint },
  footerName: { ...typography.smallStrong, color: colors.text },
  // LevelPill is top-aligned by default (it sits in columns elsewhere); in this row it centres on the name and date.
  levelPill: { alignSelf: 'center' },
  // Bigger targets and full-strength ink: these were competing with body text
  // at 16px and textFaint, which read as decoration rather than buttons.
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7 },
  // The hand-made look hides a zero reply or share count, so those two keep room for a one-digit count (56):
  // the first one fills that room and never moves the buttons beside it.
  counted: LESS_AI_DISCUSS ? { minWidth: 56 } : {},
  // Narrow (see `tight`): no gap between the footer's parts, 6 each side in place of 10, a count's room 44 (a finger's width).
  footerTight: { gap: 0 },
  actionTight: { paddingHorizontal: 6 },
  countedTight: LESS_AI_DISCUSS ? { minWidth: 44 } : {},
  actionLabel: { ...typography.smallStrong, color: colors.text },
  sourceBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surfaceAlt },
  sourceText: { ...typography.caption, color: colors.textMuted, letterSpacing: 0 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  tagDone: { borderColor: colors.brandDim, backgroundColor: colors.brandDim },
  tagText: { ...typography.caption, fontSize: 12, letterSpacing: 0, color: colors.textMuted },
  tagDoneText: { color: colors.text },
  spacer: { flex: 1 },
});

/** Re-renders only when a shown value changes; the handlers passed in read fresh values through their own props, so a new function alone is no reason to rebuild. */
export const QuestionCard = memo(QuestionCardInner, (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const x = (a as Record<string, unknown>)[k]; const y = (b as Record<string, unknown>)[k];
    if (typeof x === 'function' && typeof y === 'function') continue;
    if (x !== y) return false;
  }
  return true;
});
