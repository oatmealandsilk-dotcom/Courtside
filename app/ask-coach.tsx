import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Reanimated, { Easing, FadeIn, ReduceMotion, interpolateColor, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { goBack, useOnceInFront } from '@/lib/goBack';
// The app's own answer (always no, like every other page), not the animation library's: with the phone's Reduce Motion on,
// this page rises as it does for everyone instead of fading in (Dec 15 sweep).
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useAndroidBack } from '@/lib/androidBack';
import { useResponsive } from '@/lib/useResponsive';
import { barBackWith } from '@/features/navigation/barBack';
import { useFormKeyboard } from '@/lib/keyboardScroll';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { MediaPicker, pickFromDevice, type PickedMedia } from '@/components/MediaPicker';
import { GlideHeight, Screen } from '@/components/ui';
import { useRestKey } from '@/components/ui/restMotion';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { clearUnsentCoachQuestion, keepUnsentCoachQuestion, noteCoachQuestionAsked, peekUnsentCoachQuestion } from '@/features/coaching/unsentQuestion';
import { grownFrom, hintOf } from '@/features/coaching/coachesFirst/askBox';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import type { CoachSpecialty } from '@/data/types';
import { buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';

const SPECIALTIES: { value: CoachSpecialty; label: string }[] = [
  { value: 'serve', label: 'Serve' },
  { value: 'forehand', label: 'Forehand' },
  { value: 'backhand', label: 'Backhand' },
  { value: 'volleys', label: 'Volleys' },
  { value: 'footwork', label: 'Footwork' },
  { value: 'strategy', label: 'Strategy' },
  { value: 'mental', label: 'Mental' },
  { value: 'fitness', label: 'Fitness' },
  { value: 'juniors', label: 'Juniors' },
];

/**
 * Around the page's header: with the keyboard up, a tap on the title or the
 * space around it closes it. The back arrow inside still takes its own tap
 * first. Not a button, so a screen reader passes it by. A browser closes the
 * keyboard by itself on a tap off the box, so there it is left out.
 */
function closesKeys(header: React.ReactNode) {
  if (Platform.OS === 'web') return header;
  return <View accessible={false} onStartShouldSetResponder={() => Keyboard.isVisible()} onResponderRelease={() => Keyboard.dismiss()}>{header}</View>;
}

/** Back to where it was opened from; opened by a link or a reload, with nothing to go back to, to the Coaching tab (Dec 15 sweep: it went to the Feed). */
const leave = () => goBack('/coaches');

/** In a browser, the form starts to show this long into the growth (about when the phone's does, at 45% grown), and the box's words stay until then. */
const FORM_IN_MS = 90;

/**
 * A free, public question to every coach on CourtSide. Written like a
 * message, not filled in like a form: one line for what is wrong, room
 * beneath for the detail, a clip if you have one, and Post.
 */
export default function AskCoach() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, coaches, currentUserId } = useApp();
  // Opened from the box on the Coaching tab, the page grows out of that box:
  // it starts at the box's size and place, rounded like it, and expands to
  // the whole page while the form fades in; then the cursor is waiting.
  // On a phone this runs on the animation thread; in a browser the browser's
  // own compositor runs it (a scale, not a resize), so it never waits for the
  // page to finish drawing.
  // `box`: which box it grows out of, the grey one of the new Coaching tab (coachesFirst), so it starts in that box's
  // look; `clip`: its camera was tapped, so your videos come up as soon as the page is open.
  const { from, box, clip: camera } = useLocalSearchParams<{ from?: string; box?: string; clip?: string }>();
  const hint = hintOf(box);
  const origin = grownFrom(from);
  const hero = !!origin;
  const web = Platform.OS === 'web';
  const { isPhone } = useResponsive();
  // A question that didn't post comes back already typed (its toast's "Ask again"), and so does one left half-written.
  const [unsent] = useState(() => peekUnsentCoachQuestion(currentUserId));
  // Cleared only once shown here, and only this account's (another account's stays for its writer).
  useEffect(() => { if (unsent) clearUnsentCoachQuestion(currentUserId); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [title, setTitle] = useState(unsent?.title ?? '');
  const titleBox = useRef<TextInput>(null);
  const [body, setBody] = useState(unsent?.body ?? '');
  const [specialty, setSpecialty] = useState<CoachSpecialty>(unsent?.specialty ?? 'serve');
  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [footage, setFootage] = useState(camera === '1');
  const bodyBox = useRef<TextInput>(null);
  // On a phone the line being typed stays above the keys, as on every other form (a browser does this by itself).
  const keyboard = useFormKeyboard();
  const grow = useSharedValue(hero ? 0 : 1);
  // Opened any other way (a coach's page, "Ask again", the box half
  // scrolled away), it rises from the bottom like a sheet and drops back
  // down on close. The screen has no stock animation (see the root layout),
  // so without this it cut in and out; a browser did too, until it rose as
  // the phone does (Dec 15 sweep).
  const slide = !hero;
  const { height: screenH } = useWindowDimensions();
  // Reduce Motion: no slide. The page stays put and a plain fill of the page colour
  // fades off it (and back over it on close). Only that fill's opacity moves, never
  // the card's or a parent's, so the glass header inside is never faded.
  const still = useReducedMotion();
  const rise = useSharedValue(slide && !still ? 0 : 1);
  const cover = useSharedValue(slide && still ? 1 : 0);
  // In place: the card's resting place (and the fill's being gone) is then said by plain styles as well,
  // so a phone that drops the settled animation values (Reanimated keeps the first frame's: the card
  // below the screen, the fill over it) can never take the page away on a later re-render.
  const [risen, setRisen] = useState(false);
  useEffect(() => {
    if (!slide) return;
    const done = (finished?: boolean) => { 'worklet'; if (finished) runOnJS(setRisen)(true); };
    if (still) cover.value = withTiming(0, { duration: 200, easing: Easing.bezier(0.33, 1, 0.68, 1), reduceMotion: ReduceMotion.Never }, done);
    else rise.value = withTiming(1, { duration: 320, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }, done);
  }, [slide, still, rise, cover]);
  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const home = useSharedValue({ x: 0, y: 0, w: 1, h: 1 });
  const start = useSharedValue({ x: 0, y: 0, w: 1, h: 1 });
  const [startRect, setStartRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [placed, setPlaced] = useState(!hero);
  const root = useRef<View>(null);
  const cardRef = useRef<View>(null);
  const contentRef = useRef<View>(null);
  const ghostRef = useRef<View>(null);
  const veilRef = useRef<View>(null);
  const el = (r: React.RefObject<View | null>) => r.current as unknown as HTMLElement | null;
  const focusTitle = () => titleBox.current?.focus();
  // The page is open: the cursor is in the question, or, opened by the camera, your videos come up first and then it
  // is. Only once, and nothing is asked again if they were closed: "Choose a clip" is on the page.
  const clipAsked = useRef(false);
  const opened = () => {
    if (camera !== '1' || clipAsked.current) { focusTitle(); return; }
    clipAsked.current = true;
    pickFromDevice('video').then((picked) => {
      if (!picked || gone.current) return;
      setMedia(picked);
      focusTitle();
    }).catch((e: unknown) => showToast({ title: e instanceof Error ? e.message : 'Couldn’t open your videos.', icon: 'alert-circle-outline' }));
  };
  // In a browser the question's box grows with the words, as a phone's does (a browser's box stays two lines
  // tall otherwise, and a longer question scrolled its first line out of sight).
  useEffect(() => {
    if (!web) return;
    const box = titleBox.current as unknown as HTMLTextAreaElement | null;
    if (!box?.style) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  }, [title, web]);
  /** How far the box's words travel to the question's line, in a browser: they leave for the line they become. */
  const drop = useRef(0);
  /** The browser's version: keyframes on the compositor, forwards or backwards. Hands back what it started. */
  const playWeb = (a: { x: number; y: number; w: number; h: number }, rw: number, rh: number, backwards: boolean, done: () => void): (Animation | undefined)[] => {
    const sx = a.w / rw, sy = a.h / rh;
    // Only transform and opacity: the two things a browser animates on its
    // graphics layer, smooth even while the page underneath is still drawing.
    // (The rounded start comes from the box itself, fading on top.)
    const small = { transform: `translate(${a.x}px, ${a.y}px) scale(${sx}, ${sy})` };
    const big = { transform: 'translate(0px, 0px) scale(1, 1)' };
    const card = el(cardRef);
    if (card) card.style.transformOrigin = '0 0';
    const opts = (ms: number, delay = 0) => ({ duration: ms, delay, easing: backwards ? 'cubic-bezier(.4,0,.6,1)' : 'cubic-bezier(.2,.8,.2,1)', fill: 'both' as const });
    const run = card?.animate(backwards ? [big, small] : [small, big], opts(backwards ? 300 : 420));
    // Opening, the form starts to show early in the growth and the box's words stay until it does, so the page never
    // stands blank between the two (Dec 15 sweep: it waited 190 ms, after the words had gone).
    const form = el(contentRef)?.animate(backwards ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], opts(backwards ? 140 : 240, backwards ? 0 : FORM_IN_MS));
    const words = el(ghostRef)?.animate(backwards ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], opts(140, backwards ? 160 : FORM_IN_MS));
    const away = { transform: `translateY(${drop.current}px)` }, here = { transform: 'translateY(0px)' };
    const path = drop.current ? el(ghostRef)?.animate(backwards ? [away, here] : [here, away], opts(backwards ? 300 : 420)) : undefined;
    const veiled = el(veilRef)?.animate(backwards ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], opts(backwards ? 300 : 420));
    if (run) run.onfinish = done; else done();
    return [run, form, words, path, veiled];
  };
  const onRootLayout = () => {
    if (!hero || placed) return;
    root.current?.measureInWindow((rx, ry, rw, rh) => {
      const a = { x: origin![0] - rx, y: origin![1] - ry, w: origin![2], h: origin![3] };
      home.value = { x: 0, y: 0, w: rw, h: rh };
      start.value = a;
      setStartRect(a);
      setPlaced(true);
      if (web) return; // the effect below
      // Two frames' grace, so the form finishes drawing before the growth starts.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        // Closed already: opening now would stop it closing, and it closes only once.
        if (closing.current) return;
        grow.value = withTiming(1, { duration: 420, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }, (done) => { if (done) runOnJS(opened)(); });
      }));
    });
  };
  // In a browser the growth is set up before the page is first drawn and held on its first frame, so the whole form
  // never shows for a moment before it starts from the box; then the same two frames' grace.
  useLayoutEffect(() => {
    if (!web || !hero || !startRect) return;
    const line = el(titleBox as unknown as React.RefObject<View | null>)?.getBoundingClientRect(), top = el(root)?.getBoundingClientRect().top ?? 0;
    if (hint && line) drop.current = Math.round(line.top - top + line.height / 2 - (startRect.y + startRect.h / 2));
    const parts = playWeb(startRect, home.value.w, home.value.h, false, opened);
    parts.forEach((p) => p?.pause());
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!closing.current) parts.forEach((p) => p?.play()); }));
  }, [startRect]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!hero) { const t = setTimeout(opened, 350); return () => clearTimeout(t); } }, [hero]);
  // The corners of the box it grows from: the new tab's field, or today's pill.
  const round = hint ? radius.md : 26;
  const card = useAnimatedStyle(() => {
    if (slide) return { transform: [{ translateY: (1 - rise.value) * screenH }] };
    if (!hero || web) return {};
    const p = grow.value;
    const a = start.value, b = home.value;
    return {
      position: 'absolute',
      left: a.x + (b.x - a.x) * p,
      top: a.y + (b.y - a.y) * p,
      width: a.w + (b.w - a.w) * p,
      height: a.h + (b.h - a.h) * p,
      borderRadius: round * (1 - p),
      overflow: 'hidden',
    };
  });
  const content = useAnimatedStyle(() => ({ opacity: hero && !web ? Math.max(0, (grow.value - 0.45) / 0.55) : 1 }));
  const ghost = useAnimatedStyle(() => ({ opacity: hero && !web ? Math.max(0, 1 - grow.value * 2.5) : web ? 1 : 0 }));
  const veil = useAnimatedStyle(() => ({ opacity: slide ? 0 : hero && !web ? grow.value : 1 }));
  const closing = useRef(false);
  // The step back once it has closed is this page's own: with another page opened over it meanwhile, once it is in front again.
  const leaveOnce = useOnceInFront(leave);
  const close = () => {
    // Once: a second tap while it goes would go back a page further.
    if (closing.current) return;
    closing.current = true;
    // In a browser the phone's bar starts back as the page starts to go, so the two move together (Dec 15 sweep: it
    // slid up only once the Coaching tab had settled).
    if (web) barBackWith('/ask-coach');
    if (slide) {
      Keyboard.dismiss();
      const back = (done?: boolean) => { 'worklet'; if (done) runOnJS(leaveOnce)(); };
      if (still) cover.value = withTiming(1, { duration: 160, easing: Easing.bezier(0.4, 0, 1, 1), reduceMotion: ReduceMotion.Never }, back);
      else rise.value = withTiming(0, { duration: 260, easing: Easing.bezier(0.4, 0, 0.6, 1) }, back);
      return;
    }
    if (!hero) { leaveOnce(); return; }
    // Whichever box has the cursor, the keys go down as the page shrinks away.
    Keyboard.dismiss();
    if (web && startRect) {
      root.current?.measureInWindow((_rx, _ry, rw, rh) => playWeb(startRect, rw, rh, true, leaveOnce));
      return;
    }
    grow.value = withTiming(0, { duration: 300, easing: Easing.bezier(0.4, 0, 0.6, 1) }, (done) => { if (done) runOnJS(leaveOnce)(); });
  };
  // Android's Back closes it the same way, shrinking back into the box it grew from.
  useAndroidBack(() => { close(); return true; });
  const longEnough = (q: { title: string; body: string }) => q.title.trim().length > 10 && q.body.trim().length > 25;
  const canSubmit = longEnough({ title, body });
  // Post turns from grey to green (and back) over a moment, not in one frame (Oct 22 sweep).
  const ready = useSharedValue(canSubmit ? 1 : 0);
  // Built afresh each time it lands, on a phone, so an iPhone that drops a settled animation value can
  // never show a ready Post as grey (or a grey one as ready) on a later re-render as you type.
  const [postKey, postLanded] = useRestKey();
  const readyFirst = useRef(true);
  useEffect(() => {
    if (readyFirst.current) { readyFirst.current = false; return; }
    ready.value = withTiming(canSubmit ? 1 : 0, { duration: 200, easing: Easing.out(Easing.cubic) }, (done) => { 'worklet'; if (done) runOnJS(postLanded)(); });
  }, [canSubmit, ready, postLanded]);
  const offFill = colors.surfaceAlt, onFill = colors.brand, offInk = colors.textFaint, onInk = colors.brandInk;
  const postFill = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(ready.value, [0, 1], [offFill, onFill]) }));
  const postInk = useAnimatedStyle(() => ({ color: interpolateColor(ready.value, [0, 1], [offInk, onInk]) }));
  const arrowOn = useAnimatedStyle(() => ({ opacity: ready.value }));
  const arrowOff = useAnimatedStyle(() => ({ opacity: 1 - ready.value }));
  // A quick second tap would post it twice.
  const sent = useRef(false);
  // Left before posting, however it was left (the arrow, Android's Back, a browser's own Back): the words are kept for
  // whoever wrote them, and are there when Ask a coach opens again (one that didn't post still comes back first). Not after a post, which keeps its own if it fails.
  const gone = useRef(false);
  const writer = useRef(currentUserId);
  if (!writer.current) writer.current = currentUserId;
  const words = useRef({ title, body, specialty });
  words.current = { title, body, specialty };
  const keepWords = useRef(() => {
    const now = words.current;
    if (writer.current && (now.title.trim() || now.body.trim())) keepUnsentCoachQuestion(now, writer.current, unsent?.draft ?? true);
  }).current;
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; if (!sent.current) keepWords(); };
  }, [keepWords]);
  // On to the question once it is asked, in this page's own place: with another page opened over it by then, that one was replaced.
  const asked = useRef<string | null>(null);
  const toQuestion = useOnceInFront(() => { if (asked.current) router.replace(`/coach-question/${asked.current}`); });
  const submit = () => {
    if (!canSubmit || sent.current) return;
    sent.current = true;
    // Words CourtSide refuses (migration 117) are said here, before a clip
    // starts going up, and the question stays as you wrote it.
    void refusedAsTyped(actions.wordsRefused, () => [words.current.title, words.current.body]).then((refused) => {
      if (refused) {
        sent.current = false;
        // Left while this was being asked: the words wait for Ask a coach to open again.
        if (gone.current) keepWords();
        haptics.reject();
        showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and post again.', icon: 'alert-circle-outline', long: true });
        return;
      }
      // As it is by now: a typo put right while it was being looked at goes with it (sweep Dec 29). Cut too short to post, it stays.
      const now = words.current;
      if (!longEnough(now)) { sent.current = false; if (gone.current) keepWords(); return; }
      // Only a video goes with the question (coaches see clips, not photos), and its name only with it.
      const clip = media?.kind === 'video' ? media : null;
      const id = actions.askCoach({ title: now.title.trim(), body: now.body.trim(), specialty: now.specialty, videoUrl: clip?.uri, mediaLabel: clip?.label, clipSeconds: clip ? secondsOf(clip) : undefined });
      noteCoachQuestionAsked(id);
      // The success tick a post gives, as the page hands over to the question.
      haptics.reward();
      // Left while the words were being looked at: it posts, and the page you went to stays.
      asked.current = id;
      toQuestion();
    });
  };
  // Only coaches players can find count (a coach also holds their own page before it is listed).
  const watching = coaches.some((c) => c.listed !== false);
  const topics = SPECIALTIES.map((item) => (
    <Press key={item.value} accessibilityRole="tab" accessibilityState={{ selected: specialty === item.value }} onPress={() => setSpecialty(item.value)} hitSlop={TOPIC_REACH} style={[styles.topic, specialty === item.value && styles.topicOn]}>
      <Text style={[styles.topicText, specialty === item.value && styles.topicTextOn]}>{item.label}</Text>
    </Press>
  ));

  return (
    <View ref={root} onLayout={onRootLayout} style={StyleSheet.absoluteFill}>
    {/* Behind the growing card, the page dims into the new one. */}
    <Reanimated.View ref={veilRef} pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, veil, hero && !placed && { opacity: 0 }]} />
    <Reanimated.View ref={cardRef} style={[hero && !web ? null : StyleSheet.absoluteFill, { backgroundColor: colors.bg, overflow: 'hidden' }, card, !placed && { opacity: 0 }, slide && risen && !still && RISEN]}>
    <Reanimated.View ref={contentRef} style={[{ flex: 1 }, content]}>
    <Screen title="Ask a coach" compactTitle scroll={false} padded={false} bar={false} onBack={close} headerWrapper={closesKeys}>
      {/* A tap on anything here that is not a box or a button closes the
          keyboard, so the whole page shows again (the scroller does that for
          taps it does not hand on); on a phone, dragging the page down closes
          it too. Not in a browser, which scrolls a box into view by itself
          as you type, and that scroll would close the keyboard at once. */}
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : Platform.OS === 'android' ? 'on-drag' : 'none'} contentContainerStyle={styles.page}
        ref={keyboard.scroller} onScrollBeginDrag={keyboard.letGo} onContentSizeChange={keyboard.contentChanged}>
        {/* The two things worth knowing; no count of coaches, which said little. */}
        <Text style={styles.lead}>{watching ? 'Free and public. You get an alert when a coach answers.' : 'Free and public. Your question stays up until a coach answers.'}</Text>

        {/* What it is about: one scrolling row, no heading — the words say it.
            It hands taps on to the topics, so one tap picks one even with the keyboard up.
            In a wide browser window they wrap onto a second row instead, every one in sight: a mouse cannot
            scroll a sideways row (Dec 15 sweep: Juniors ran past the column's edge). */}
        {web && !isPhone ? <View style={[styles.topics, styles.topicsWrapped]}>{topics}</View> : (
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topics} style={styles.topicsWrap}>
            {topics}
          </ScrollView>
        )}

        {/* The question, large, then the detail beneath a hairline: written, not filled in. */}
        <View style={styles.sheet}>
          <TextInput
            ref={titleBox}
            onFocus={web ? undefined : () => keyboard.reveal(titleBox.current)}
            value={title}
            onChangeText={setTitle}
            // The same words as the Coaching tab's box this page grows out of, so the hand-off reads as one box.
            placeholder={hint ?? 'Your question'}
            placeholderTextColor={colors.textFaint}
            multiline
            // A browser's box starts one line tall (it grows with the words in the effect above).
            {...(web ? ({ rows: 1 } as object) : null)}
            maxLength={140}
            returnKeyType="next"
            blurOnSubmit
            onSubmitEditing={() => bodyBox.current?.focus()}
            accessibilityLabel="Your question"
            style={styles.question}
          />
          <View style={styles.rule} />
          <TextInput
            ref={bodyBox}
            onFocus={web ? undefined : () => keyboard.reveal(bodyBox.current)}
            value={body}
            onChangeText={setBody}
            placeholder="Details (a sentence or two)"
            placeholderTextColor={colors.textFaint}
            multiline
            textAlignVertical="top"
            accessibilityLabel="The detail"
            style={styles.detail}
          />
          <View style={styles.rule} />
          {/* "Add a clip" opens into the picker with a smooth height change, the picker fading in. */}
          <GlideHeight>
          {footage || media ? (
            <Reanimated.View entering={FadeIn.duration(220)} style={styles.footage}>
              <MediaPicker value={media} onChange={setMedia} noCover selection="video" label="Choose a clip" />
            </Reanimated.View>
          ) : (
            <Press accessibilityRole="button" accessibilityLabel="Add a clip" onPress={() => setFootage(true)} style={styles.addRow}>
              <Ionicons name="videocam-outline" size={20} color={colors.text} />
              <Text style={styles.addText}>Add a clip</Text>
              <Text style={styles.addNote}>Optional</Text>
            </Press>
          )}
          </GlideHeight>
        </View>

        <View style={styles.foot}>
          <Text style={styles.footNote}>{canSubmit ? 'Coaches see your level with it.' : !title.trim() ? 'Write your question to post.' : title.trim().length <= 10 ? 'A few more words on what is wrong.' : 'A little more detail, so the answer can be specific.'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Post to coaches" accessibilityState={{ disabled: !canSubmit }} disabled={!canSubmit} onPress={submit} style={({ pressed }) => [styles.postPress, pressed && canSubmit && { opacity: 0.85 }]}>
            <Reanimated.View key={postKey} style={[styles.post, postFill]}>
              <Reanimated.Text style={[styles.postText, postInk]}>Post</Reanimated.Text>
              <View style={styles.arrow}>
                <Reanimated.View style={[StyleSheet.absoluteFill, arrowOff]}><Ionicons name="arrow-forward" size={16} color={colors.textFaint} /></Reanimated.View>
                <Reanimated.View style={[StyleSheet.absoluteFill, arrowOn]}><Ionicons name="arrow-forward" size={16} color={colors.brandInk} /></Reanimated.View>
              </View>
            </Reanimated.View>
          </Pressable>
        </View>
      </ScrollView>
    </Screen>
    </Reanimated.View>
    {slide && still ? <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, coverStyle, risen && UNCOVERED]} /> : null}
    </Reanimated.View>
    {/* The box it grew from, fading as the page opens out of it. */}
    {hero && startRect ? (
      <Reanimated.View ref={ghostRef} pointerEvents="none" style={[styles.ghost, { left: startRect.x, top: startRect.y, width: startRect.w, height: startRect.h }, hint && styles.ghostField, ghost]}>
        {hint ? <>
          <Text {...oneLine(TextScale.TITLE)} style={styles.ghostHint}>{hint}</Text>
          <Ionicons name="videocam-outline" size={22} color={colors.text} style={styles.ghostCamera} />
        </> : <Text style={styles.ghostText}>Your question</Text>}
      </Reanimated.View>
    ) : null}
    </View>
  );
}

