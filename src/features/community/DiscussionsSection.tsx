import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Reanimated, { Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Pop } from '@/components/ui/Fold';
import { Chip, EmptyState } from '@/components/ui';
import { StillComing } from '@/components/StillComing';
import { useLoadFailed, useStillLoading } from '@/lib/useStillLoading';
import { QuestionCard, TOPIC_META } from '@/components/QuestionCard';
import { QuestionListSkeleton } from '@/components/Skeleton';
import { QUESTION_OF_WEEK_MS } from '@/data/api';
import type { Question, QuestionTopic } from '@/data/types';
import { topicChannel } from '@/features/navigation/discussionsTab';
import { topReplies, topReplyFor, useTopReplyLook } from '@/features/inspo/topreply';
import { askedSection, subscribeSectionRequest, takeAskedSection } from '@/features/navigation/swipeOrder';
import * as haptics from '@/lib/haptics';
import { useAndroidBack } from '@/lib/androidBack';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { TextScale, buttonShape, colors, lift, radius, spacing, typography } from '@/theme';
import { LESS_AI_DISCUSS, corner } from '@/theme/look';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * Discussions: the topics, the sort, the Question of the week and the threads, as one section of a tab's page. Split
 * out of Community (app/(tabs)/discuss.tsx) on Nov 28 (owner: "we can move it to the discover page and keep the same
 * layout the current find playrs and duscission has"), so the iPhone's Discover tab shows exactly today's Discussions
 * without running a second copy of Community (its map, its players), and Community (the website, and the iPhone with
 * communityMapLook's APP_LAYOUT 'today') shows it exactly as before.
 *
 * `tab`: the tab it sits on, '/discuss' (Community) or '/' (Discover). A thread's topic label asks that tab for its
 * topic on `${tab}#topic` (openTopic); an ask made before the tab was built is kept for it. `preview`: a picture of the
 * tab (a thread's swipe back): it takes no ask and loads nothing. `shown`: Discussions is the section on show (the sort
 * menu closes when it is not; a new topic or order dips the list only while it is). `offsetY`: how far down its own
 * page is, for a guest's next page of threads as the end nears.
 */

const TOPICS: (QuestionTopic | 'all')[] = [
  'all',
  'general',
  'gear',
  'technique',
  'strategy',
  'injury',
  'fitness',
  'rules',
  'mental',
];

/** A topic asked for by name; anything unknown is all of them. */
const asTopic = (value: string | undefined): QuestionTopic | 'all' => (value && value in TOPIC_META ? (value as QuestionTopic) : 'all');

const WEB = Platform.OS === 'web';
const SORT_LABEL = { new: 'New', hot: 'Hot', top: 'Top', unanswered: 'Unanswered' } as const;
const SORT_HINT = { new: 'Newest first', hot: 'Busiest right now', top: 'Most upvoted', unanswered: 'Nobody has replied yet' } as const;

/** The app's ease-out for things settling into place (the same curve as Fold and Collapse). */
const SETTLE = Easing.bezier(0.22, 0.61, 0.36, 1);

export const DiscussionsSection = React.memo(function DiscussionsSection({ tab, preview, shown, offsetY }: { tab: '/discuss' | '/'; preview: boolean; shown: boolean; offsetY: SharedValue<number> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { questions, answers, users, currentUserId, blockedIds, blockedMeIds, mutedIds, saved, actions, isGuest, guestLoaded, pinnedQuestion, remoteLoaded } = useApp();
  // Round 2 #10 (switch off): each thread's most-voted reply under its title. Worked out once per change, not per card.
  const topReplyLook = useTopReplyLook();
  const best = useMemo(
    () => (topReplyLook ? topReplies(answers, currentUserId, new Set([...blockedIds, ...blockedMeIds, ...mutedIds])) : undefined),
    [topReplyLook, answers, currentUserId, blockedIds, blockedMeIds, mutedIds],
  );
  const replyOf = (q: Question) => {
    const a = best ? topReplyFor(q, best) : undefined;
    return a ? { topReply: a, topReplyBy: byId(users).get(a.authorId) } : null;
  };
  const channel = topicChannel(tab);
  // A topic asked for before this tab was built is kept for it, the same as the section.
  const [topic, setTopic] = useState<QuestionTopic | 'all'>(() => asTopic(preview ? undefined : askedSection(channel)));
  // A topic picked from a thread's label may sit off the end of the strip: the strip slides it into view. (On the website,
  // opened on one by a link, it is there from the start: as its chip is first laid out, below.)
  const topicStrip = useRef<ScrollView>(null);
  const chipX = useRef<Record<string, number>>({});
  // Asked for by a thread's label, a chip that fits on the screen from the strip's start leaves it there, with All beside it.
  const chipEnd = useRef<Record<string, number>>({});
  const askedFor = useRef(false);
  const { width: screenWidth } = useWindowDimensions();
  useEffect(() => {
    const x = chipX.current[topic];
    const fits = askedFor.current && (chipEnd.current[topic] ?? Infinity) + 2 * spacing.lg <= screenWidth;
    askedFor.current = false;
    if (x !== undefined) topicStrip.current?.scrollTo({ x: fits ? 0 : Math.max(0, x - 16), animated: true });
  }, [topic]); // eslint-disable-line react-hooks/exhaustive-deps
  // A post's category label asks for its topic before opening this tab.
  useEffect(() => {
    const off = subscribeSectionRequest(channel, (value) => {
      if (!preview) takeAskedSection(channel);
      askedFor.current = true;
      setTopic(asTopic(value));
    });
    if (!preview) { const late = takeAskedSection(channel); if (late) setTopic(asTopic(late)); }
    return off;
  }, [preview, channel]);

  // How the list is ordered, the way Reddit offers it. New stays the default.
  const [sort, setSort] = useState<'new' | 'hot' | 'top' | 'unanswered'>('new');
  // The topic and order the list below is drawn with. A new pick dips the list out for a moment and
  // brings the new one up, rather than swapping every thread in one frame (Oct 22 sweep, item 12).
  // The chip and the Sort button answer at once; only the list follows a beat later.
  const [listView, setListView] = useState({ topic, sort });
  const still = useReducedMotion();
  const listShown = useSharedValue(1);
  // The latest pick: the dip lands on whatever is picked when it ends, not what was picked when it began,
  // so a quick B-then-back-to-A never leaves B's threads under the A chip.
  const pick = useRef({ topic, sort });
  pick.current = { topic, sort };
  const applyPick = useCallback(() => setListView({ ...pick.current }), []);
  useEffect(() => {
    if (listView.topic === topic && listView.sort === sort) {
      // Back to what is drawn while the list dips: call the dip off and bring the list back up.
      listShown.value = withTiming(1, { duration: 200, easing: SETTLE });
      return;
    }
    // Not on show (a picture of this tab, or the other section in front): simply the new list.
    if (preview || !shown) { applyPick(); return; }
    listShown.value = withTiming(0, { duration: 90, easing: Easing.in(Easing.quad) }, (done) => { if (done) runOnJS(applyPick)(); });
  }, [topic, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { listShown.value = withTiming(1, { duration: 200, easing: SETTLE }); }, [listView, listShown]);
  const listStyle = useAnimatedStyle(() => ({
    opacity: listShown.value,
    transform: [{ translateY: still ? 0 : (1 - listShown.value) * 6 }],
  }));
  const [sortOpen, setSortOpen] = useState(false);
  // The sort menu never stays open over the other page.
  useEffect(() => { setSortOpen(false); }, [shown]);
  // Android's Back: the sort menu closes first.
  useAndroidBack(() => {
    if (sortOpen) { setSortOpen(false); return true; }
    return false;
  }, !preview);
  const [shownCount, setShownCount] = useState(25);
  const { visible, anyInTopic } = useMemo(() => {
    // Nobody you have blocked or muted shows up here, the same as in the feed.
    // Nor does a thread an admin took down (migration 108): its author finds it from their notification.
    let list = questions.filter((q) => !q.removed && !blockedIds.includes(q.authorId) && !mutedIds.includes(q.authorId));
    const { topic: shownTopic, sort: shownSort } = listView;
    if (shownTopic !== 'all') list = list.filter((q) => q.topic === shownTopic);
    // Whether the topic has any thread at all, before Unanswered narrows it.
    const any = list.length > 0;

    const newest = (a: typeof list[number], b: typeof list[number]) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (shownSort === 'unanswered') list = list.filter((q) => q.answerIds.length === 0);
    if (shownSort === 'top') list.sort((a, b) => b.votes - a.votes || b.answerIds.length - a.answerIds.length || newest(a, b));
    else if (shownSort === 'hot') {
      // Votes and replies, pulled down by age: a lively thread from today beats a quiet one from last month.
      const heat = (q: typeof list[number]) => (q.votes + 2 * q.answerIds.length + 1) / Math.pow((Date.now() - Date.parse(q.createdAt)) / 3_600_000 + 2, 1.5);
      list.sort((a, b) => heat(b) - heat(a));
    } else list.sort(newest);
    return { visible: list, anyInTopic: any };
  }, [questions, listView, blockedIds, mutedIds]);
  // The Question of the week (Oct 20 sweep, R5: "0 new threads in 7 days ... Answering a set question is
  // far easier than starting a new one"): the thread an admin pinned sits on top, with a small "This week"
  // label, under All and under its own topic. Only for 7 days from the pin; nobody you blocked or muted.
  // A guest's comes with guest mode's page (only when its author passes the guest rule).
  useEffect(() => {
    if (preview || !currentUserId || isGuest) return;
    void actions.loadPinnedQuestion();
  }, [preview, currentUserId, isGuest, remoteLoaded, actions]);
  const pinned = useMemo(() => {
    if (!pinnedQuestion || Date.now() - Date.parse(pinnedQuestion.pinnedAt) >= QUESTION_OF_WEEK_MS) return undefined;
    const q = questions.find((x) => x.id === pinnedQuestion.id);
    if (!q || q.removed || blockedIds.includes(q.authorId) || mutedIds.includes(q.authorId)) return undefined;
    // It keeps to what the list is showing: under Unanswered, only while it has no replies (review fix).
    if (listView.sort === 'unanswered' && q.answerIds.length > 0) return undefined;
    return listView.topic === 'all' || q.topic === listView.topic ? q : undefined;
  }, [pinnedQuestion, questions, blockedIds, mutedIds, listView]);
  // A long list is drawn in slices: the first screenfuls at once, the rest on request.
  // The pinned thread is drawn once, on top, not again in its place in the list. The slice and "Show more threads" go by
  // the list without it: counted in, there was always one more than drawn, so the button never went and never asked the
  // server for a visitor's older threads (sweep Dec 15).
  const rest = useMemo(() => (pinned ? visible.filter((q) => q.id !== pinned.id) : visible), [visible, pinned]);
  const slice = rest.slice(0, shownCount);
  // A guest's Discussions (guest mode, Oct 17; found in review: one page of 30, and the topics only
  // filtered those) come a page at a time from the server: a topic's own newest threads when it is
  // picked, and older ones as they scroll to the end. Signed in, the newest 300 are already here, and
  // older ones come a page at a time from Show more threads.
  const [guestMore, setGuestMore] = useState<Partial<Record<QuestionTopic | 'all', boolean>>>({});
  // A topic whose first page never came (offline, say): 'Try again', not 'be the first to ask'.
  const [guestFailed, setGuestFailed] = useState<Partial<Record<QuestionTopic | 'all', boolean>>>({});
  const [guestRetry, setGuestRetry] = useState(0);
  useEffect(() => {
    if (isGuest ? !guestLoaded : !remoteLoaded) return;
    let on = true;
    void actions.loadThreads(topic, false).then((more) => {
      if (!on) return;
      if (more === null) { setGuestFailed((m) => ({ ...m, [topic]: true })); return; }
      setGuestFailed((m) => ({ ...m, [topic]: undefined }));
      setGuestMore((m) => ({ ...m, [topic]: more }));
    });
    return () => { on = false; };
  }, [isGuest, guestLoaded, remoteLoaded, topic, actions, guestRetry]);
  // Still asking the server for this topic's threads: their outline, never a flash of 'No questions here'.
  const guestWaiting = isGuest && (!guestLoaded || guestMore[topic] === undefined) && !guestFailed[topic];
  // Signed in, and the account's own load is still coming (or failed, which says so).
  const accountComing = useStillLoading();
  const accountFailed = useLoadFailed();
  const serverHasMore = !!guestMore[topic];
  const showMore = () => {
    if (rest.length > slice.length) { setShownCount((n) => n + 25); return; }
    if (!serverHasMore) return;
    const asked = topic;
    void actions.loadThreads(asked, true).then((more) => {
      setGuestMore((m) => ({ ...m, [asked]: !!more }));
      setShownCount((n) => n + 25);
    });
  };
  // Near the end of the list (within a screen of it), the next page comes on its own.
  const { height: screenHeight } = useWindowDimensions();
  const listEnd = useRef<View>(null);
  const nearEndRef = useRef(() => {});
  nearEndRef.current = () => {
    if (!shown || !serverHasMore) return;
    listEnd.current?.measureInWindow((_x, y) => { if (y > 0 && y < screenHeight * 2) showMore(); });
  };
  const watchEnd = useSharedValue(false);
  useEffect(() => { watchEnd.value = isGuest; }, [isGuest, watchEnd]);
  const onNearEnd = () => nearEndRef.current();
  useAnimatedReaction(
    () => (watchEnd.value ? Math.floor(offsetY.value / 240) : -1),
    (now, before) => { if (now >= 0 && now !== before) runOnJS(onNearEnd)(); },
  );
  // The sort row goes with an empty topic: so does its menu, if it was open.
  useEffect(() => { if (!anyInTopic) setSortOpen(false); }, [anyInTopic]);

  return (
    <>
      {/* A tap anywhere outside the open sort menu closes it (under the controls, over the threads). */}
      {sortOpen ? <Pressable accessibilityLabel="Close sort menu" onPress={() => setSortOpen(false)} style={[StyleSheet.absoluteFill, { zIndex: 4, elevation: 4 }]} /> : null}
      <View style={styles.controls}>
        <ScrollView ref={topicStrip} nativeID="topic-filter-strip" horizontal showsHorizontalScrollIndicator={false} style={styles.topicStrip} contentContainerStyle={styles.topicRow}>
          {TOPICS.map((t) => (
            // The picked topic is filled in the section's own colour, so it is plain which one is on.
            <View key={t} onLayout={(e) => { const x = e.nativeEvent.layout.x; if (WEB && chipX.current[t] === undefined && t === topic && t !== 'all') topicStrip.current?.scrollTo({ x: Math.max(0, x - 16), animated: false }); chipX.current[t] = x; chipEnd.current[t] = x + e.nativeEvent.layout.width; }}>
              <Chip
                label={t === 'all' ? 'All' : TOPIC_META[t].label}
                selected={topic === t}
                tint={colors.text}
                ink={colors.brandInk}
                onPress={() => { if (t !== topic) haptics.tick(); askedFor.current = false; setTopic(t); setSortOpen(false); }}
                small
              />
            </View>
          ))}
        </ScrollView>
        {/* One quiet line under the topics: how many threads, and a single Sort button, the way Reddit does it.
            A topic with no threads at all has nothing to sort, so no row (the empty state says the rest);
            one that Unanswered emptied keeps it, beside "All caught up". */}
        {anyInTopic ? (
        <View style={styles.sortRow}>
          {/* Nothing here: the empty state below says so, not "0 threads" over it. */}
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.sortCount}>{visible.length === 0 ? '' : visible.length === 1 && !serverHasMore ? '1 thread' : `${visible.length}${serverHasMore ? '+' : ''} threads`}</Text>
          <View>
            <Press accessibilityRole="button" accessibilityLabel={`Sort: ${SORT_LABEL[sort]}`} accessibilityState={{ expanded: sortOpen }} onPress={() => setSortOpen((o) => !o)} hitSlop={8} style={styles.sortButton}>
              <Ionicons name="swap-vertical" size={14} color={colors.textMuted} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.sortButtonText}>{SORT_LABEL[sort]}</Text>
              <Ionicons name={sortOpen ? 'chevron-up' : 'chevron-down'} size={13} color={colors.textMuted} />
            </Press>
            {/* It grows out of the Sort button and shrinks back into it (Oct 22 sweep, item 12). */}
            <Pop open={sortOpen} style={styles.sortMenu}>
                {(['new', 'hot', 'top', 'unanswered'] as const).map((key, i) => (
                  <Pressable key={key} accessibilityRole="menuitem" accessibilityState={{ selected: sort === key }} onPress={() => { if (key !== sort) haptics.tick(); setSort(key); setSortOpen(false); }} style={({ pressed }) => [styles.sortItem, i > 0 && styles.sortItemLine, pressed && { backgroundColor: colors.bgElevated }]}>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.sortItemTitle, sort === key && { color: colors.brand }]}>{SORT_LABEL[key]}</Text>
                      {LESS_AI_DISCUSS ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sortItemBody}>{SORT_HINT[key]}</Text>}
                    </View>
                    {sort === key ? <Ionicons name="checkmark" size={16} color={colors.brand} /> : null}
                  </Pressable>
                ))}
            </Pop>
          </View>
        </View>
        ) : null}
      </View>

      <Reanimated.View style={listStyle}>
      {visible.length === 0 && listView.sort === 'unanswered' && anyInTopic ? (
        // Sorted to Unanswered and every question here has a reply: the topic is not empty, so never "be the first".
        <EmptyState
          icon="checkmark-circle-outline"
          title="All caught up"
          body="Every question here has a reply."
          action={{ label: 'Show all', onPress: () => setSort('new') }}
        />
      ) : visible.length === 0 && !pinned && guestWaiting ? (
        <QuestionListSkeleton />
      ) : visible.length === 0 && !pinned && isGuest && guestFailed[topic] ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn’t load threads"
          body="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => { setGuestFailed((m) => ({ ...m, [topic]: undefined })); setGuestRetry((n) => n + 1); } }}
        />
      ) : visible.length === 0 && !pinned && accountComing ? (
        accountFailed ? <StillComing /> : <QuestionListSkeleton />
      ) : visible.length === 0 && !pinned ? (
        <EmptyState
          icon="help-circle-outline"
          title="No questions here"
          body={LESS_AI_DISCUSS ? undefined : 'Be the first to ask. Specific questions get specific answers.'}
          // Never a dead end (Oct 5): asking opens with this topic picked.
          action={{ label: 'Ask a question', onPress: () => router.push(topic === 'all' ? '/ask' : { pathname: '/ask', params: { topic } }) }}
        />
      ) : (
        <View style={styles.list}>
          {pinned ? (
            <View style={styles.pinned}>
              <View style={styles.pinnedLabel} accessible accessibilityLabel={LESS_AI_DISCUSS ? 'Question of the week' : 'Question of the week, this week'}>
                <Ionicons name="pin" size={13} color={colors.brand} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.pinnedTitle}>Question of the week</Text>
                {LESS_AI_DISCUSS ? null : <View style={styles.weekPill}><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.weekPillText}>This week</Text></View>}
              </View>
              <QuestionCard
                question={pinned}
                author={byId(users).get(pinned.authorId)}
                answered={Boolean(pinned.acceptedAnswerId)}
                saved={saved.questionIds.includes(pinned.id)}
                onToggleSave={() => actions.toggleSaveQuestion(pinned.id)}
                onShare={() => router.push(`/share?kind=question&id=${pinned.id}`)}
                onPress={() => router.push(`/question/${pinned.id}`)}
                {...replyOf(pinned)}
              />
            </View>
          ) : null}
          {slice.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              author={byId(users).get(q.authorId)}
              answered={Boolean(q.acceptedAnswerId)}
              saved={saved.questionIds.includes(q.id)}
              onToggleSave={() => actions.toggleSaveQuestion(q.id)}
              onShare={() => router.push(`/share?kind=question&id=${q.id}`)}
              onPress={() => router.push(`/question/${q.id}`)}
              {...replyOf(q)}
            />
          ))}
          {/* The count sits once, above the list; the end of the list is just its end. */}
          {rest.length > slice.length || serverHasMore ? (
            <Press ref={listEnd} accessibilityRole="button" onPress={showMore} style={styles.more}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.moreText}>Show more threads</Text>
            </Press>
          ) : null}
        </View>
      )}
      </Reanimated.View>
    </>
  );
});

