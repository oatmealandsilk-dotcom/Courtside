import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { CourtSpinner } from '@/components/CourtSpinner';
import { DragSheet } from '@/components/DragSheet';
import { FormRow } from '@/components/FormRow';
import { LocationLink } from '@/components/LocationChip';
import { HealthShareRow } from '@/components/session/HealthShareRow';
import type { DetectedActivity, TaggedCourt } from '@/data/types';
import { availableShare, chosenShare, choiceFromTicks, loggedNumbers, postShare, sameShare, type HealthChoice } from '@/features/activity/healthShare';
import { postCutShort } from '@/features/activity/sessionLength';
import { POST_MAX } from '@/features/feed/limits';
import { TITLE_MAX, autoTitleOf, editsAsTitle, postWords, titledBody } from '@/features/activity/postTitle';
import { notKnownAdult } from '@/features/players/age';
import { openPlacePicker } from '@/features/places/picker';
import { TagPlayers } from '@/components/TagPlayers';
import { EditPhotos } from '@/features/posts/EditPhotos';
import { clearUnsavedEdit, peekUnsavedEdit } from '@/features/posts/unsavedEdit';
import { hasMedia, hasMoreThanMedia } from '@/features/posts/postMedia';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { Button, EmptyState, Field, Toggle } from '@/components/ui';
import { canBeFeatured } from '@/features/compose/featuring';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { goBack, pageInFront, useOnceInFront, useTabLeave } from '@/lib/goBack';
import { webHitArea } from '@/lib/webHitArea';

/**
 * Editing something of yours after it is up: a post's caption, who is in it
 * and where it was, or a thread's question and details. Saving stamps it
 * "Edited" next to the date, so Save wakes only once something has changed.
 * Opened before the post is here (a link, a reload), it is fetched first. A tracker session's post also has "Share health
 * data" (Oct 4, owner), as in the composer. A post that can be featured has
 * the composer's "Let CourtSide feature this on its Instagram" switch, so it
 * can be switched off any time after posting (Oct 5, owner).
 */
