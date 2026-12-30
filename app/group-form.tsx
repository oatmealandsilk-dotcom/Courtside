import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Dimensions, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { TextBox } from '@/components/ui/TextBox';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { DragSheet } from '@/components/DragSheet';
import { Section, Submit } from '@/components/sheet/SheetForm';
import { Field } from '@/components/ui';
import type { FeedGroup, GroupLook, ID } from '@/data/types';
import { Celebrate } from '@/features/groups/create/Celebrate';
import { FlowHeader } from '@/features/groups/create/FlowHeader';
import { GroupPreview } from '@/features/groups/create/GroupPreview';
import { InvitePeople, useSendGroupInvites } from '@/features/groups/create/InvitePeople';
import { JoinChoice, ListedCard } from '@/features/groups/create/JoinChoice';
import { LookPicker } from '@/features/groups/create/LookPicker';
import { plainLook } from '@/features/groups/look';
import { openGroupFeed } from '@/features/groups/openGroupFeed';
import { popUp } from '@/features/notifications/whereTo';
import { backToPage, goBack, useTabLeave } from '@/lib/goBack';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { KeyboardScrollContext, afterKeyboard, visibleAboveKeyboard, type Measurable } from '@/lib/keyboardScroll';
import { show as showToast } from '@/lib/toast';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { looksEmpty } from '@/lib/looksEmpty';
import { useApp } from '@/store/AppContext';
import { ABOUT_MAX, MAX_GROUPS, NAME_MAX, NAME_MIN, tidyGroupName } from '@/store/feedGroups';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PLAIN_CENTER_MEASURE, plainText } from '@/components/plain/Plain';
import { forced } from '@/features/noBoxes/demoForce';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { cutLetters } from '@/lib/cutWords';

/** No boxes (features/noBoxes): a stop says so in plain words at the left, no icon disc on top. */
const PLAIN = noBoxes(28);

/*
 * Start a group, in three short steps on one tall sheet (the way Strava
 * starts a club or WhatsApp a community), with three dots saying where you
 * are, Back between steps, and the one green button pinned at the bottom,
 * riding on the keyboard so nothing is ever typed behind it. Held above
 * what scrolls on the first two steps, one row shows the group exactly as
 * Find groups (or its invite link) will, redrawn with every letter and
 * choice, so it stays in view while you type.
 *
 *   1. Name & look: a big name box first (it has the keyboard as the sheet
 *      settles), then its face: a colour and an emoji or its initials, or a
 *      photo. 2 to 30 characters, and not the name of a group you already
 *      run; the button says what is missing until it can go. (Before
 *      migration 73 runs a look can't be saved, so the Look part waits.)
 *   2. About & who can join: a line about it (optional, 120), Open or Ask
 *      to join as two big cards, and whether it shows in Find groups.
 *      "Create group" makes it here, so the next step has a real link.
 *   3. Invite: its link to copy or share, and the people you follow to
 *      tick, each sent the invite in your chat with them.
 *
 * Then a short "ready" moment (a tick, a little confetti, a soft tap on a
 * phone) and the sheet goes, landing on the new group's feed, whose empty
 * page offers "Post to <group>". With a screen reader on it waits for "Go
 * to …" instead of leaving by itself. Back from step 3 still works: Next
 * then saves the change instead of making a second group, and anything the
 * server didn't keep the first time (its look, or hiding it) is tried again.
 *
 * Nothing is lost without asking: closing (X, a drag down, a tap outside,
 * Escape, Android's Back) before the group is made asks "Discard this
 * group?"; with people ticked on the last step it asks "Send N invites?";
 * closed while it is being made, it is made all the same, and a note says so. Each new step is
 * read out to a screen reader ("Step 2 of 3, About & who can join"), and so
 * is a problem with the name.
 *
 * Anyone can start one, teens included (migration 149). Who can't right now
 * is told before filling anything in: already in 3 groups, or groups not
 * loading (with Try again). With ?id=, the same parts on one page edit a
 * group you run.
 */

type Step = 0 | 1 | 2 | 3;
type Gate = 'loading' | 'off' | 'full' | 'gone';

/** A group's fields as one string, for "has anything changed since it was saved". */
const snap = (v: { name: string; about: string; ask: boolean; listed: boolean; look: GroupLook }) =>
  JSON.stringify({ n: tidyGroupName(v.name), a: v.about.replace(/\s+/g, ' ').trim(), ask: v.ask, listed: v.listed, look: plainLook(v.look) });