const styleDefinitions = StyleSheet.create({
  sortRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 5 },
  sortCount: { ...typography.small, color: colors.textFaint },
  sortButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  sortButtonText: { ...typography.smallStrong, color: colors.textMuted },
  sortMenu: { ...lift, position: 'absolute', top: 36, right: 0, width: 240, borderRadius: corner(16), backgroundColor: colors.surface, overflow: 'hidden', zIndex: 10 },
  sortItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 14, paddingVertical: 11 },
  sortItemLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  sortItemTitle: { ...typography.smallStrong, color: colors.text },
  sortItemBody: { ...typography.caption, letterSpacing: 0, color: colors.textMuted },
  more: { alignSelf: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.border, marginTop: spacing.md },
  moreText: { ...typography.smallStrong, color: colors.text },
  // Above the list, so the Sort menu opens over the threads rather than under them.
  // No room of its own under the sort line (Oct 25, owner: "Too much dead space here"): the first thread's own top air is the gap.
  controls: { gap: spacing.md, zIndex: 10, elevation: 10 },
  // Dec 22 polish: the topics run to the screen's edges, as People you may know's and Courts near you's strips do, so
  // a chip half in view says "more this way" instead of being sliced off at the page's margin; the first chip still
  // starts on the margin (the row's own padding).
  topicStrip: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  topicRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 8, paddingHorizontal: spacing.lg },
  list: { gap: spacing.md },
  pinned: { gap: spacing.sm },
  pinnedLabel: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.xs },
  pinnedTitle: { ...typography.smallStrong, color: colors.text },
  weekPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.brandDim },
  weekPillText: { ...typography.caption, letterSpacing: 0, color: colors.brand },
});