export default function EditPost() {
  const styles = useThemedStyles(styleDefinitions);
  const { id = '', kind: rawKind, pickPlace: pickParam } = useLocalSearchParams<{ id?: string; kind?: string; pickPlace?: string }>();
  const { posts, questions, currentUserId, currentUser, detectedActivities, sessions, ready, actions } = useApp();
  const isQuestion = rawKind === 'question';
  const post = isQuestion ? undefined : posts.find((p) => p.id === id);
  const question = isQuestion ? questions.find((q) => q.id === id) : undefined;
  const mine = (post?.authorId ?? question?.authorId) === currentUserId;
  // An edit of it that didn't save: the boxes open with what was typed then, not with the old words.
  const [kept] = useState(() => peekUnsavedEdit(id));
  useEffect(() => clearUnsavedEdit(id), [id]);
  const fromPost = post && { ...post, ...kept };
  const fromQuestion = question && { ...question, ...kept };

  // A session post made with a title (Dec 9): its title and its description, each in its own box (postTitle).
  const titled = !!post && editsAsTitle(post);
  const [body, setBody] = useState((fromPost && titled ? postWords(fromPost).description : fromPost?.body) ?? fromQuestion?.body ?? '');
  const [postTitle, setPostTitle] = useState(fromPost && titled ? postWords(fromPost).title ?? '' : '');
  const [title, setTitle] = useState(fromQuestion?.title ?? '');
  const [tagged, setTagged] = useState<string[]>(fromPost?.taggedUserIds ?? []);
  const [location, setLocation] = useState(fromPost?.location ?? '');
  const [court, setCourt] = useState<TaggedCourt | null>(fromPost?.court ?? null);
  const [feature, setFeature] = useState(post ? post.featureOk !== false : true);
  // A court goes on a post only for someone known to be an adult (owner
  // decision 7), and never on a group-only post (the server keeps those off
  // every court's page). Otherwise the place stays as words.
  const courtOk = !!currentUser && !notKnownAdult(currentUser) && !post?.groupId;
  // And no place at all, typed or picked, for someone not known to be an adult (Oct 27 audit #5;
  // the server clears it too, migration 191): a place says where a minor plays.
  const placeOk = !!currentUser && !notKnownAdult(currentUser);
  const pickPlace = (typed: string) => openPlacePicker((value, picked) => { setLocation(value); setCourt(courtOk ? picked ?? null : null); }, typed);
  // A page opened from it is in front: the Tab key and Escape are that page's then.
  const focused = useIsFocused();
  const [closeSignal, setCloseSignal] = useState(0);
  // Opened before the post had loaded (a reload, a link): the fields fill in
  // once, when it arrives, and Save stays off until then, so saving can
  // never write a blank caption over the real one.
  const [filled, setFilled] = useState(!!(post || question));
  useEffect(() => {
    if (filled || !(post || question)) return;
    setBody((post && editsAsTitle(post) ? postWords(post).description : post?.body) ?? question?.body ?? '');
    setPostTitle(post && editsAsTitle(post) ? postWords(post).title ?? '' : '');
    setTitle(question?.title ?? '');
    setTagged(post?.taggedUserIds ?? []);
    setLocation(post?.location ?? '');
    setCourt(post?.court ?? null);
    setFeature(post ? post.featureOk !== false : true);
    setFilled(true);
  }, [filled, post, question]);

  // Not here yet (a link, a reload): asked for once the app is up; until the answer, a spinner, never "not yours".
  const [looked, setLooked] = useState<'gone' | 'failed' | null>(id ? null : 'gone');
  const here = !!(post || question);
  useEffect(() => {
    if (!ready || here || looked || !id) return undefined;
    let on = true;
    const ask: Promise<unknown> = isQuestion ? actions.loadThread(id) : actions.loadPost(id);
    void ask.then(() => 'gone' as const, () => 'failed' as const).then((got) => { if (on) setLooked(got); });
    return () => { on = false; };
  }, [ready, here, looked, id, isQuestion, actions]);
  // The sheet opens only as tall as what is in it.
  const [contentH, setContentH] = useState(0);
  // A box tapped low in the form is scrolled clear of the keyboard (and kept clear as it grows), as on a Screen.
  const keyboard = useFormKeyboard();

  // Opened from "Add the court" in the post's menu: straight to the place picker
  // once the post is here, a beat after the sheet is up.
  const picked = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (pickParam !== '1' || picked.current || !filled || !post || !mine) return;
    const typed = post.location ?? '';
    picked.current = setTimeout(() => pickPlace(typed), 350);
  }, [pickParam, filled, post, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (picked.current) clearTimeout(picked.current); }, []);

  // "Share health data" (Oct 4, owner): only on a post from your own tracker
  // while its numbers are still kept (30 days), the same switch and Choose as
  // the composer, starting from what the post shows now (an older post only
  // ever had the time). Held once found, so a refresh of your sessions while
  // this is open cannot take the row away.
  const activityId = mine ? post?.session?.activityId : undefined;
  const held = activityId ? detectedActivities.find((a) => a.id === activityId && a.userId === currentUserId) : undefined;
  const [tracker, setTracker] = useState<DetectedActivity | null>(held ?? null);
  useEffect(() => {
    if (tracker || !activityId) return undefined;
    if (held) { setTracker(held); return undefined; }
    // Older than the two weeks the app holds: asked for on its own.
    let on = true;
    void actions.fetchActivity(activityId).then((a) => { if (on && a) setTracker(a); });
    return () => { on = false; };
  }, [activityId, !!held]); // eslint-disable-line react-hooks/exhaustive-deps
  // Since Oct 8 also on a post from your log with calories or heart rate typed into it: the same row, read from your log.
  const typedLog = mine && !activityId && post?.session?.sessionId ? sessions.find((x) => x.id === post.session?.sessionId && x.userId === currentUserId) : undefined;
  // One that logged itself, set shorter than its tracker's recording: those numbers are for all of it, so there are none to share.
  const trackedLog = activityId ? sessions.find((x) => x.userId === currentUserId && (x.id === post?.session?.sessionId || x.activityId === activityId)) : undefined;
  const numbers = postCutShort(post?.session, trackedLog, tracker?.minutes) ? undefined : tracker ?? loggedNumbers(typedLog);
  const available = numbers ? availableShare(numbers) : [];
  // Null until it is changed here: until then it reads what the post shares.
  const [health, setHealth] = useState<HealthChoice | null>(null);
  const healthShown = health ?? choiceFromTicks(postShare(post?.session), available);
  // Never on a group post or one with a session's stats: those are never featured.
  const featurable = !!post && canBeFeatured(post);

  // What the post's words become: a titled post's title on the first line, its description under it.
  const postBody = post?.session && titled ? titledBody(postTitle, body, autoTitleOf(post, post.session)) : body.trim();
  // ...and what they are now, read the same way, so opening it never counts as a change.
  const startBody = post?.session && titled ? (({ title: t, description: d }) => titledBody(t ?? '', d, autoTitleOf(post, post.session!)))(postWords(post)) : (post?.body ?? '').trim();
  // Something anyone would see changed (or a switch on it): until then Save stays asleep, and nothing is marked "Edited".
  const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const dirty = question
    ? title.trim() !== question.title.trim() || body.trim() !== (question.body ?? '').trim()
    : !!post && (
      postBody !== startBody
      || !sameList(tagged, post.taggedUserIds ?? [])
      || location.trim() !== (post.location ?? '').trim()
      || (courtOk && (court?.id ?? null) !== (post.court?.id ?? null))
      || (!!health && available.length > 0 && !sameShare(chosenShare(health, available), postShare(post.session)))
      || (featurable && feature !== (post.featureOk !== false))
    );
  // Its words taken away with no picture, session or match on it: nothing would be left, so Save waits for some.
  const emptied = !!post && !!startBody && !hasMedia(post) && !hasMoreThanMedia({ ...post, body: postBody });
  const canSave = filled && mine && dirty && (isQuestion ? title.trim().length >= 3 : !emptied);
  // A quick second tap on Save would ask twice.
  const [checking, setChecking] = useState(false);
  // The boxes once the words have been looked at, not as they were at the tap: a typo put right meanwhile was dropped (sweep Dec 29).
  const boxes = useRef({ words: [] as string[], can: false, write: () => {} });
  boxes.current = {
    words: isQuestion ? [title, body] : [postBody, location],
    can: filled && mine && (isQuestion ? title.trim().length >= 3 : !emptied),
    write: () => {
      if (post) actions.editPost(post.id, { body: postBody, taggedUserIds: tagged, location: placeOk ? location : '', court: courtOk ? court : null, ...(health && available.length ? { share: chosenShare(health, available) } : {}), ...(featurable ? { featureOk: feature } : {}) });
      if (question) actions.editQuestion(question.id, { title: title.trim(), body: body.trim() });
    },
  };
  // The place picker opened over it while the words were being looked at: this Save waits for what is picked there, and goes
  // with it. It closed the picker in its place, and the place was lost (sweep Dec 30).
  const saveOnceBack = useOnceInFront(() => save());
  // Saved: the sheet is on its way out, and a double tap's second one saves nothing again.
  const saved = useRef(false);
  const save = () => {
    if (!canSave || checking || saved.current) return;
    setChecking(true);
    // Words CourtSide refuses (migration 117) are said here, and the sheet
    // stays open with what you wrote, to change and save again.
    void refusedAsTyped(actions.wordsRefused, () => boxes.current.words).then((refused) => {
      setChecking(false);
      if (pageInFront()?.path === '/pick-location') { saveOnceBack(); return; }
      if (refused) {
        haptics.reject();
        showToast({ title: 'Not saved', body: 'It has words that break CourtSide’s rules. Change them and save again.', icon: 'alert-circle-outline', long: true });
        return;
      }
      // Emptied meanwhile: it stays open, with Save greyed.
      if (!boxes.current.can) return;
      saved.current = true;
      boxes.current.write();
      setCloseSignal((n) => n + 1);
    });
  };

  // Closing with something changed (the ×, a drag down, a tap outside, Escape, Android's Back) asks first, as a group's page does.
  const dismiss = () => setCloseSignal((n) => n + 1);
  const mayClose = (then: () => void = dismiss): boolean => {
    if (checking) return false;
    if (closeSignal || !filled || !mine || !dirty) return true;
    confirm({ title: 'Discard your changes?', message: `Your changes to this ${isQuestion ? 'thread' : post?.kind === 'clip' ? 'clip' : 'post'} won’t be saved.`, confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: then });
    return false;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;
  // A click on a tab in the side menu (a computer) asks the same, and Discard goes on to that tab (useTabLeave).
  useTabLeave((go) => !guard.current(go));

  return (
    <DragSheet fitContent active={focused}
      closeSignal={closeSignal}
      beforeClose={() => guard.current()}
      onDismissed={() => goBack()}
      peekFraction={0.72}
      waitForFit contentHeight={contentH || undefined}
      header={
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={styles.heading}>{isQuestion ? 'Edit thread' : post?.kind === 'clip' ? 'Edit clip' : 'Edit post'}</Text>
          {/* 44 to a finger: the slop on an iPhone, padding taken back by margins on the website (it ignores hitSlop). */}
          <Press reach={false} accessibilityRole="button" accessibilityLabel="Close" hitSlop={11} onPress={() => { if (guard.current()) dismiss(); }} style={webHitArea(11)}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </Press>
        </View>
      }
    >
      <KeyboardScrollContext.Provider value={keyboard.reveal}>
      <ScrollView ref={keyboard.scroller} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_, h) => { keyboard.contentChanged(); const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {!filled ? (
          looked === 'failed'
            ? (
              <EmptyState icon="cloud-offline-outline" title={isQuestion ? 'Couldn’t load this thread' : 'Couldn’t load this post'} body="Check your connection and try again." action={{ label: 'Try again', onPress: () => setLooked(null) }} />
            ) : looked
            ? (
              <>
                <Text style={styles.note}>{isQuestion ? 'This thread isn’t available.' : 'This post isn’t available.'} It may have been deleted.</Text>
                <Button label="Close" full onPress={() => setCloseSignal((n) => n + 1)} />
              </>
            )
            : <View style={styles.wait}><CourtSpinner size={26} /></View>
        ) : !mine ? (
          <Text style={styles.note}>Only the person who posted this can change it.</Text>
        ) : isQuestion ? (
          <>
            <Field label="Question" value={title} onChangeText={setTitle} maxLength={300} />
            <Field label="Details" value={body} onChangeText={setBody} multiline minHeight={120} mentions maxLength={10000} />
          </>
        ) : (
          <>
            {/* Its photos or clip: added, reordered or taken off on the same post (features/posts/EditPhotos; Dec 18). */}
            {post ? <EditPhotos post={post} /> : null}
            {titled && post?.session ? (
              <>
                <Field label="Title" labelRight={placeOk ? <LocationLink value={location} court={!!court && courtOk} onPress={() => pickPlace(location)} onClear={() => { setLocation(''); setCourt(null); }} /> : undefined} value={postTitle} onChangeText={(t) => setPostTitle(t.replace(/\n/g, ' '))} placeholder={autoTitleOf(post, post.session)} maxLength={TITLE_MAX} />
                <Field label="Description" value={body} onChangeText={setBody} placeholder="Add a description (optional)" multiline minHeight={80} mentions maxLength={POST_MAX - TITLE_MAX - 1} />
              </>
            ) : (
              <Field label="Caption" labelRight={placeOk ? <LocationLink value={location} court={!!court && courtOk} onPress={() => pickPlace(location)} onClear={() => { setLocation(''); setCourt(null); }} /> : undefined} value={body} onChangeText={setBody} multiline minHeight={80} mentions maxLength={POST_MAX} />
            )}
            <TagPlayers tagged={tagged} onChange={setTagged} />
            {numbers && available.length ? <HealthShareRow activity={numbers} choice={healthShown} onChoice={setHealth} /> : null}
            {/* The composer's switch, word for word: the Terms ("When CourtSide features your post") and the privacy policy quote it. */}
            {featurable ? (
              <FormRow
                icon="megaphone-outline"
                label="Let CourtSide feature this on its Instagram"
                accessibilityRole="switch"
                accessibilityState={{ checked: feature }}
                accessibilityLabel="Let CourtSide feature this on its Instagram"
                onPress={() => { (feature ? haptics.untap : haptics.tap)(); setFeature((on) => !on); }}
                // The row is the switch: the toggle only shows its state, so one tap flips it once.
                accessory={<View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Toggle value={feature} onChange={setFeature} /></View>}
              />
            ) : null}
          </>
        )}
        {filled && mine ? (
          <>
            <Button label="Save" onPress={save} disabled={!canSave} loading={checking} full />
            <Text style={styles.note}>{emptied ? 'Write something to save it.' : 'It will say “Edited” next to the date.'}</Text>
          </>
        ) : null}
      </ScrollView>
      </KeyboardScrollContext.Provider>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  heading: { ...typography.title, color: colors.text },
  form: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md, paddingBottom: spacing.xxl },
  note: { ...typography.body, color: colors.textMuted },
  wait: { paddingVertical: spacing.xl, alignItems: 'center' },
});
