import { useThemedStyles } from '@/theme/ThemeProvider';
import { Press } from '@/components/Press';
import { PlayerName } from '@/components/PlayerName';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { RisingSheet, SheetGrabber } from '@/components/RisingSheet';
import { MenuSheet } from '@/components/MenuSheet';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { Easing, FadeIn, FadeOut, LayoutAnimationConfig } from 'react-native-reanimated';
import { GlideHeight } from '@/components/ui/GlideHeight';

import { MediaPlaceholder } from '@/components/MediaPlaceholder';
import { ClipVideo } from '@/components/ClipVideo';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Tappable } from '@/components/Tappable';
import { Avatar, Button, Chip, EmptyState, Field, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { JumpFlash, useJumpTo } from '@/components/JumpTo';
import { relativeTime } from '@/lib/format';
import { afterMenu, confirm, confirmAfterMenu, confirmReport } from '@/lib/confirm';
import { RemovedNote } from '@/features/moderation/RemovedNote';
import { HiddenComments, HiddenReplyRow } from '@/components/HiddenComments';
import { hiddenCoachRepliesOn, shownInList } from '@/features/hiddenWords/hiddenWords';
import { coachQuestionAskedHere, keepCoachAnswer, peekCoachAnswer, peekUnsentCoachQuestion } from '@/features/coaching/unsentQuestion';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { afterReport } from '@/features/moderation/reportThanks';
import { useAskedAt } from '@/features/notifications/lookFor';
import { canMiss, coachRepliesTo, findSaid, pageKey, toCoachQuestion } from '@/features/notifications/whereTo';
import { useStillLoading } from '@/lib/useStillLoading';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { RichText } from '@/components/RichText';
import { useApp } from '@/store/AppContext';
import type { CoachQuestion, CoachReply } from '@/data/types';
import { SPECIALTY_LABEL } from '@/features/coaching/bookings';
import { buttonShape, colors, radius, spacing, typography, font } from '@/theme';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { useAnswerSeen } from '@/features/coaching/coachesFirst/seen';
import { withWebReach } from '@/components/WebHitSlop';
import { shownName } from '@/features/people/shownName';

/**
 * One Ask-a-Coach thread: the player's question and every coach reply. An
 * admin also gets "Take down" (or "Restore") in the "…" menu, and on a hold
 * of a coach's reply; a removed one says so to its author (migration 108).
 * A coach's own reply has its own "…": Delete reply (migration 247).
 */
export default function CoachQuestionDetail() {
  const styles = useThemedStyles(styleDefinitions);
  // `at`: a coach's reply to open the page at (a reported one, from Reports): scrolled to and lit up. An alert about an
  // answer this phone did not have yet opens it there too, once that answer has come in (useAskedAt).
  const { id, at: atParam } = useLocalSearchParams<{ id: string; at?: string }>();
  const { coachQuestions, coachReplies, users, coaches, currentUser, currentUserId, ready, remoteLoaded, error, actions } = useApp();
  const { at, asked, missing } = useAskedAt(pageKey(toCoachQuestion(String(id))), atParam, (look, late) => findSaid(coachRepliesTo({ coachReplies }, String(id)), look, users, late), [coachReplies, users], (look) => canMiss(look, users));
  // An answer left half-written here is still in the box (a coach's only).
  const [draft, setDraft] = useState(() => peekCoachAnswer(currentUserId, String(id)));
  const writeDraft = (text: string) => { keepCoachAnswer(currentUserId, String(id), text); setDraft(text); };
  const [menuOpen, setMenuOpen] = useState(false);
  // Your own reply's "…" menu: which reply it was opened on (kept while the sheet drops away).
  const [replyMenu, setReplyMenu] = useState<{ reply: CoachReply; open: boolean } | null>(null);
  // Yours, with an answer: opened now, so its green dot goes from the Coaching tab (coachesFirst).
  useAnswerSeen(String(id));
  // The menu clears Android's navigation bar, and a message meanwhile shows as the phone's own alert (modalSheet).
  const menuBottom = useModalSheetBottom(menuOpen, spacing.xxl);
  // A link opened cold waits for the data before saying the question is gone;
  // a load that failed stops the wait, so it never spins for ever.
  const stillLoading = useStillLoading() && !error;
  // The app arrives with the newest questions and the replies they had then: opening one asks for it and its
  // replies as they are now, and so does coming back to the app on it (an alert about an answer opens it here).
  // Asked again once the account and its data are in, for a page opened cold from a link.
  const loadCoachQuestion = actions.loadCoachQuestion;
  // It could not be asked for (offline): said as that, with Try again, never as a question that is gone.
  const [failed, setFailed] = useState(false);
  const askFor = useCallback(() => loadCoachQuestion(String(id)).then(() => setFailed(false), () => setFailed(true)), [loadCoachQuestion, id]);
  const round = `${currentUserId ?? ''}:${remoteLoaded ? 1 : 0}:${id}`;
  const [looked, setLooked] = useState('');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!ready) return undefined;
    let here = true;
    void askFor().then(() => { if (here) setLooked(round); });
    return () => { here = false; };
  }, [askFor, ready, round, tries]);
  // Already open when the alert about a new answer was tapped: its answers are asked for again, for that one.
  const askedFirst = useRef(asked);
  useEffect(() => { if (asked !== askedFirst.current) { askedFirst.current = asked; void askFor(); } }, [asked, askFor]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void askFor(); });
    return () => sub.remove();
  }, [askFor]);
  // The replies' order is worked out again after a pull to refresh (see `order` below).
  const [sorted, setSorted] = useState(0);
  const pull = useCallback(() => askFor().then(() => setSorted((n) => n + 1)), [askFor]);
  const refresh = isDesktopBrowser() ? undefined : pull;
  // Not held yet is not gone: it waits for that answer too.
  // (One posted from here was on the page before the server had it: nothing to wait for.)
  const loading = stillLoading || (looked !== round && !coachQuestionAskedHere(String(id)));
  // Opened at a reply that isn't in it, now that they are read: the page says so, as a thread's does.
  const replyNotHere = !stillLoading && looked === round && !failed && (at ? !coachReplies.some((r) => r.id === at) : missing);
  // What the page last showed, kept while it slides away after its own
  // delete, so it leaves as it was instead of flashing "gone" on the way out.
  const shown = useRef<{ question: CoachQuestion; replies: CoachReply[] } | null>(null);
  const leaving = useRef(false);
  // The most helpful reply first, worked out as the page opens (again once its own load is in) and after a pull to
  // refresh, then kept for the visit: a Helpful tap changes its count in place, and never moves another coach's reply
  // under the finger. A reply that comes in meanwhile goes after them.
  const order = useRef<{ key: string; ids: string[] } | null>(null);

  const found = coachQuestions.find((q) => q.id === id);
  const jump = useJumpTo(at, !!found);
  if (found) {
    // One hidden by the asker's Hidden words (migration 117) shows only to the coach who wrote it;
    // the asker finds it under "Hidden replies" at the end.
    const listed = found.replyIds
      .map((rid) => coachReplies.find((r) => r.id === rid))
      .filter((r): r is NonNullable<typeof r> => Boolean(r) && shownInList(r!, r!.coachUserId, currentUserId));
    const byHelpful = (a: CoachReply, b: CoachReply) => b.helpfulBy.length - a.helpfulBy.length;
    const key = `${sorted}:${looked === round ? 1 : 0}`;
    if (order.current?.key !== key) order.current = { key, ids: [...listed].sort(byHelpful).map((r) => r.id) };
    const place = new Map(order.current.ids.map((rid, i) => [rid, i]));
    shown.current = {
      question: found,
      replies: listed.sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || byHelpful(a, b)),
    };
  }
  const view = found || leaving.current ? shown.current : null;
  if (!view) {
    // Yours, just posted from here and already shown on this page: the save failed, so nobody deleted it. (Deleting or
    // reporting one keeps the page as it was on its way out, so it never gets here.) The message on top says why.
    const unposted = shown.current?.question.authorId === currentUserId && coachQuestionAskedHere(String(id));
    const kept = unposted && peekUnsentCoachQuestion(currentUserId)?.draft === false;
    return (
      <Screen title="Question" compactTitle onBack={() => goBack('/coaches')} onRefresh={refresh}>
        {loading
          ? <View style={styles.wait}><CourtSpinner size={28} /></View>
          : unposted
            // In place of this page, not over it: Back from there goes to where you asked from.
            ? <EmptyState icon="alert-circle-outline" title="Your question didn’t post" body={kept ? 'Your words are kept.' : undefined} action={kept ? { label: 'Ask again', onPress: () => router.replace('/ask-coach') } : undefined} />
          : failed
            ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this question" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setLooked(''); setTries((n) => n + 1); } }} />
          : <EmptyState icon="alert-circle-outline" title="This question is gone" body="Whoever asked it may have deleted it." action={wayOn.seeQuestions} />}
      </Screen>
    );
  }
  const { question, replies } = view;
  const hiddenReplies = hiddenCoachRepliesOn(coachReplies, question.id, currentUserId, question.authorId);

  const author = users.find((u) => u.id === question.authorId);
  const iAmCoach = Boolean(currentUser?.isCoach);
  const mine = question.authorId === currentUserId;
  const admin = Boolean(currentUser?.isAdmin);
  // Taken down by an admin: only its asker and admins can open it, and coaches can no longer answer.
  const removed = question.removed;
  const noAnswer = !replies.length && !hiddenReplies.length;
  // Marked answered, with an answer still here to read. When that answer has gone since (deleted by its coach, taken down, or
  // the coach's account is), the question waits again, and its asker can open it again: it said "Answered" over "No replies
  // yet" for good (sweep Dec 30).
  const answered = question.resolved && !noAnswer;
  const postAnswer = () => {
    const text = draft.trim();
    if (text.length < 20) return;
    // Refused for its words (migration 117), or not saved at all: the toast
    // says why, and your answer comes back into the box (if you haven't
    // started another since).
    void actions.replyToCoachQuestion(question.id, text).then((result) => {
      // (Left the page meanwhile: they are in the box when it opens again.)
      if ((result === 'blocked' || result === 'failed') && !peekCoachAnswer(currentUserId, String(id))) writeDraft(text);
    });
    writeDraft('');
  };
  const moderateQuestion = () => {
    if (removed) {
      confirmAfterMenu({ title: 'Restore this question?', message: 'Everyone sees it again, with its coach replies.', confirmLabel: 'Restore', onConfirm: () => { void actions.restoreContent('coach-question', question.id); } });
    } else {
      // Once the menu has gone: a page opened while it is still fading can fail to appear on a phone.
      afterMenu(() => router.push({ pathname: '/take-down', params: { kind: 'coach-question', id: question.id } }));
    }
  };
  // An admin's hold on a coach's reply.
  const moderateReply = (reply: CoachReply) => {
    haptics.tap();
    if (reply.removed) {
      confirm({ title: 'Restore this reply?', message: 'Everyone who could see it before sees it again.', confirmLabel: 'Restore', onConfirm: () => { void actions.restoreContent('coach-reply', reply.id); } });
    } else {
      // Straight to the page that asks which rule it breaks: it asks once more before anything happens.
      router.push({ pathname: '/take-down', params: { kind: 'coach-reply', id: reply.id } });
    }
  };

  // Asked once, from the menu, the way a post's Delete asks.
  const askToDelete = () => confirmAfterMenu({
    title: 'Delete this question?',
    message: 'Any coach answers go with it. This can’t be undone.',
    confirmLabel: 'Delete',
    destructive: true,
    onConfirm: () => {
      leaving.current = true;
      actions.deleteCoachQuestion(question.id);
      goBack('/coaches');
      showToast({ title: 'Question deleted', icon: 'trash-outline' });
    },
  });

  // Your own reply, asked once from its menu, the way a post's Delete asks (the owner, Dec 18: "Coach should be able
  // to take down their tips etc").
  const askToDeleteReply = (reply: CoachReply) => confirmAfterMenu({
    title: 'Delete your reply?',
    message: 'Its Helpful votes go with it. This can’t be undone.',
    confirmLabel: 'Delete',
    destructive: true,
    onConfirm: () => {
      actions.deleteCoachReply(reply.id);
      showToast({ title: 'Reply deleted', icon: 'trash-outline' });
    },
  });

  // Anyone else's question, and any coach's reply, can be reported (App Review 1.2, Oct 5).
  // Either leaves your screens at once; a reported question takes the page back with it.
  const signedIn = !!currentUserId;
  const reportQuestion = () => confirmReport('question', () => {
    leaving.current = true;
    const filed = actions.reportUser(question.authorId, `coach-question:${question.id}`);
    goBack('/coaches');
    const asker = users.find((u) => u.id === question.authorId);
    afterReport(filed, asker, actions);
  }, true);
  const reportReply = (reply: CoachReply) => confirmReport('reply', () => {
    const coach = users.find((u) => u.id === reply.coachUserId);
    afterReport(actions.reportUser(reply.coachUserId, `coach-reply:${reply.id}`), coach, actions);
  });

  return (
    <Screen
      title="Question"
      compactTitle
      onBack={() => goBack('/coaches')}
      scrollRef={jump.scrollRef}
      onRefresh={refresh}
      right={mine || signedIn ? (
        <Tappable accessibilityRole="button" accessibilityLabel="More options" onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.more}>
          <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
        </Tappable>
      ) : undefined}
    >
      {/* What is here on arrival just shows; a new answer fades in and the box below glides (Oct 22 sweep). */}
      <LayoutAnimationConfig skipEntering>
      {replyNotHere ? <Text accessibilityLiveRegion="polite" style={[styles.meta, { textAlign: 'center' }]}>This reply isn’t here anymore.</Text> : null}
      <View style={styles.head}>
        {removed ? <RemovedNote removed={removed} align="start" item={{ kind: 'coach-question', id: question.id, authorId: question.authorId }} /> : null}
        <View style={styles.authorRow}>
          {/* The asker's picture opens them, as their name does (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
          <FaceLink userId={question.authorId} name={author?.name}><Avatar name={author?.name ?? '?'} seed={author?.avatarSeed ?? question.id} size={38} /></FaceLink>
          <View style={{ flex: 1 }}>
            <PlayerName userId={author?.id} style={styles.authorName}>{author ? shownName(author) : 'Player'}</PlayerName>
            {/* The name above is the only name: no @handle here (Dec 15, real names everywhere). */}
            <PlayerName userId={author?.id} style={styles.meta}>
              {relativeTime(question.createdAt)}
            </PlayerName>
          </View>
          <Chip label={SPECIALTY_LABEL[question.specialty] ?? question.specialty} small />
        </View>

        <Text style={styles.title}>{question.title}</Text>
        <RichText style={styles.body}>{question.body}</RichText>

        {question.videoUrl ? (
          // The clip fills whatever holds it, so it has a place of its own under the words.
          <View style={styles.clip}><ClipVideo uri={question.videoUrl} /></View>
        ) : question.mediaLabel ? (
          <MediaPlaceholder label={question.mediaLabel} seed={question.id} />
        ) : null}

        {/* Taken down with no answer: it waits for nobody, as no coach can see it (it said "Waiting for a coach", sweep Dec 30). */}
        {removed && noAnswer ? null : <View style={styles.statusRow}>
          <Reanimated.View key={answered ? 'answered' : 'open'} entering={FADE} style={styles.statusRow}>
          {/* The tick once answered, the clock only while no coach has replied; "2 coach replies" needs neither. */}
          {answered || noAnswer ? (
            <Ionicons
              name={answered ? 'checkmark-circle' : 'time-outline'}
              size={16}
              color={answered ? colors.success : colors.textMuted}
            />
          ) : null}
          <Text style={styles.meta}>
            {answered
              ? 'Answered'
              : replies.length
                ? `${replies.length} coach ${replies.length === 1 ? 'reply' : 'replies'}`
                // Only a reply your Hidden words hid: a coach did reply, it is under Hidden replies.
                : hiddenReplies.length ? 'A coach replied' : 'Waiting for a coach'}
          </Text>
          </Reanimated.View>
          {question.authorId === currentUserId && (replies.length || question.resolved) ? (
            <Press reach={false} accessibilityRole="button" accessibilityLabel={question.resolved ? 'Reopen the question' : 'This answered it'} onPress={() => actions.resolveCoachQuestion(question.id)} hitSlop={8} style={{ marginLeft: 'auto' }}>
              {withWebReach(<Reanimated.Text key={question.resolved ? 'reopen' : 'resolve'} entering={FADE} style={[styles.meta, { color: colors.brand, ...font('600') }]}>{question.resolved ? 'Reopen' : 'This answered it'}</Reanimated.Text>, 8)}
            </Press>
          ) : null}
        </View>}
      </View>

      {removed && noAnswer ? null : <Reanimated.Text key={noAnswer ? 'none' : 'some'} entering={FADE} style={styles.sectionTitle}>
        {!noAnswer ? 'Coach replies' : question.resolved ? 'No replies' : 'No replies yet'}
      </Reanimated.Text>}

      {/* The replies change their real height (never a scale), so the answer box below glides
          when one arrives, and the box itself never trails behind a growing answer field. */}
      <GlideHeight>
      {replies.map((reply) => {
        const coachUser = users.find((u) => u.id === reply.coachUserId);
        const coach = coaches.find((c) => c.userId === reply.coachUserId);
        const helpful = Boolean(currentUserId && reply.helpfulBy.includes(currentUserId));
        const mark = jump.target(reply.id);
        return (
          <Reanimated.View key={reply.id} entering={FADE} style={styles.reply} ref={mark?.ref} onLayout={mark?.onLayout} collapsable={mark ? false : undefined}>
            {mark ? <JumpFlash lit={mark.lit} inset={8} /> : null}
            <View style={styles.replyHead}>
            <Press
              accessibilityRole="link"
              onPress={() => (coach ? router.push(`/coach/${coach.id}`) : undefined)}
              style={[styles.authorRow, styles.grow]}
            >
              {/* The row opens the coach's page; with no coach page on this phone, the picture opens their profile instead. */}
              <FaceLink userId={coach ? undefined : reply.coachUserId} name={coachUser?.name}><Avatar name={coachUser?.name ?? 'Coach'} seed={coachUser?.avatarSeed ?? reply.coachUserId} size={34} /></FaceLink>
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <PlayerName userId={coachUser?.id} style={styles.authorName}>{coachUser?.name ?? 'Coach'}</PlayerName>
                  <Ionicons name="shield-checkmark" size={14} color={colors.brand} />
                </View>
                <Text style={styles.meta}>
                  {coach?.credentials[0] ?? 'Verified coach'} · {relativeTime(reply.createdAt)}
                </Text>
              </View>
            </Press>
            {reply.coachUserId === currentUserId ? (
              <Tappable accessibilityRole="button" accessibilityLabel="Reply options" onPress={() => setReplyMenu({ reply, open: true })} hitSlop={10} style={styles.more}>
                <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
              </Tappable>
            ) : null}
            </View>

            {admin ? (
              <Pressable accessibilityHint={reply.removed ? 'Hold to restore it' : 'Hold to take it down'} onLongPress={() => moderateReply(reply)} delayLongPress={400}>
                <RichText style={styles.body}>{reply.body}</RichText>
              </Pressable>
            ) : <RichText style={styles.body}>{reply.body}</RichText>}
            {reply.removed ? <RemovedNote removed={reply.removed} quiet item={{ kind: 'coach-reply', id: reply.id, authorId: reply.coachUserId }} /> : null}

            <View style={styles.replyActions}>
              {reply.coachUserId === currentUserId ? (
                // Your own reply: its count, as words, never a button (Report is not offered on it either).
                <View accessible accessibilityLabel={`Helpful · ${reply.helpfulBy.length}`} style={styles.helpful}>
                  <Ionicons name="thumbs-up-outline" size={16} color={colors.textMuted} />
                  <Text style={styles.meta}>Helpful · {reply.helpfulBy.length}</Text>
                </View>
              ) : (
              <Press reach={false}
                accessibilityRole="button"
                accessibilityLabel={helpful ? 'Remove helpful' : 'Mark as helpful'}
                onPress={() => actions.toggleReplyHelpful(reply.id)}
                hitSlop={ACTION_REACH}
                style={styles.helpful}
              >
                {withWebReach(<>
                <Ionicons
                  name={helpful ? 'thumbs-up' : 'thumbs-up-outline'}
                  size={16}
                  color={helpful ? colors.brand : colors.textMuted}
                />
                <Text style={[styles.meta, helpful && { color: colors.brand }]}>
                  Helpful · {reply.helpfulBy.length}
                </Text>
                </>, ACTION_REACH)}
              </Press>
              )}
              {coach ? (
                <Press reach={false}
                  accessibilityRole="link"
                  onPress={() => router.push(`/coach/${coach.id}`)}
                  hitSlop={ACTION_REACH}
                  style={styles.helpful}
                >
                  {withWebReach(<>
                  <Ionicons name="person-circle-outline" size={16} color={colors.textMuted} />
                  <Text style={styles.meta}>Coach’s page</Text>
                  </>, ACTION_REACH)}
                </Press>
              ) : null}
              {signedIn && reply.coachUserId !== currentUserId ? (
                <Press reach={false} accessibilityRole="button" accessibilityLabel="Report this reply" onPress={() => reportReply(reply)} hitSlop={8} style={[styles.helpful, { marginLeft: 'auto' }]}>
                  {withWebReach(<>
                  <Ionicons name="flag-outline" size={15} color={colors.textMuted} />
                  <Text style={styles.meta}>Report</Text>
                  </>, 8)}
                </Press>
              ) : null}
            </View>
          </Reanimated.View>
        );
      })}

      {noAnswer && !removed ? (
        <Reanimated.Text exiting={FadeOut.duration(160)} style={styles.waiting}>
          {/* Only the asker is told when a coach replies; anyone else reading is not promised a notification. */}
          {question.resolved
            ? mine ? 'The answer you had isn’t here anymore. Tap Reopen if you still want one.' : 'The answer isn’t here anymore.'
            : mine ? 'Your question stays up until a coach answers. You’ll get an alert when one does.' : 'No coach has answered yet.'}
        </Reanimated.Text>
      ) : null}

      {hiddenReplies.length ? (
        <View style={styles.hiddenReplies}>
          <HiddenComments count={hiddenReplies.length} noun="replies">
            {hiddenReplies.map((r) => <HiddenReplyRow key={r.id} authorId={r.coachUserId} body={r.body} createdAt={r.createdAt} onUnhide={() => actions.unhideByWords('coach-reply', r.id)} />)}
          </HiddenComments>
        </View>
      ) : null}
      </GlideHeight>

      {/* A coach does not answer their own question (nor is pitched to apply on it). */}
      {removed || (iAmCoach && mine) ? null : iAmCoach ? (
        <View style={styles.composer}>
          <Field
            label="Your answer"
            value={draft}
            onChangeText={writeDraft}
            multiline
            onSubmitEditing={postAnswer}
          />
          <Button
            label="Post answer"
            onPress={postAnswer}
            disabled={draft.trim().length < 20}
            full
          />
          {/* Why the button is still grey, once there is something in the box. */}
          {draft.trim() && draft.trim().length < 20 ? <Text style={styles.short}>A little more, please: {20 - draft.trim().length} more {20 - draft.trim().length === 1 ? 'character' : 'characters'}.</Text> : null}
        </View>
      ) : (
        <Press
          accessibilityRole="link"
          onPress={() => router.push('/coach-apply?from=app')}
          style={styles.applyPrompt}
        >
          <Ionicons name="ribbon-outline" size={19} color={colors.brand} />
          <Text style={styles.applyText}>Are you a coach? Apply to answer questions like this.</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </Press>
      )}

      </LayoutAnimationConfig>

      {/* The question's menu, the same sheet a profile's "…" opens: Delete for the asker, Report for anyone else. */}
      <RisingSheet visible={menuOpen} onClose={() => setMenuOpen(false)} closeLabel="Close menu" pullWhole sheetStyle={[styles.sheet, { paddingBottom: menuBottom }]}>
          <SheetGrabber style={styles.grabber} />
          {mine ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => { setMenuOpen(false); askToDelete(); }}
              style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.surfaceAlt }]}
            >
              <Ionicons name="trash-outline" size={21} color={colors.danger} />
              <Text style={[styles.menuLabel, { color: colors.danger }]}>Delete question</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => { setMenuOpen(false); reportQuestion(); }}
              style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.surfaceAlt }]}
            >
              <Ionicons name="flag-outline" size={21} color={colors.danger} />
              <Text style={[styles.menuLabel, { color: colors.danger }]}>Report question</Text>
            </Pressable>
          )}
          {/* Admins only (the database refuses anyone else). */}
          {admin ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => { setMenuOpen(false); moderateQuestion(); }}
              style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.surfaceAlt }]}
            >
              <Ionicons name={removed ? 'eye-outline' : 'eye-off-outline'} size={21} color={removed ? colors.text : colors.danger} />
              <Text style={[styles.menuLabel, !removed && { color: colors.danger }]}>{removed ? 'Restore question' : 'Take down'}</Text>
            </Pressable>
          ) : null}
      </RisingSheet>

      {/* Your own reply's menu: the same sheet, with Delete reply. */}
      <MenuSheet
        visible={!!replyMenu?.open}
        onClose={() => setReplyMenu((m) => m && { ...m, open: false })}
        items={replyMenu ? [{ icon: 'trash-outline', label: 'Delete reply', danger: true, onPress: () => askToDeleteReply(replyMenu.reply) }] : []}
      />
    </Screen>
  );
}