const TITLES: Record<0 | 1 | 2, { title: string; line: string }> = {
  0: { title: 'Name your group', line: 'A feed only the group sees. Give it a name and a face.' },
  1: { title: 'About & who can join', line: 'Say what it’s for and how people get in.' },
  2: { title: 'Invite your people', line: 'Pick people you follow, or share the link.' },
};

/** Whether VoiceOver or TalkBack is on. A browser can't say, so there it is taken as off. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    AccessibilityInfo.isScreenReaderEnabled().then(setOn).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => sub.remove();
  }, []);
  return on;
}

/** How long the ready moment stays before the sheet takes you to the group. */
const READY_MS = 3500;
/** How long after a step change the bottom button lets taps go (the second half of a double tap). */
const STEP_SETTLE_MS = 400;

export default function GroupForm() {
  const styles = useThemedStyles(styleDefinitions);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { feedGroups, feedGroupsOn, feedGroupsLooks, currentUserId, actions } = useApp();
  const isEdit = !!id;
  const editing = id ? feedGroups.find((g) => g.id === id) : undefined;
  const reduced = useReducedMotion();
  const screenReader = useScreenReader();
  // A look can be saved only once migration 73 has run (my_feed_groups says so).
  const looksOn = feedGroupsLooks;

  const [step, setStep] = useState<Step>(() => (forced('celebrate') ? 3 : 0));
  const [name, setName] = useState(editing?.name ?? (forced('celebrate') ? 'Wakefield hitters' : ''));
  const [about, setAbout] = useState(editing?.description ?? '');
  const [ask, setAsk] = useState(!!editing?.ask);
  const [listed, setListed] = useState(editing?.discoverable !== false);
  const [look, setLook] = useState<GroupLook>(editing?.look ?? {});
  const [createdId, setCreatedId] = useState<ID | null>(null);
  const [picked, setPicked] = useState<ID[]>([]);
  const sendGroupInvites = useSendGroupInvites();
  const [invited, setInvited] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameTouched, setNameTouched] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [closeSignal, setCloseSignal] = useState(0);
  const dismiss = () => setCloseSignal((n) => n + 1);
  const nameBox = useRef<TextInput>(null);
  // Where to go once the sheet has gone: the new group's feed, or another page.
  const landing = useRef<{ group?: ID; href?: string } | null>(null);
  // A save on its way (a second tap can't start another), and whether the sheet has already gone, whichever way it went.
  const inFlight = useRef(false);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);

  // ---------------------------------------------------------------- can you?
  // Read once signed in (a link opened cold signs in first).
  useEffect(() => { if (currentUserId && feedGroupsOn !== true) void actions.loadFeedGroups(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const loading = !isEdit && feedGroupsOn === null;
  const off = !isEdit && feedGroupsOn === false;
  // Once this sheet has made the group, being in 3 is the point, not a stop.
  const full = !isEdit && !createdId && (feedGroups.length >= MAX_GROUPS || forced('groups-full')) && !forced('celebrate');
  const gate: Gate | null = id && !editing ? (feedGroupsOn === null ? 'loading' : feedGroupsOn === false ? 'off' : 'gone')
    : loading ? 'loading' : off ? 'off' : full ? 'full' : null;
  const retry = async () => { setRetrying(true); await actions.loadFeedGroups().catch(() => undefined); setRetrying(false); };

  // ---------------------------------------------------------------- the name
  const clean = tidyGroupName(name);
  // (One that shows as nothing has none, whatever is in it.)
  const chars = looksEmpty(clean) ? 0 : Array.from(clean).length;
  const self = editing?.id ?? createdId;
  const nameMax = Math.max(NAME_MAX, editing ? Array.from(editing.name).length : 0);
  const aboutMax = Math.max(ABOUT_MAX, editing?.description ? Array.from(editing.description).length : 0);
  const dup = clean ? feedGroups.find((g) => g.id !== self
    && g.members.some((m) => m.id === currentUserId && m.admin)
    && tidyGroupName(g.name).toLowerCase() === clean.toLowerCase()) : undefined;
  const short = chars > 0 && chars < NAME_MIN;
  const nameOk = chars >= NAME_MIN && !dup;
  const nameIssue = dup ? `You already run a group called “${dup.name}”. Pick another name.`
    : short && nameTouched ? `At least ${NAME_MIN} characters.` : null;
  const nameWaiting = !chars ? 'Give it a name' : short ? 'A little longer' : dup ? 'Pick another name' : undefined;
  // VoiceOver doesn't read a line that changes under the box (TalkBack does, from its live region): it is said.
  useEffect(() => { if (nameIssue && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(nameIssue); }, [nameIssue]);

  // What the server last kept, so going Back and Next again saves only a real change, and retries what didn't stick.
  const fromGroup = (g: FeedGroup) => snap({ name: g.name, about: g.description ?? '', ask: g.ask, listed: g.discoverable !== false, look: looksOn ? g.look ?? {} : {} });
  const snapshot = () => snap({ name: clean, about, ask, listed, look: looksOn ? look : {} });
  const saved = useRef<string | null>(editing ? fromGroup(editing) : null);
  const dirty = saved.current !== snapshot();
  // A group to edit that arrives after the sheet opened (its link opened cold): filled in once it does.
  useEffect(() => {
    if (!editing || saved.current !== null) return;
    setName(editing.name); setAbout(editing.description ?? ''); setAsk(editing.ask); setListed(editing.discoverable !== false); setLook(editing.look ?? {});
    saved.current = fromGroup(editing);
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  // The group just made, as the server holds it (a photo that didn't upload, or a group that couldn't be
  // hidden, stays a change to send again): read once it is in the groups.
  const confirmPending = useRef(false);
  useEffect(() => {
    if (!confirmPending.current || !createdId) return;
    const g = feedGroups.find((x) => x.id === createdId);
    if (!g) return;
    confirmPending.current = false;
    // The photo now lives at its address on the server: the form takes that, so it isn't sent again.
    if (look.photoUrl && g.look?.photoUrl && look.photoUrl !== g.look.photoUrl) setLook((now) => ({ ...now, photoUrl: g.look?.photoUrl }));
    saved.current = fromGroup(g);
  }, [feedGroups, createdId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- moving between steps
  const scroller = useRef<ScrollView | null>(null);
  const offset = useRef(0);
  const enter = useSharedValue(1);
  const shownOnce = useRef(false);
  const direction = useSharedValue(1);
  // When the step last changed: the bottom button lets taps go for a moment after (see pressPrimary).
  const stepChangedAt = useRef(0);
  const go = (next: Step) => {
    stepChangedAt.current = Date.now();
    direction.value = next >= step ? 1 : -1;
    setError(null);
    if (next !== 0) Keyboard.dismiss();
    enter.value = 0;
    setStep(next);
  };
  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
    enter.value = withTiming(1, { duration: reduced ? 120 : 260, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never });
    if (shownOnce.current) {
      // Back on the name: its box takes the keyboard again. (On the way in the sheet
      // does that once it has settled: focusing a box mid-rise makes a browser scroll for it.)
      if (step === 0 && !isEdit) setTimeout(() => nameBox.current?.focus(), 60);
      // A screen reader hears where it is now: the button it was on only changed its words.
      if (step < 3 && !isEdit) AccessibilityInfo.announceForAccessibility(`Step ${step + 1} of 3. ${TITLES[step as 0 | 1 | 2].title}`);
    }
    shownOnce.current = true;
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateX: reduced ? 0 : (1 - enter.value) * 28 * direction.value }],
  }));

  // A box you tap is lifted clear of the keyboard and the button riding on it.
  const reveal = useCallback((node: Measurable | null) => {
    if (!node?.measureInWindow) { node?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); return; }
    afterKeyboard(() => {
      node.measureInWindow?.((_x, y, _w, h) => {
        const visibleBottom = visibleAboveKeyboard() - 96;
        const overflow = y + h - visibleBottom;
        if (overflow > 0) scroller.current?.scrollTo({ y: offset.current + overflow, animated: true });
      });
    });
  }, []);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = e.nativeEvent.contentOffset.y; };

  // ---------------------------------------------------------------- saving
  // Before migration 73 the look isn't sent at all: it would not be kept.
  const fields = () => ({ name: clean, description: about, ask, discoverable: listed, look: looksOn ? look : undefined });
  // The form as it stands now, and as the last save took it: words typed while a save was on its way are not in it, so the
  // sheet stays with them, Save ready, rather than closing (or going on a step) without them (sweep Dec 30).
  const form = useRef({ fields, snapshot });
  form.current = { fields, snapshot };
  const sent = useRef<string | null>(null);
  const typedSince = () => form.current.snapshot() !== sent.current;
  const commit = async (): Promise<boolean> => {
    if (inFlight.current) return false;
    inFlight.current = true;
    sent.current = null;
    setBusy(true);
    setError(null);
    try {
      // A phone corrects the last word as its keyboard goes, just after the tap: that goes with the rest.
      Keyboard.dismiss();
      await new Promise((then) => setTimeout(then, 80));
      const now = form.current;
      sent.current = now.snapshot();
      if (isEdit && editing) {
        await actions.updateFeedGroup(editing.id, now.fields());
        saved.current = sent.current;
      } else if (!createdId) {
        const made = await actions.createFeedGroup(now.fields());
        landing.current = { group: made };
        // Closed while it was being made: said, with the way to it, rather than taking you off whatever you are on by now.
        if (gone.current) { showToast({ title: `${now.fields().name} is ready`, body: 'Tap to open it.', icon: 'people-outline', href: popUp.group(made) }); return true; }
        confirmPending.current = true;
        setCreatedId(made);
      } else if (saved.current !== sent.current) {
        await actions.updateFeedGroup(createdId, now.fields());
        saved.current = sent.current;
      }
      return true;
    } catch (e) {
      haptics.reject();
      const why = e instanceof Error ? e.message : 'That didn’t go through. Check your connection and try again.';
      setError(why);
      // Closed meanwhile, there is no sheet left to say it on.
      if (gone.current) showToast({ title: isEdit || createdId ? 'Your changes to the group didn’t save' : 'Couldn’t create your group', body: why, icon: 'alert-circle-outline', long: true });
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  /** Sends, waiting for the server: a refusal says only why (never "sent" as well). */
  const sendNow = async () => {
    if (!createdId || !picked.length) return 0;
    const out = await sendGroupInvites({ id: createdId, name: clean }, picked);
    if (!out.ok) showToast({ title: out.error ?? 'That didn’t go through.', icon: 'alert-circle-outline', long: true });
    return out.count;
  };
  const sendInvites = async () => {
    if (inFlight.current) return;
    if (!picked.length) { go(3); return; }
    inFlight.current = true;
    setBusy(true);
    try {
      setInvited(await sendNow());
      setPicked([]);
      if (!gone.current) go(3);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  // The ready moment lasts long enough to read, then the sheet goes to the group (not with a screen reader on: it waits for the button).
  const leaving = !screenReader && !forced('celebrate');
  useEffect(() => {
    if (step !== 3 || !leaving) return undefined;
    const t = setTimeout(dismiss, READY_MS);
    return () => clearTimeout(t);
  }, [step, leaving]);

  const done = () => {
    gone.current = true;
    const next = landing.current;
    // See your groups, opened from Groups: back to it, not a second copy on top. The same when this was opened by its
    // address, with nothing under it: going back is Groups already.
    const toGroups = !next?.group && next?.href === '/groups';
    if (toGroups && backToPage((r) => r.name === 'groups')) return;
    const onGroups = toGroups && !router.canGoBack();
    goBack('/groups');
    if (next?.group) openGroupFeed(next.group);
    else if (next?.href && !onGroups) router.push(next.href as never);
  };

  // ---------------------------------------------------------------- closing without losing anything
  const hasInput = !!clean || !!about.trim() || ask || !listed || Object.keys(plainLook(look)).length > 0;
  const askDiscard = (title: string, message: string, then: () => void) => confirm({ title, message, confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: then });
  const askSend = (then: () => void) => {
    const n = picked.length;
    confirm({
      title: `Send ${n} ${n === 1 ? 'invite' : 'invites'}?`,
      message: `You picked ${n === 1 ? 'someone' : `${n} people`} to invite to ${clean} but haven’t sent ${n === 1 ? 'it' : 'them'} yet.`,
      confirmLabel: 'Send',
      onConfirm: () => {
        void sendNow().then((sent) => { if (sent) showToast({ title: `${sent === 1 ? 'Invite' : `${sent} invites`} sent`, body: `To join ${clean}.`, icon: 'paper-plane-outline', href: createdId ? popUp.group(createdId) : undefined }); });
        then();
      },
      also: { label: 'Don’t send', onPress: then },
    });
  };
  /** Whether a close the person started can go ahead now; if not, the question that decides it is asked. */
  const mayClose = (then: () => void = dismiss): boolean => {
    // Saving: it closes at once and the save carries on (on a bad line it can hang, and the sheet must never be stuck
    // open: sweep Dec 30, as Edit hit), unless something was changed after the tap: that is not in the save, so it asks.
    if (inFlight.current) {
      if (step === 2 || sent.current === null || !typedSince()) return true;
      askDiscard('Discard your changes?', 'What you changed while it was saving won’t be saved.', then);
      return false;
    }
    if (gate || step === 3) return true;
    if (!isEdit && step === 2 && createdId && picked.length) { askSend(then); return false; }
    if (!isEdit && !createdId && hasInput) { askDiscard('Discard this group?', 'It hasn’t been made yet, so what you’ve filled in will be lost.', then); return false; }
    if (dirty && (isEdit || (createdId && step < 2))) { askDiscard('Discard your changes?', `Your changes to ${clean || 'the group'} won’t be saved.`, then); return false; }
    return true;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;
  // A click on a tab in the side menu (a computer) asks the same, and Discard goes on to that tab (useTabLeave).
  useTabLeave((go) => !guard.current(go));
  const requestClose = () => { if (guard.current()) dismiss(); };

  // ---------------------------------------------------------------- the button
  let primary: { label: string; busyLabel?: string; waiting?: string; disabled: boolean; onPress: () => void } | null = null;
  if (gate === 'off') primary = { label: retrying ? 'Trying again…' : 'Try again', disabled: retrying, onPress: () => { void retry(); } };
  else if (gate === 'full' || gate === 'gone') primary = { label: 'See your groups', disabled: false, onPress: () => { landing.current = { href: '/groups' }; dismiss(); } };
  else if (gate === 'loading') primary = null;
  else if (isEdit) primary = { label: 'Save', busyLabel: 'Saving…', waiting: nameWaiting ?? 'Save', disabled: !nameOk || !dirty, onPress: () => { void commit().then((ok) => { if (!ok || gone.current) return; haptics.commit(); if (!typedSince()) dismiss(); }); } };
  else if (step === 0) primary = { label: 'Next', waiting: nameWaiting, disabled: !nameOk, onPress: () => { setNameTouched(true); if (nameOk) go(1); } };
  else if (step === 1) primary = { label: createdId ? 'Next' : 'Create group', busyLabel: createdId ? 'Saving…' : 'Creating…', disabled: !nameOk, waiting: nameWaiting, onPress: () => { void commit().then((ok) => { if (ok && !gone.current && !typedSince()) go(2); }); } };
  else if (step === 2) primary = { label: picked.length ? `Send ${picked.length} ${picked.length === 1 ? 'invite' : 'invites'}` : 'Done', busyLabel: 'Sending…', disabled: false, onPress: () => { void sendInvites(); } };
  else primary = { label: `Go to ${clean}`, disabled: false, onPress: dismiss };
  // The next step's button sits where the last one was, so the second half of a quick double tap on Next landed on
  // Create group and made the group at once, past "who can join" (sweep Dec 15). For a moment after each step change
  // the button lets taps go; nothing on screen changes.
  const pressPrimary = () => {
    if (!primary || Date.now() - stepChangedAt.current < STEP_SETTLE_MS) return;
    primary.onPress();
  };

  const canBack = !isEdit && !gate && (step === 1 || step === 2) && !busy;
  const heading = gate ? (isEdit ? 'Edit group' : 'Start a group') : isEdit ? 'Edit group' : step < 3 ? TITLES[step as 0 | 1 | 2].title : '';
  const subline = gate || isEdit || step === 3 ? undefined
    : step === 0 && !looksOn ? 'A feed only the group sees. Give it a name.' : TITLES[step as 0 | 1 | 2].line;

  // Android's Back: a step back while there is one, otherwise the same as the close button.
  const back = useRef<() => boolean>(() => false);
  back.current = () => {
    if (canBack) go((step - 1) as Step);
    else requestClose();
    return true;
  };
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => back.current());
    return () => sub.remove();
  }, []);

  // ---------------------------------------------------------------- the parts
  const nameField = (
    <View style={styles.nameWrap}>
      <View style={[styles.nameBox, !!nameIssue && styles.nameBoxIssue]}>
        <TextBox
          ref={nameBox}
          value={name}
          onChangeText={(t) => { setName(cutLetters(t.replace(/\n/g, ' '), nameMax)); setError(null); }}
          onBlur={() => setNameTouched(true)}
          onFocus={() => reveal(nameBox.current as unknown as Measurable)}
          placeholder="e.g. Sunday hitters"
          placeholderTextColor={colors.textFaint}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType={isEdit ? 'done' : 'next'}
          onSubmitEditing={() => { setNameTouched(true); if (!isEdit && nameOk) go(1); }}
          accessibilityLabel="Group name"
          accessibilityHint={nameIssue ?? `${NAME_MIN} to ${nameMax} characters`}
          style={styles.nameInput}
        />
        <Text style={[styles.counter, chars > nameMax - 5 && styles.counterNear]} accessibilityLabel={`${chars} of ${nameMax} characters`}>{chars}/{nameMax}</Text>
      </View>
      <Text style={nameIssue ? styles.issue : styles.help} accessibilityLiveRegion="polite">
        {nameIssue ?? (isEdit ? `${NAME_MIN} to ${nameMax} characters.` : 'Your crew, your club, your team. You can change it later.')}
      </Text>
    </View>
  );
  const aboutField = (
    <Field
      label="About"
      labelRight={<Text style={styles.count}>{Array.from(about).length}/{aboutMax}</Text>}
      value={about}
      onChangeText={(t) => setAbout(cutLetters(t, aboutMax))}
      placeholder="Saturday doubles at the park, then coffee"
      accessibilityLabel={`About the group, optional, up to ${aboutMax} characters`}
      hint="Optional. Shown in Find groups and on its invite."
      multiline
      minHeight={84}
      soft
    />
  );
  const lookPart = looksOn ? (
    <Section title="Look" hint="A color with an icon or its initials, or a photo.">
      <LookPicker name={clean} look={look} onChange={setLook} />
    </Section>
  ) : null;
  const joinPart = (
    <>
      <Section title="Who can join"><JoinChoice ask={ask} onChange={setAsk} /></Section>
      <ListedCard listed={listed} onChange={setListed} />
    </>
  );
  // The preview stays above what scrolls on the steps that change it, and in Edit.
  const showPreview = !gate && (isEdit || step < 2);

  let body: React.ReactNode;
  if (gate === 'loading') {
    body = <View style={styles.center}><ActivityIndicator color={colors.textFaint} /><Text style={styles.gateBody}>{isEdit ? 'Opening the group…' : 'Checking your groups…'}</Text></View>;
  } else if (gate) {
    const g = {
      gone: { icon: 'people-outline', title: 'This group isn’t here anymore', line: 'It may have been changed by another admin, or you’re no longer its admin.' },
      off: { icon: 'cloud-offline-outline', title: 'Groups didn’t load', line: 'Check your connection and try again.' },
      full: { icon: 'people-outline', title: `You’re in ${MAX_GROUPS} groups`, line: `That’s the most anyone can be in. Leave one to start another.` },
    }[gate];
    body = (
      <View style={[styles.gate, PLAIN && styles.plainGate]} accessible accessibilityRole="alert" accessibilityLabel={`${g.title}. ${g.line}`}>
        {/* No boxes: the same mark, bare (no disc), as an empty page's (EmptyState). */}
        {PLAIN ? <Ionicons name={g.icon as 'people-outline'} size={28} color={colors.textFaint} /> : <View style={styles.gateIcon}><Ionicons name={g.icon as 'people-outline'} size={26} color={colors.textMuted} /></View>}
        <Text style={[styles.gateTitle, PLAIN && styles.plainTitle]}>{g.title}</Text>
        <Text style={[styles.gateBody, PLAIN && styles.plainBody]}>{g.line}</Text>
      </View>
    );
  } else if (isEdit) {
    body = (
      <>
        <Section title="Name">{nameField}</Section>
        {lookPart}
        {aboutField}
        {joinPart}
      </>
    );
  } else if (step === 0) {
    body = <>{nameField}{lookPart}</>;
  } else if (step === 1) {
    body = <>{aboutField}{joinPart}</>;
  } else if (step === 2 && createdId) {
    body = <InvitePeople groupId={createdId} groupName={clean} picked={picked} onPicked={setPicked} />;
  } else {
    body = <Celebrate name={clean} look={looksOn ? look : {}} invited={invited} leaving={leaving} />;
  }

  return (
    <DragSheet
      ownBack
      closeSignal={closeSignal}
      onDismissed={done}
      beforeClose={() => guard.current()}
      peekFraction={gate === 'gone' ? 0.5 : 0.94}
      onSettled={() => { if (!isEdit && !gate && step === 0) nameBox.current?.focus(); }}
      header={(
        <FlowHeader
          title={heading}
          line={subline}
          onClose={requestClose}
          onBack={canBack ? () => go((step - 1) as Step) : undefined}
          step={!isEdit && !gate && step < 3 ? step : undefined}
        />
      )}
    >
      <View style={styles.fill}>
        {showPreview ? (
          <View style={styles.previewBar}>
            <GroupPreview name={clean} look={looksOn ? look : {}} ask={ask} listed={listed} about={about} members={editing?.members.length ?? 1} />
          </View>
        ) : null}
        <KeyboardScrollContext.Provider value={reveal}>
          <ScrollView
            ref={scroller}
            onScroll={onScroll}
            scrollEventThrottle={32}
            style={styles.fill}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            <Animated.View style={[styles.stepBody, (gate || step === 3) && styles.centred, stepStyle]} key={gate ?? `step-${step}`}>{body}</Animated.View>
          </ScrollView>
        </KeyboardScrollContext.Provider>
        {primary ? (
          <View style={styles.footer}>
            {error ? (
              <View style={styles.errorRow} accessibilityLiveRegion="assertive" accessibilityRole="alert">
                <Ionicons name="alert-circle" size={16} color={colors.danger} />
                <Text style={styles.error}>{error}</Text>
              </View>
            ) : null}
            <Submit
              label={primary.label}
              busyLabel={primary.busyLabel}
              waiting={primary.waiting}
              onPress={pressPrimary}
              disabled={primary.disabled}
              busy={busy}
            />
          </View>
        ) : null}
      </View>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  previewBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  body: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  stepBody: { gap: 20 },
  // The ready moment and the can't-start notes sit in the middle of the sheet, not at its top.
  centred: { flexGrow: 1, justifyContent: 'center', paddingBottom: spacing.xxxl },
  nameWrap: { gap: 6 },
  nameBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 62, paddingLeft: spacing.lg, paddingRight: spacing.md,
    borderRadius: corner(20), backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  nameBoxIssue: { borderColor: colors.danger },
  // Dec 22 polish: 500, not 600: the name is set large (21), and nothing above 17px is heavier than 500 (DESIGN, Medium Top).
  nameInput: { flex: 1, minWidth: 0, ...font('500'), fontSize: 21, letterSpacing: -0.3, color: colors.text, paddingVertical: 14, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  counter: { ...typography.small, color: colors.textFaint, fontVariant: ['tabular-nums'] },
  counterNear: { color: colors.warning },
  // Lined up with the section titles and the cards' edges.
  help: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  issue: { ...typography.small, color: colors.danger, lineHeight: 18 },
  count: { ...typography.small, color: colors.textFaint, fontVariant: ['tabular-nums'] },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  error: { ...typography.small, color: colors.danger, flex: 1, lineHeight: 18 },
  center: { alignItems: 'center', gap: spacing.md, paddingVertical: 60 },
  // No boxes (owner, Nov 28: "positioning on 28 needs to be better"): today's centred stop, kept in the middle of the
  // sheet's open space (centred), finished in the plain look: the bare mark, 12 to a sheet's headline, its line 8 under
  // it; the way on is the sheet's own black button at the foot.
  plainGate: { gap: 0 },
  plainTitle: { ...plainText.titleLg, textAlign: 'center', marginTop: spacing.md },
  plainBody: { ...plainText.bodyLg, textAlign: 'center', maxWidth: PLAIN_CENTER_MEASURE },
  gate: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl, paddingHorizontal: spacing.md },
  gateIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  gateTitle: { ...typography.title, color: colors.text, textAlign: 'center' },
  gateBody: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 21, maxWidth: 320 },
});