/** How long a picked clip runs: said by the phone, or on the end of its label in a browser ("Serve · 0:24"). */
function secondsOf(clip: PickedMedia): number | undefined {
  if (clip.seconds) return clip.seconds;
  const said = clip.label.match(/(\d+):(\d{2})$/);
  return said ? Number(said[1]) * 60 + Number(said[2]) : undefined;
}

/** The card and the fill at rest once the page is in: after the animated styles, so they win at rest. */
const RISEN = { transform: [{ translateY: 0 }] };
const UNCOVERED = { opacity: 0 } as const;

/** Dec 22 polish: a topic is 32 tall; 6 above and below brings it to 44 for the finger, and 3 a side just meets the chip
 *  beside it (6 apart) without taking its taps. */
const TOPIC_REACH = { top: 6, bottom: 6, left: 3, right: 3 };

const styleDefinitions = StyleSheet.create({
  page: { paddingBottom: spacing.xxl },
  ghost: { position: 'absolute', justifyContent: 'center', paddingLeft: spacing.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  ghostText: { ...typography.body, fontSize: 16, color: colors.textFaint },
  // The new Coaching tab's grey field (coachesFirst/AskField), to the point.
  ghostField: { borderRadius: radius.md, borderWidth: 0, backgroundColor: colors.surfaceAlt, paddingRight: 50 },
  ghostHint: { ...font('400'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.textFaint },
  ghostCamera: { position: 'absolute', right: 14, top: 13 },
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  topicsWrap: { flexGrow: 0 },
  topics: { flexDirection: 'row', gap: 6, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  topicsWrapped: { flexWrap: 'wrap' },
  topic: { height: 32, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  topicOn: { backgroundColor: colors.text, borderColor: colors.text },
  topicText: { ...typography.smallStrong, color: colors.text },
  topicTextOn: { color: colors.bg },
  // One sheet of paper: the question in large type, hairlines between the parts.
  sheet: { marginHorizontal: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  // No browser focus ring in a browser: the sheet is the box, as in every other field.
  question: { ...typography.title, color: colors.text, paddingVertical: spacing.md, lineHeight: 30, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  detail: { ...typography.body, color: colors.text, lineHeight: 23, minHeight: 150, paddingVertical: spacing.md, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  footage: { paddingVertical: spacing.md },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 14 },
  addText: { ...typography.bodyStrong, color: colors.text },
  addNote: { ...typography.small, color: colors.textFaint, marginLeft: 'auto' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  footNote: { ...typography.small, color: colors.textFaint, flex: 1, lineHeight: 18 },
  postPress: { borderRadius: buttonShape.radius, ...buttonShape.curve },
  post: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 20, borderRadius: buttonShape.radius, ...buttonShape.curve },
  postText: { ...typography.bodyStrong },
  arrow: { width: 16, height: 16 },
});