/** A new answer or a changed line fades in; what sits below it glides to its new place (GlideHeight). */
const FADE = FadeIn.duration(240).easing(Easing.bezier(0.33, 1, 0.68, 1));

/** Room to tap around a reply's small actions, short of the one beside it. */
const ACTION_REACH = { top: 12, bottom: 12, left: 8, right: 8 };

const styleDefinitions = StyleSheet.create({
  // Dec 22 polish: hairlines, not 1px rules, as every other row line in the app (DESIGN: rules are hairlines).
  head: { gap: spacing.md, paddingBottom: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // A reply's name line, with its "…" at the end of it on your own.
  replyHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  authorName: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.small, color: colors.textFaint },
  title: { ...typography.title, color: colors.text, lineHeight: 29 },
  body: { ...typography.body, color: colors.text, lineHeight: 23 },
  clip: { width: '100%', maxWidth: 420, aspectRatio: 4 / 3, borderRadius: radius.md, ...buttonShape.curve, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Dec 22 polish: the replies open as a section does on the new Coaching pages (coachesFirst/Parts Head: 17/600 in ink,
  // 24 above), not as a small grey label, and with more room above it than below (it floated 16 under the line and 32
  // over the first reply). "No replies yet" then has its one muted line straight under it.
  sectionTitle: { ...typography.heading, lineHeight: 20, color: colors.text, paddingTop: spacing.xl, paddingBottom: spacing.xs },
  reply: {
    gap: spacing.md,
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  // With large text the last of them goes to a second line rather than off the side.
  // 16 between them: at 24, Report fell to a line of its own on a small phone.
  replyActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.md },
  helpful: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  waiting: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingBottom: spacing.lg },
  // Hidden replies (migration 117) sit clear of the line above them and of the answer box below.
  hiddenReplies: { marginTop: spacing.lg, marginBottom: spacing.lg },
  short: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  composer: { gap: spacing.md, paddingTop: spacing.xl },
  applyPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    marginTop: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  applyText: { ...typography.small, color: colors.text, flex: 1 },
  wait: { paddingVertical: 60, alignItems: 'center' },
  more: { padding: 4 },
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
});
