import { useSimTrace } from '@/lib/simTrace';
import { useArrived } from '@/lib/useArrived';
import { tapFastOn, useTapFast } from '@/features/navigation/pressV2';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { Press } from '@/components/Press';
import { ThreadReply } from '@/components/ThreadReplies';
import { MentionSuggestions } from '@/components/MentionSuggestions';
import { useMentionDraft } from '@/features/mentions/useMentionDraft';
import { AttachButton, AttachedPreview, MediaLaterContext, ReplyMediaView, type ReplyAttachment } from '@/components/ReplyMedia';
import { SwipeSurface } from '@/components/SwipeSurface';
import { askDiscussions, openDiscussions } from '@/features/navigation/discussionsTab';
import { TabFocus } from '@/features/navigation/tabFocus';
import { DISCOVER } from '@/features/community/communityMapLook';
import { DISCUSSIONS_IN_FEED } from '@/features/feed/webNewFeed';
import { DiscoverTab } from '@/features/discover/DiscoverTab';
import Discuss from '../(tabs)/discuss';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { PlayerName } from '@/components/PlayerName';
import React, { startTransition, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { goBack } from '@/lib/goBack';
import { afterMenu, cancelReply, confirmAfterMenu, confirmReport } from '@/lib/confirm';
import { RisingSheet, SheetGrabber } from '@/components/RisingSheet';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { afterReport } from '@/features/moderation/reportThanks';
import { CourtSpinner } from '@/components/CourtSpinner';
import { ThreadSkeleton } from '@/components/Skeleton';
import Ionicons from '@expo/vector-icons/Ionicons';

import { VoteControls } from '@/components/VoteControls';
import { topicMeta, topicTint } from '@/components/QuestionCard';
import { openTopic } from '@/features/community/openTopic';
import { Avatar, Card, Chip, DottedRule, EmptyState, Screen } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { WebHitLayer } from '@/components/WebHitLayer';
import { JumpProvider, useJumpTo } from '@/components/JumpTo';
import { relativeTime } from '@/lib/format';
import { RichText } from '@/components/RichText';
import { SaveMark } from '@/components/SaveMark';
import { PollView } from '@/components/PollView';
import { useAhead } from '@/lib/useAhead';
import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { dropWords, keepWords, wordsFor } from '@/lib/keptWords';
import { routeId } from '@/lib/routeId';
import { useApp } from '@/store/AppContext';
import type { Answer, Question } from '@/data/types';
import { colors, inkOn, radius, spacing, typography, buttonShape } from '@/theme';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { RemovedNote } from '@/features/moderation/RemovedNote';
import { HiddenComments, HiddenReplyRow } from '@/components/HiddenComments';
import { hiddenAnswersOn, shownInList } from '@/features/hiddenWords/hiddenWords';
import * as haptics from '@/lib/haptics';
import { publicRoute } from '@/features/share/publicRoute';
import { openPlayer } from '@/features/navigation/openPlayer';
import { useAskedAt } from '@/features/notifications/lookFor';
import { canMiss, findSaid, pageKey, repliesIn, toThread } from '@/features/notifications/whereTo';
import { show as showToast } from '@/lib/toast';
import { QUESTION_OF_WEEK_MS } from '@/data/api';
import { TextScale } from '@/theme/textScale';
import { LESS_AI_DISCUSS, corner } from '@/theme/look';
import { OfficialCheck } from '@/components/OfficialCheck';
import { keepReplyDraft, replyDraftFor, useReplyBoxLook } from '@/features/inspo/replybox';
import { EndReplyBox } from '@/features/inspo/EndReplyBox';
import { shownName } from '@/features/people/shownName';

/** How long after the page has slid in its view is counted (taps that answer sooner only). */
const VIEW_AFTER_MS = 400;
/** A #tag (a 16pt word) to 44pt tall; sideways as before. */
const TAG_SLOP = { top: 14, bottom: 14, left: 8, right: 8 } as const;
/**
 * The back arrow: back to the page underneath. Opened first (a link, an alert: nothing to go back to), to Discussions on
 * the iPhone with Discover (DISCOVER), where a thread lives, as swipe-back and Report do; on the website, the Feed takes
 * the thread's place as before, now on its Discussions (DISCUSSIONS_IN_FEED); elsewhere as before.
 */
const backFromThread = () => {
  if (DISCOVER && !router.canGoBack()) { openDiscussions(); return; }
  if (DISCUSSIONS_IN_FEED && !router.canGoBack()) askDiscussions();
  goBack();
};
/**
 * Taps that answer sooner (pressV2's TAP_FAST, admins first): how many replies, from the top, the page's first draw
 * carries. A phone cannot start the slide until every part of the page is built, and a long thread's replies (each
 * with its votes, its fold and maybe a photo) held the slide back by a third of a second (Nov 4, owner: "Tapping a
 * discussion thread is not instant response and open"). Six (more on a taller phone: firstRepliesFor) is more than a
 * screen holds even when every reply is one line, so the ones after are always out of sight below; they are built a
 * moment after the slide has begun (REST_AFTER_MS), well before it lands. So are the photos of replies that are surely
 * below the first screen (MediaLaterContext, belowFirstScreen); one that may be in sight is drawn with the page, as before.
 */
const FIRST_REPLIES = 6;
/** The shortest a reply can be (one line, its name and its buttons), and the least the page has above its replies. */
const SHORTEST_REPLY = 100;
const ABOVE_REPLIES = 320;
/** Six, or more on a phone tall enough to show more one-line replies than that. */
const firstRepliesFor = (screenHeight: number) => Math.max(FIRST_REPLIES, Math.ceil((screenHeight - ABOVE_REPLIES) / SHORTEST_REPLY));
/**
 * The least room a reply and the replies under it can take: its name and buttons, each line of its words past the first
 * (never more than LINE_CHARS letters to a line, at any text size), and its photo or clip (never under SHORTEST_MEDIA).
 */
const LINE_CHARS = 60;
const LINE = 23;
const SHORTEST_MEDIA = 200;
const SHORTEST_REPLY_BOX = 90;
function leastHeight(answer: Answer, thread: Answer[]): number {
  const lines = Math.max(1, Math.ceil((answer.body?.length ?? 0) / LINE_CHARS));
  const own = SHORTEST_REPLY_BOX + (lines - 1) * LINE + (answer.media ? SHORTEST_MEDIA : 0);
  return own + thread.filter((c) => c.parentAnswerId === answer.id).reduce((sum, c) => sum + leastHeight(c, thread), 0);
}
/**
 * For each reply in `replies` (top-level, in order): whether it starts below the first screen whatever the text size or
 * phone, i.e. the least room everything above it can take already fills the screen. Only those keep their photos back.
 */
function belowFirstScreen(replies: Answer[], thread: Answer[], screenHeight: number): boolean[] {
  let above = ABOVE_REPLIES;
  return replies.map((a) => { const below = above >= screenHeight; above += leastHeight(a, thread); return below; });
}
const REST_AFTER_MS = 60;
/** In case the slide never says it has begun (opened without one, or the event lost): the rest is built anyway. */
const REST_FALLBACK_MS = 300;

/**
 * Taps that answer sooner only: whether the replies past the first FIRST_REPLIES are built yet. False on the first
 * draw; true REST_AFTER_MS after the slide has begun (the native slide plays on by itself then, so building them does
 * not hold it), as background work. Always true without the switch, or when the page opens at a reply (`at`).
 */
function useRestBuilt(lean: boolean): boolean {
  const navigation = useNavigation();
  const [built, setBuilt] = useState(!lean);
  useEffect(() => {
    if (built) return undefined;
    let done = false;
    let beat: ReturnType<typeof setTimeout> | undefined;
    const build = () => {
      if (done) return;
      done = true;
      startTransition(() => setBuilt(true));
    };
    const fallback = setTimeout(build, REST_FALLBACK_MS);
    const events = navigation as unknown as { addListener?: (name: string, fn: (e?: { data?: { closing?: boolean } }) => void) => () => void };
    // Leaving before the rest is built: it is never built, so a swipe back is not held by the build.
    const stop = events.addListener?.('transitionStart', (e) => {
      if (e?.data?.closing) { done = true; clearTimeout(fallback); if (beat) clearTimeout(beat); return; }
      if (!beat) beat = setTimeout(build, REST_AFTER_MS);
    });
    return () => { done = true; clearTimeout(fallback); if (beat) clearTimeout(beat); stop?.(); };
  }, [navigation, built]);
  return built;
}

function QuestionDetail() {
  useSimTrace('Thread');
  const styles = useThemedStyles(styleDefinitions);
  // `at`: a reply to open the thread at (a reported one, from Reports): scrolled to once the thread is in, and lit up.
  // An alert about a reply this phone did not have yet opens it there too, once that reply has come in (useAskedAt).
  const { id: idParam, at: atParam } = useLocalSearchParams<{ id: string; at?: string }>();
  const id = routeId(idParam);
  const { questions, answers, users, saved, currentUserId, currentUser, actions, isGuest, pinnedQuestion } = useApp();
  const { at, looking, asked, missing } = useAskedAt(pageKey(toThread(String(id))), atParam, (look, late) => findSaid(repliesIn({ answers }, String(id)), look, users, late), [answers, users], (look) => canMiss(look, users));
  const view = actions.recordView;
  // The view is counted once the page has slid in (with taps that answer sooner: pressV2's TAP_FAST, admins
  // first): counted in the tap, the whole app redrew for it just as the slide began, and the Simulator showed
  // the slide stand still for 190-205 ms (Nov 3). Nothing on this page shows the count.
  const viewLater = useTapFast();
  const arrived = useArrived(viewLater);
  useEffect(() => {
    if (!arrived) return;
    if (!viewLater) { view('question', String(id)); return; }
    // A beat after it has landed, so the redraw is not in the slide's last frames; counted even if you leave first.
    setTimeout(() => view('question', String(id)), VIEW_AFTER_MS);
  }, [view, id, arrived]); // eslint-disable-line react-hooks/exhaustive-deps
  // The app arrives with each thread's newest replies; opening one brings them all.
  const loadThread = actions.loadThread;
  const { ready } = useApp();
  const [looked, setLooked] = useState(false);
  // It could not be asked for (offline): said as that, with Try again, never as a thread that is gone.
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // Already open when the alert about a new reply was tapped: its replies are asked for again, for that one.
  const askedFirst = useRef(asked);
  useEffect(() => { if (asked !== askedFirst.current) { askedFirst.current = asked; setTries((n) => n + 1); } }, [asked]);
  // With taps that answer sooner, they are asked for at once but put in once the page has landed: put in as the server
  // answered, every page in the app redrew for them, often right as the slide began (Nov 4). Leaving first puts them in too.
  // Not on the website, which has no slide to wait for: there they go in as they come, as before.
  const landed = useRef<{ promise: Promise<void>; done: () => void } | null>(null);
  if (!landed.current) { let done!: () => void; const promise = new Promise<void>((r) => { done = r; }); landed.current = { promise, done }; }
  useEffect(() => { if (arrived) landed.current?.done(); }, [arrived]);
  useEffect(() => () => landed.current?.done(), []);
  useEffect(() => { if (ready) void loadThread(String(id), viewLater && Platform.OS !== 'web' ? landed.current?.promise : undefined).then(() => false, () => true).then((bad) => { setFailed(bad); setLooked(true); }); }, [loadThread, id, ready, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  // Taps that answer sooner: the first draw carries the question and the replies a screen can hold (FIRST_REPLIES), the rest
  // come as the page slides in. Not when it opens at a reply (`at`), which may be further down.
  // Not on the website: it has no native slide to build behind, so the page is built whole there, as before.
  const restBuilt = useRestBuilt(tapFastOn() && !at && !looking && Platform.OS !== 'web');
  const screenHeight = useWindowDimensions().height;
  const firstReplies = firstRepliesFor(screenHeight);
  const jump = useJumpTo(at, looked);
  // The order the replies were put in (most votes first), kept while you read: a vote never moves a
  // reply under your thumb, as on Reddit. Worked out again when the thread has loaded and on a
  // pull to refresh; a reply new since then goes at the end (Oct 22 sweep, item 9).
  const [orderRound, setOrderRound] = useState(0);
  const replyOrder = useRef<{ key: string; rank: Map<string, number> } | null>(null);
  // The reply box at the end of threads (inspo/replybox, off unless switched on): its words are kept while the app runs,
  // so leaving the thread and coming back finds them in the box again.
  const endBox = useReplyBoxLook();
  // Words that failed once this page had been left wait here for its box to open again (keptWords).
  const kept = `thread:${String(id)}`;
  const here = useRef(true);
  const [draft, setDraft] = useState(() => (endBox && currentUserId ? replyDraftFor(currentUserId, String(id)) || (wordsFor(currentUserId, kept)?.text ?? '') : ''));
  useEffect(() => {
    if (!endBox || !currentUserId) return;
    keepReplyDraft(currentUserId, String(id), draft);
    if (draft.trim()) dropWords(kept);
  }, [endBox, currentUserId, id, draft, kept]);
  const [media, setMedia] = useState<ReplyAttachment | null>(null);
  const [replying, setReplying] = useState(false);
  // Words that came back get a box of their own, built new: the one they were sent from may still be folding shut.
  const [cameBack, setCameBack] = useState(0);
  const replyInput = useRef<TextInput>(null);
  // The whole reply box (its words, attachment and Cancel / Send), which is what is brought above the keyboard.
  const replyBox = useRef<View>(null);
  const reveal = useRevealOnFocus();
  // A browser focuses the box as it first appears, before its onFocus is listened to, so the web brings it into view here
  // (as ThreadReplies does): on a phone it opened half under the tab bar.
  useEffect(() => { if (replying && Platform.OS === 'web') reveal(replyBox.current); }, [replying]); // eslint-disable-line react-hooks/exhaustive-deps
  const tag = useMentionDraft(draft, setDraft, replyInput);
  // Its bookmark, the same as on its card in a list, drawn from the tap itself (useAhead). It could only be saved from there.
  const { shown: savedNow, send: sendSave } = useAhead(`sq:${id}`, saved.questionIds.includes(String(id)));
  // What is in the reply box now, for words sent and then refused (see submit).
  const latest = useRef({ draft, media });
  latest.current = { draft, media };
  // Left with words still in the box under the thread: they wait there, as the end box's and a comment's do (sweep Dec 30).
  // (Only once it had some: opened and left empty, it lets nothing go that had come back meanwhile. They are kept for whoever wrote them.)
  const box = useRef({ written: false, writer: currentUserId });
  if (!endBox && replying && draft.trim() && !box.current.written) box.current = { written: true, writer: currentUserId };
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      if (!box.current.written) return;
      dropWords(kept);
      keepWords(box.current.writer, kept, { text: latest.current.draft });
    };
  }, [kept]);

  const found = questions.find((q) => q.id === id);
  // Deleting your thread from here: the page leaves as it was, its replies and all, rather than flashing "This thread
  // is gone" on the way out (as a deleted coach question's page does).
  const shown = useRef<{ question: Question; answers: Answer[] } | null>(null);
  const leaving = useRef(false);
  if (found && !leaving.current) shown.current = { question: found, answers };
  const question = found ?? (leaving.current ? shown.current?.question : undefined);
  const replies = found || !shown.current ? answers : shown.current.answers;
  const asker = users.find((u) => u.id === question?.authorId);
  // Admins: only a thread by someone known to be an adult can be the Question of the week (teen rules;
  // the server says, as it alone knows ages). The pin shows only then, or to take off a pin already there.
  const canPin = actions.canPinQuestion;
  const isAdmin = !!currentUser?.isAdmin;
  const [pinnable, setPinnable] = useState(false);
  // The "⋯" menu at the top (Oct 29, owner: the row of icons was "super super confusing"): Share stays out, the rest is in here.
  const [menuOpen, setMenuOpen] = useState(false);
  // The menu clears Android's navigation bar, and a message meanwhile shows as the phone's own alert (modalSheet).
  const menuBottom = useModalSheetBottom(menuOpen, spacing.xxl);
  useEffect(() => {
    if (!isAdmin || !question || question.removed) { setPinnable(false); return undefined; }
    // Taps that answer sooner: asked once the page has landed (the answer only changes the "⋯" menu, and it redrew the page mid-slide).
    if (viewLater && !arrived) return undefined;
    let on = true;
    void canPin(question.id).then((ok) => { if (on) setPinnable(ok); });
    return () => { on = false; };
  }, [isAdmin, question?.id, question?.removed, canPin, arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!question) {
    return (
      <Screen title="Thread" compactTitle onBack={backFromThread}>
        {looked && failed ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this thread" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setLooked(false); setFailed(false); setTries((n) => n + 1); } }} />
          : looked ? <EmptyState icon="alert-circle-outline" title="This thread is gone" body="Whoever started it may have deleted it." action={{ label: 'See Discussions', onPress: () => openDiscussions() }} /> : <ThreadSkeleton />}
      </Screen>
    );
  }

  // Opened at a reply that isn't in it, now that all of them are read: said (a row about it opened the thread and said
  // nothing, sweep Dec 29), in words that are true of one that was deleted and of one that isn't yours to see anymore.
  // Never to a visitor, who isn't shown every reply (sweep Dec 30).
  const replyNotHere = looked && !failed && !isGuest && (at ? !answers.some((a) => a.id === at) : missing);
  const meta = topicMeta(question.topic);
  // The topic's colour on this court, with words that read on it (a fixed dark ink fell short of 4.5:1 on the darker topics).
  const tint = topicTint(question.topic);
  // One hidden by your Hidden words (migration 117) shows only to whoever wrote it;
  // you find it under "Hidden replies" at the end, as the asker.
  const hidden = hiddenAnswersOn(replies, question.id, currentUserId, question.authorId);
  const listed = question.answerIds
    .map((aid) => replies.find((a) => a.id === aid))
    .filter((a): a is Answer => Boolean(a) && shownInList(a!, a!.authorId, currentUserId));
  // Most votes first. No "accepted" answer pinned on top any more (Oct 12, owner: "I don't think this
  // feature is needed" / "Takes away from engagement"): a thread never reads as closed.
  const orderKey = `${question.id}|${looked}|${orderRound}`;
  if (replyOrder.current?.key !== orderKey) {
    replyOrder.current = { key: orderKey, rank: new Map([...listed].sort((a, b) => b.votes - a.votes).map((a, i) => [a.id, i])) };
  }
  const rank = replyOrder.current.rank;
  const placeOf = (a: Answer) => rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
  const thread = listed.sort((a, b) => placeOf(a) - placeOf(b) || b.votes - a.votes);
  // The replies drawn now (the first screen's, until the rest are built: taps that answer sooner), and which of them keep
  // their photos back until then (only ones surely below the first screen).
  const topReplies = thread.filter(answer => !answer.parentAnswerId || !thread.some(parent => parent.id === answer.parentAnswerId));
  const shownReplies = restBuilt ? topReplies : topReplies.slice(0, firstReplies);
  const photoLater = restBuilt ? [] : belowFirstScreen(shownReplies, thread, screenHeight);


  // Taken down by an admin (migration 108): only its author and admins can open it, and nobody can reply.
  const removed = question.removed;
  // Admins: take the thread down (the reason is picked on the next page), or put it back.
  const moderate = currentUser?.isAdmin ? () => {
    haptics.tap();
    if (removed) {
      confirmAfterMenu({ title: 'Restore this thread?', message: 'Everyone who could see it before sees it again, with its replies.', confirmLabel: 'Restore', onConfirm: () => { void actions.restoreContent('question', question.id); } });
    } else {
      // Once the menu has gone: a page opened while it is still fading can fail to appear on a phone.
      afterMenu(() => router.push({ pathname: '/take-down', params: { kind: 'question', id: question.id } }));
    }
  } : undefined;
  // Admins: pin this thread as the Question of the week (Oct 20 sweep, R5), at the top of Discussions
  // for everyone for 7 days; pinning it takes the last one off. Or take this one's pin off.
  const pinnedNow = !!pinnedQuestion && pinnedQuestion.id === question.id && Date.now() - Date.parse(pinnedQuestion.pinnedAt) < QUESTION_OF_WEEK_MS;
  const pin = isAdmin && !removed && (pinnable || pinnedNow) ? () => {
    haptics.tap();
    if (pinnedNow) {
      confirmAfterMenu({ title: 'Unpin the Question of the week?', message: 'It goes back to being an ordinary thread in Discussions.', confirmLabel: 'Unpin', onConfirm: () => {
        void actions.pinQuestionOfWeek(null).then((ok) => showToast(ok ? { title: 'Unpinned', icon: 'pin-outline' } : { title: 'Couldn’t unpin it', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' }));
      } });
    } else {
      confirmAfterMenu({ title: 'Pin as Question of the week?', message: 'It shows at the top of Discussions for everyone for 7 days, marked This week. The last one comes off.', confirmLabel: 'Pin', onConfirm: () => {
        void actions.pinQuestionOfWeek(question.id).then((ok) => showToast(ok ? { title: 'Pinned as Question of the week', icon: 'pin' } : { title: 'Couldn’t pin it', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' }));
      } });
    }
  } : undefined;
  // Someone else's thread can be reported from the "⋯" menu at the top (App Review 1.2, Oct 5).
  // It leaves your screens at once, so the page goes back.
  // A guest can report too (guest mode, Oct 17): by signing in, or by email to support.
  const theirs = (!!currentUserId || isGuest) && question.authorId !== currentUserId;
  const report = isGuest ? () => afterMenu(() => openJoinSheet('report this', { report: `question:${question.id}` })) : () => confirmReport('thread', () => {
    const asker = users.find((u) => u.id === question.authorId);
    afterReport(actions.reportUser(question.authorId, `question:${question.id}`), asker, actions);
    // Opened first (a link, an alert: nothing to go back to): to Discussions, where it is (Discover's on the iPhone,
    // the Feed's on the website), as the back arrow.
    if (DISCUSSIONS_IN_FEED) backFromThread();
    else goBack('/discuss');
  }, true);
  const edit = question.authorId === currentUserId && !removed ? () => afterMenu(() => router.push({ pathname: '/edit-post', params: { id: question.id, kind: 'question' } })) : undefined;
  // Your own thread can be deleted, its replies with it (Dec 15, fix 8), asked once the way a post's Delete asks. The
  // server lets only its author (migration 8, "delete your own thread"); its replies, poll and pin go with it.
  const mine = !!currentUserId && question.authorId === currentUserId;
  const askToDelete = () => confirmAfterMenu({
    title: 'Delete thread?',
    message: 'Its replies go with it. This can’t be undone.',
    confirmLabel: 'Delete',
    destructive: true,
    onConfirm: () => {
      leaving.current = true;
      actions.deleteQuestion(question.id);
      backFromThread();
    },
  });
  // The menu's rows, in this order, only those that apply: Edit and Delete thread (yours), the Question of the week pin
  // and Take down (admins), Report (someone else's). With none, there is no "⋯" at all, only Share.
  type MenuRow = { key: string; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; spoken: string; danger?: boolean; onPress: () => void };
  const menu: MenuRow[] = [
    edit ? { key: 'edit', icon: 'pencil-outline', label: 'Edit', spoken: 'Edit this thread', onPress: edit } : null,
    mine ? { key: 'delete', icon: 'trash-outline', label: 'Delete thread', spoken: 'Delete this thread', danger: true, onPress: askToDelete } : null,
    pin ? { key: 'pin', icon: pinnedNow ? 'pin' : 'pin-outline', label: pinnedNow ? 'Unpin Question of the week' : 'Pin as Question of the week', spoken: pinnedNow ? 'Unpin the Question of the week' : 'Pin as Question of the week', onPress: pin } : null,
    moderate ? { key: 'moderate', icon: removed ? 'eye-outline' : 'eye-off-outline', label: removed ? 'Restore' : 'Take down', spoken: removed ? 'Restore this thread' : 'Take down this thread', danger: !removed, onPress: moderate } : null,
    theirs && !removed ? { key: 'report', icon: 'flag-outline', label: 'Report', spoken: 'Report this thread', onPress: report } : null,
  ].filter((row): row is MenuRow => !!row);

  // `fromEnd`: sent from the reply box at the end of the thread (inspo/replybox), where refused words come back.
  const submit = (fromEnd = false) => {
    const text = draft.trim();
    if (!text && !media) return;
    const attached = media;
    dropWords(kept);
    // Refused for its words (migration 117): the toast says why, and the reply
    // box opens again with what you wrote (and its photo or clip), unless
    // you have started another reply since.
    void actions.addAnswer(question.id, text, undefined, attached ?? undefined).then((result) => {
      if (result && !here.current) { keepWords(currentUserId, kept, { text }); return; }
      // Not saved at all ('failed', offline say) gets the words back the same way.
      if (!result || latest.current.draft.trim() || latest.current.media) return;
      setDraft(text);
      setMedia(attached);
      if (!fromEnd) { setCameBack((n) => n + 1); setReplying(true); }
    });
    setDraft('');
    setMedia(null);
    setReplying(false);
  };

  return (
    // Swiped back: Discussions, where it is (Community's, Discover's on the iPhone with DISCOVER, or the website's Feed's), its picture sliding in.
    <SwipeSurface onSwipe={direction=>{if(direction===-1) openDiscussions(true);}} renderPreview={direction=>direction===-1 ? (DISCOVER ? <DiscoverTab previewSection="discussions"/> : DISCUSSIONS_IN_FEED ? <TabFocus active={false}><DiscoverTab previewSection="discussions"/></TabFocus> : <Discuss previewSection="discussions"/>) : null} warm={-1}><Screen title="Thread" compactTitle onBack={backFromThread} scrollRef={jump.scrollRef} onRefresh={isDesktopBrowser() ? undefined : () => loadThread(String(id)).finally(() => setOrderRound((n) => n + 1))} right={removed && !menu.length ? undefined : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>{removed ? null : <Press reach={false} accessibilityRole="button" accessibilityLabel="Share this thread" hitSlop={10} onPress={() => router.push(`/share?kind=question&id=${question.id}`)}><WebHitLayer slop={10} /><Ionicons name="arrow-redo-outline" size={23} color={colors.text} /></Press>}{removed || !currentUserId || isGuest ? null : <Press reach={false} accessibilityRole="button" accessibilityLabel={savedNow ? 'Remove from saved' : 'Save this thread'} hitSlop={10} onPress={() => sendSave((on) => !on, () => actions.toggleSaveQuestion(question.id))}><WebHitLayer slop={10} /><SaveMark saved={savedNow} size={23} color={savedNow ? colors.brand : colors.text} /></Press>}{menu.length ? <Pressable accessibilityRole="button" accessibilityLabel="More options" hitSlop={10} onPress={() => setMenuOpen(true)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}><WebHitLayer slop={10} /><Ionicons name="ellipsis-horizontal" size={24} color={colors.text} /></Pressable> : null}</View>}>
      {replyNotHere ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.notHere}>This reply isn’t here anymore.</Text> : null}
      <Card style={styles.questionCard}>
        {removed ? <RemovedNote removed={removed} align="start" item={{ kind: 'question', id: question.id, authorId: question.authorId }} /> : null}
        {/* Who asked, up top and at full size — the way a reply shows its author. */}
        <View style={styles.askerRow}>
          <Press accessibilityRole="link" accessibilityLabel={asker ? `Open ${asker.name}'s profile` : undefined} onPress={() => asker && openPlayer(asker.id, currentUserId)} style={styles.asker}>
            <Avatar name={asker?.name ?? '?'} seed={asker?.avatarSeed ?? question.authorId} uri={asker?.avatarUrl} size={32} />
            <View style={{ flex: 1 }}>
              <View style={styles.askerNameLine}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.askerName, styles.shrink]} numberOfLines={1}>{asker ? shownName(asker) : 'Unknown'}</Text><OfficialCheck userId={asker?.id} size={13} /></View>
              {/* The name above is the only name: no @handle here (Dec 15, real names everywhere). */}
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.time}>{relativeTime(question.createdAt)}{question.editedAt ? ' · Edited' : ''}</Text>
            </View>
          </Press>
          {/* The hand-made look (Oct 24): the topic a muted word, not a filled chip; still a tap to its threads. */}
          {LESS_AI_DISCUSS ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${meta.label} threads`} hitSlop={10} onPress={() => openTopic(question.topic)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
              <WebHitLayer slop={10} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.time}>{meta.label}</Text>
            </Pressable>
          ) : <Chip label={meta.label} selected tint={tint} ink={inkOn(tint)} small onPress={() => openTopic(question.topic)} />}
        </View>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{question.title}</Text>
        <RichText style={styles.body}>{question.body}</RichText>
        {/* The thread's own photo or video (migration 255): shown as a reply's is, tap for full screen or to play. */}
        {question.media ? <ReplyMediaView media={question.media} of="thread" /> : null}
        {question.poll ? <PollView question={question} /> : null}
        <View style={styles.tagRow}>
          {question.tags.map((tag) => (LESS_AI_DISCUSS ? (
            <Pressable key={tag} accessibilityRole="link" accessibilityLabel={`#${tag}`} hitSlop={TAG_SLOP} onPress={() => router.push({pathname:"/search",params:{q:`#${tag}`}})} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
              <WebHitLayer slop={TAG_SLOP} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.time}>#{tag}</Text>
            </Pressable>
          ) : (
            <Chip key={tag} label={`#${tag}`} onPress={() => router.push({pathname:"/search",params:{q:`#${tag}`}})} small />
          )))}
        </View>
        {question.source ? (
          <Press
            accessibilityRole="link"
            accessibilityLabel={`Read the original on ${question.source.label}`}
            onPress={() => { if (/^https?:\/\//i.test(question.source!.url)) Linking.openURL(question.source!.url); }}
            style={styles.sourceRow}
          >
            <Ionicons name={question.source.name === 'reddit' ? 'logo-reddit' : 'globe-outline'} size={16} color={colors.brand} />
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.sourceText}>
              From {question.source.label} · by {question.source.author} · {question.source.replies} replies there
            </Text>
            <Ionicons name="open-outline" size={15} color={colors.brand} />
          </Press>
        ) : null}
        <View style={styles.voteRow}>
          <VoteControls item={question} userId={currentUserId} onVote={direction => actions.voteQuestion(question.id, direction)} />
          {/* The same Reply button a reply has; it opens the line to type on right here. None on a removed thread. */}
          {removed ? null : <Press reach={false} accessibilityRole="button" accessibilityLabel="Reply to this thread" hitSlop={buttonShape.smallSlop} onPress={() => { if (isGuest) { openJoinSheet('reply', { who: users.find(u => u.id === question.authorId)?.name }); return; } if (!draft.trim() && !media) setDraft((now) => wordsFor(currentUserId, kept)?.text ?? now); setReplying(true); setTimeout(() => replyInput.current?.focus(), 50); }} style={styles.replyButton}>
            <WebHitLayer slop={buttonShape.smallSlop} />
            <Ionicons name="chatbubble-outline" size={16} color={colors.textMuted}/>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.replyLabel}>Reply</Text>
          </Press>}
        </View>
        {/* The reply box unfolds under the Reply button and folds away on Cancel or Send, so the
            replies below glide rather than jump (Oct 22 sweep, item 9). */}
        <Fold key={cameBack} appear={cameBack > 0} open={replying && !removed} gap={spacing.md}>
          <View style={{ gap: 8 }}>
          <MentionSuggestions candidates={tag.rows} onPick={tag.pick} maxHeight={176} />
          <View ref={replyBox} collapsable={false} style={styles.composer}>
            <TextInput maxFontSizeMultiplier={TextScale.BODY} ref={replyInput} autoFocus keyboardType={Platform.OS === 'ios' ? 'twitter' : undefined} onFocus={() => reveal(replyBox.current ?? replyInput.current)} accessibilityLabel="Reply to this thread" placeholder="Add your reply… (@ to tag)" placeholderTextColor={colors.textFaint} multiline maxLength={10000} value={draft} onChangeText={setDraft} onSelectionChange={tag.onSelectionChange} style={styles.replyInput}
              // Enter sends on a computer; a phone's return is a new line, in its browser too.
              blurOnSubmit={isDesktopBrowser() ? true : undefined}
              onSubmitEditing={isDesktopBrowser() ? () => submit() : undefined} />
            {media ? <AttachedPreview media={media} onRemove={() => setMedia(null)} /> : null}
            <View style={styles.inlineActions}>
              <AttachButton onPick={setMedia} />
              <View style={{ flex: 1 }} />
              <Pressable accessibilityRole="button" onPress={() => cancelReply(!!draft.trim() || !!media, () => { setReplying(false); setDraft(''); setMedia(null); dropWords(kept); })} hitSlop={8} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.cancel}>Cancel</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Post reply" disabled={!draft.trim() && !media} onPress={() => submit()} hitSlop={5} style={({ pressed }) => [styles.send, !draft.trim() && !media && styles.sendOff, pressed && { transform: [{ scale: PRESS_SHRINK }] }]}>
                <Ionicons name="arrow-up" size={18} color={draft.trim() || media ? colors.brandInk : colors.textFaint} />
              </Pressable>
            </View>
          </View>
          </View>
        </Fold>
      </Card>
      {/* The thread and its replies are two sections of one page: a dotted break between them (DESIGN, the Dotted Break Rule). */}
      <DottedRule />

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionTitle}>Replies</Text>
          {thread.length > 0 ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.sectionCount}>{thread.length}</Text> : null}
        </View>

        {/* Only hidden replies so far: "Hidden replies" below says so, not "No answers yet". */}
        {thread.length === 0 && !hidden.length ? (
          question.source ? (
            <EmptyState
              icon="chatbubble-ellipses-outline"
              title={`${question.source.replies} ${question.source.replies === 1 ? 'reply' : 'replies'} on ${question.source.label}`}
              body={LESS_AI_DISCUSS ? undefined : 'Those stay on the original site. Be the first to answer it here.'}
            />
          ) : (
            <EmptyState
              icon="chatbubble-ellipses-outline"
              title="No answers yet"
              // Your own thread: the asker is told what happens next, not asked to answer it.
              body={LESS_AI_DISCUSS ? undefined : question.authorId === currentUserId
                ? 'We’ll let you know when a player or coach answers.'
                : 'Know this one? A specific answer beats three vague ones.'}
            />
          )
        ) : null}

        <JumpProvider value={jump.ctx}>
          <ThreadReplyList shownReplies={shownReplies} thread={thread} askerId={question.authorId} closed={!!removed} restBuilt={restBuilt} photoLater={photoLater} />
        </JumpProvider>

        {restBuilt ? (
          <HiddenComments count={hidden.length} noun="replies">
            {hidden.map((a) => <HiddenReplyRow key={a.id} authorId={a.authorId} body={a.body} createdAt={a.createdAt} onUnhide={() => actions.unhideByWords('answer', a.id)} />)}
          </HiddenComments>
        ) : null}

        {/* The reply box at the end of the thread (inspo/replybox), once every reply is drawn; while the box under the
            question is open, that one holds the words (this one folds away meanwhile). None on a thread taken down. */}
        {endBox && restBuilt && !removed ? (
          <EndReplyBox
            shown={!replying}
            me={isGuest || !currentUser ? null : { name: currentUser.name, seed: currentUser.avatarSeed, uri: currentUser.avatarUrl }}
            placeholder={asker && asker.id !== currentUserId ? `Reply to ${asker.name}` : 'Add your reply… (@ to tag)'}
            label={asker && asker.id !== currentUserId ? `Reply to ${asker.name}` : 'Add your reply'}
            draft={draft}
            setDraft={setDraft}
            media={media}
            setMedia={setMedia}
            onSend={() => submit(true)}
            onGuest={() => openJoinSheet('reply', { who: asker?.name })}
            afterReply={shownReplies.length > 0 && !hidden.length}
          />
        ) : null}

      </View>

      {/* The thread's menu, the same sheet a profile's and a coach question's "⋯" opens. */}
      <RisingSheet visible={menuOpen} onClose={() => setMenuOpen(false)} closeLabel="Close menu" pullWhole sheetStyle={[styles.sheet, { paddingBottom: menuBottom }]}>
        <SheetGrabber style={styles.grabber} />
        {menu.map((row) => (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={row.spoken}
            onPress={() => { setMenuOpen(false); row.onPress(); }}
            style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.surfaceAlt }]}
          >
            <Ionicons name={row.icon} size={21} color={row.danger ? colors.danger : row.key === 'pin' && pinnedNow ? colors.brand : colors.text} />
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.menuLabel, row.danger && { color: colors.danger }]}>{row.label}</Text>
          </Pressable>
        ))}
      </RisingSheet>
    </Screen></SwipeSurface>
  );
}

/**
 * The thread's replies, drawn again only when they (or how they are drawn) change: a letter typed in the reply box
 * used to redraw every reply, so typing fell behind in a long thread (sweep Dec 15, round 4: 42 ms a letter at 40
 * replies). The lists are rebuilt on each draw of the page, so they are compared reply by reply.
 */
const sameItems = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const ThreadReplyList = React.memo(function ThreadReplyList({ shownReplies, thread, askerId, closed, restBuilt, photoLater }: {
  shownReplies: Answer[]; thread: Answer[]; askerId: string; closed: boolean; restBuilt: boolean; photoLater: boolean[];
}) {
  return (
    <>
      {shownReplies.map((answer, k) => (
        <MediaLaterContext.Provider key={answer.id} value={!restBuilt && photoLater[k]}>
          <ThreadReply answer={answer} thread={thread} askerId={askerId} closed={closed} />
        </MediaLaterContext.Provider>
      ))}
    </>
  );
}, (a, b) => a.askerId === b.askerId && a.closed === b.closed && a.restBuilt === b.restBuilt
  && sameItems(a.shownReplies, b.shownReplies) && sameItems(a.thread, b.thread) && sameItems(a.photoLater, b.photoLater));

const styleDefinitions = StyleSheet.create({
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.sm,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.md },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
  menuLabel: { ...typography.body, color: colors.text },
  questionCard: { gap: spacing.md, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', paddingHorizontal: 0, paddingBottom: 0 },
  askerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  replyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt },
  // A soft rounded box to write in, the way messaging apps do it.
  composer: { gap: 6, paddingTop: 12, paddingBottom: 8, paddingHorizontal: 14, borderRadius: corner(20), backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  // No browser focus ring either: the cursor is the only sign the box is live.
  replyInput: { minHeight: 44, paddingVertical: 0, color: colors.text, fontSize: 16, lineHeight: 22, textAlignVertical: 'top', ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  inlineActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16 },
  cancel: { ...typography.smallStrong, color: colors.textMuted },
  replyLabel: { ...typography.smallStrong, color: colors.textMuted },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand },
  sendOff: { backgroundColor: colors.border },
  asker: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  askerName: { ...typography.smallStrong, color: colors.text, fontSize: 14 },
  askerNameLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  time: { ...typography.small, color: colors.textFaint },
  notHere: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  title: { ...typography.title, color: colors.text, lineHeight: 28 },
  body: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  voteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.bgElevated },
  sourceText: { ...typography.small, color: colors.textMuted, flex: 1, lineHeight: 19 },
  section: { gap: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  sectionTitle: { ...typography.heading, color: colors.text },
  sectionCount: { ...typography.bodyStrong, color: colors.textFaint },
});

// A link shared outside the app opens here for anyone; signed out, it shows the public look (see SharedPage).
export default publicRoute('question', QuestionDetail);
