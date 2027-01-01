import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { DragSheet } from '@/components/DragSheet';
import { Field, GlideHeight } from '@/components/ui';
import { Image as ExpoImage } from 'expo-image';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { pickFromDevice } from '@/components/MediaPicker';
import { PRESS_DIM } from '@/theme/press';
import { Chips, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { TOPIC_META } from '@/components/QuestionCard';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { clearUnsentThread, peekUnsentThread } from '@/features/community/unsentThread';
import { WebHitLayer } from '@/components/WebHitLayer';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import type { Question, QuestionTopic } from '@/data/types';
import { colors, radius, spacing, typography } from '@/theme';
import { goBack, useTabLeave } from '@/lib/goBack';
import { hashtagsIn } from '@/features/feed/tags';
import { cutWords } from '@/lib/cutWords';

const TOPICS = Object.keys(TOPIC_META) as QuestionTopic[];

/**
 * Ask the room, as a card that rises two-thirds of the way up with the page
 * you came from still showing above it. The handle drags it fully open or
 * all the way closed — nothing in between.
 */
export default function Ask() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, currentUserId } = useApp();
  // On Clean the white boxes all but vanished on the white sheet: a thin outline there only (Nov 3).
  const edged = useTheme().theme === 'clean';
  // A thread that didn't post comes back already typed (its toast's "Post again").
  const [unsent] = useState(() => peekUnsentThread(currentUserId));
  useEffect(() => { clearUnsentThread(); }, []);
  const [title, setTitle] = useState(unsent?.title ?? '');
  const [body, setBody] = useState(unsent?.body ?? '');
  // Opened from an empty topic in Discussions ("Ask a question") or after logging a session: that topic, picked.
  const asked = useLocalSearchParams<{ topic?: string }>().topic;
  // Anywhere else, none: it used to start on Gear, so threads landed under Gear by accident (owner, Dec 14: "Start a new thread with no topic picked?" Yes).
  // Only a real topic: `in` would also take a name every object has (?topic=constructor).
  const [topic, setTopic] = useState<QuestionTopic | undefined>(unsent?.topic ?? (asked && (TOPICS as string[]).includes(asked) ? (asked as QuestionTopic) : undefined));
  const [closeSignal, setCloseSignal] = useState(0);
  const [posted, setPosted] = useState<string | null>(null);
  // A poll: off until asked for, then two options to start, up to four.
  const [poll, setPoll] = useState<string[] | null>(unsent?.poll ?? null);
  // One choice written twice, capitals and spaces aside ("Natural gut", "natural gut"), would split its votes (sweep Dec 29).
  const choices = (poll ?? []).map((o) => o.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean);
  const sameTwice = new Set(choices).size < choices.length;
  const pollOk = !poll || (choices.length >= 2 && !sameTwice);
  // A photo or video with the thread (owner, Dec 22: "I think u should be able to add video to discussion thread" /
  // "Or picture"), one of either, from this device; addQuestion uploads it before the thread is saved.
  const [media, setMedia] = useState<Question['media'] | null>(unsent?.media ?? null);
  const [picking, setPicking] = useState<'photo' | 'video' | null>(null);
  const pick = async (kind: 'photo' | 'video') => {
    if (picking) return;
    setPicking(kind);
    try {
      const got = await pickFromDevice(kind);
      if (got?.uri) { haptics.tap(); setMedia({ kind: got.kind, url: got.uri, thumb: got.thumbnailUrl ?? (got.kind === 'photo' ? got.uri : undefined) }); }
    } catch (err) {
      showToast({ title: kind === 'video' ? 'Couldn’t add that video' : 'Couldn’t add that photo', body: err instanceof Error ? err.message : undefined, icon: 'alert-circle-outline' });
    } finally { setPicking(null); }
  };

  const canSubmit = title.trim().length >= 3 && !!topic && pollOk;

  // On a phone the sheet opens as tall as the empty form, so its button shows whole (it opened with the button half under
  // the screen's foot). Measured once: a poll or a photo added later scrolls inside it.
  const [contentH, setContentH] = useState(0);

  // A quick second tap would post it twice.
  const [checking, setChecking] = useState(false);
  // The boxes once the words have been looked at, not as they were at the tap: a typo put right meanwhile was dropped (sweep Dec 29).
  const boxes = useRef({ words: [] as string[], add: (): string | null => null });
  boxes.current = {
    words: [title, body, ...(poll ?? [])],
    add: () => (!canSubmit || !topic ? null : actions.addQuestion({ title: title.trim(), body: body.trim(), topic, tags: hashtagsIn(body), poll: poll ?? undefined, media: media ?? undefined })),
  };
  const submit = () => {
    if (!canSubmit || !topic || checking || posted) return;
    setChecking(true);
    // Words CourtSide refuses (migration 117) are said here, and the card
    // stays open with what you wrote, to change and post again.
    void refusedAsTyped(actions.wordsRefused, () => boxes.current.words).then((refused) => {
      setChecking(false);
      if (refused) {
        haptics.reject();
        showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and post again.', icon: 'alert-circle-outline', long: true });
        return;
      }
      const id = boxes.current.add();
      // Changed to something that can't be posted (the question taken out): the card stays, with Post greyed.
      if (!id) return;
      setPosted(id);
      setCloseSignal((n) => n + 1);
    });
  };

  // Closing with a question typed (the ×, a drag down, a tap on the page outside, Escape, Android's Back) asks before it
  // is thrown away; an empty card closes as before (sweep Dec 15). While it is being posted, the card stays until it is.
  const typed = !!title.trim() || !!body.trim() || !!poll?.some((o) => o.trim()) || !!media;
  const close = () => setCloseSignal((n) => n + 1);
  const mayClose = (then: () => void = close): boolean => {
    if (checking) return false;
    if (posted || !typed) return true;
    confirm({ title: 'Discard your question?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: then });
    return false;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;
  // A click on a tab in the side menu (a computer) asks the same, and Discard goes on to that tab (useTabLeave).
  useTabLeave((go) => !guard.current(go));

  return (
    <DragSheet fitContent peekFraction={0.86} contentHeight={contentH || undefined} waitForFit
      closeSignal={closeSignal}
      onDismissed={() => (posted ? router.replace(`/question/${posted}`) : goBack())}
      beforeClose={() => guard.current()}
      header={<SheetTitle title="Ask the community" line="Players and coaches can answer. Everyone sees it." lines={2} onClose={() => { if (guard.current()) close(); }} />}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={formBody} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} onContentSizeChange={(_, h) => { if (!contentH) setContentH(Math.ceil(h)); }}>
          <Section title="Your question">
            {/* The most the database keeps (300 for the question, 10,000 for the details): longer looked posted and was lost. */}
            {/* Grows up to three lines, so a long question never runs off the edge (Dec 15, fix 10). */}
            <Field soft edged={edged} growTo={3} value={title} onChangeText={setTitle} placeholder="What do you want to know?" accessibilityLabel="Your question" maxLength={300} />
          </Section>
          <Section title="Details">
            <Field soft edged={edged} value={body} onChangeText={setBody} placeholder="Optional" accessibilityLabel="Details" multiline minHeight={96} mentions maxLength={10000} />
          </Section>
          {/* What goes with the words: the photo or video, then the poll, each easing in where it will sit. */}
          <GlideHeight contentStyle={styles.extras}>
            {media ? (
              <Reanimated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(140)} style={styles.media}>
                {media.thumb ? <ExpoImage source={{ uri: media.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <View style={[StyleSheet.absoluteFill, styles.mediaBlank]} />}
                {media.kind === 'video' ? <View style={styles.play}><Ionicons name="play" size={22} color={colors.onMedia} /></View> : null}
                <Press accessibilityRole="button" accessibilityLabel={media.kind === 'video' ? 'Remove the video' : 'Remove the photo'} hitSlop={10} onPress={() => { haptics.untap(); setMedia(null); }} style={styles.unpick}>
                  <Ionicons name="close" size={16} color={colors.onMedia} />
                </Press>
              </Reanimated.View>
            ) : null}
            {poll ? (
              <Section title="Poll" right={<Press reach={false} accessibilityRole="button" accessibilityLabel="Remove the poll" hitSlop={REMOVE_SLOP} onPress={() => setPoll(null)}><WebHitLayer slop={REMOVE_SLOP} /><Text style={styles.remove}>Remove</Text></Press>}>
                {poll.map((option, i) => (
                  <Field key={i} soft value={option} onChangeText={(v) => setPoll((p) => p && p.map((o, j) => (j === i ? cutWords(v, 80) : o)))} placeholder={`Option ${i + 1}`} />
                ))}
                {poll.length < 4 ? (
                  <Press reach={false} accessibilityRole="button" hitSlop={ADD_OPTION_SLOP} onPress={() => setPoll((p) => (p && p.length < 4 ? [...p, ''] : p))} style={styles.link}>
                    <WebHitLayer slop={ADD_OPTION_SLOP} />
                    <Ionicons name="add" size={18} color={colors.brand} /><Text style={styles.linkText}>Add an option</Text>
                  </Press>
                ) : null}
            </Section>
          ) : null}
            {/* Add to it: photo, video, poll, one row of pills under the words (a pill is something to press). Each goes
                once it is on the thread; with all of them on, the row goes too. */}
            {!media || !poll ? (
              <View style={styles.addRow}>
                {!media ? (
                  <>
                    <AddPill icon="image-outline" label="Photo" spoken="Add a photo" busy={picking === 'photo'} onPress={() => void pick('photo')} />
                    <AddPill icon="videocam-outline" label="Video" spoken="Add a video" busy={picking === 'video'} onPress={() => void pick('video')} />
                  </>
                ) : null}
                {!poll ? <AddPill icon="stats-chart-outline" label="Poll" spoken="Add a poll" onPress={() => setPoll(['', ''])} /> : null}
              </View>
            ) : null}
          </GlideHeight>
          <Section title="Topic">
            <Chips options={TOPICS.map((t) => ({ value: t, label: TOPIC_META[t].label }))} value={topic} onChange={(t) => { if (t) setTopic(t); }} />
          </Section>
          <Submit label="Post to the room" onPress={submit} disabled={!canSubmit} busy={checking} waiting={title.trim().length < 3 ? 'Write your question first' : !topic ? 'Pick a topic first' : sameTwice ? 'Two options are the same' : 'Fill in two poll options'} />
        </ScrollView>
      </KeyboardAvoidingView>
    </DragSheet>
  );
}

// The poll's small words to 44pt tall, reaching only into the empty room around them, never over a field:
// Remove (16pt) up into the 20 between parts and down to the first option; Add an option (26pt, right under the last
// option) only down.
const REMOVE_SLOP = { top: 20, bottom: 8, left: 8, right: 8 } as const;
const ADD_OPTION_SLOP = { top: 0, bottom: 18, left: 8, right: 8 } as const;

/** One thing to add to the thread: an icon and a word on a soft pill, 44pt tall. */
function AddPill({ icon, label, spoken, busy = false, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; spoken: string; busy?: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} accessibilityState={{ busy }} disabled={busy} onPress={onPress} style={({ pressed }) => [styles.addPill, (pressed || busy) && { opacity: PRESS_DIM }]}>
      <Ionicons name={icon} size={18} color={colors.brand} />
      <Text style={styles.addPillText}>{label}</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  extras: { gap: spacing.lg },
  // The picture as it will sit on the thread: wide, its corners the thread's own.
  media: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  mediaBlank: { backgroundColor: colors.surfaceAlt },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  unpick: { position: 'absolute', top: spacing.sm, right: spacing.sm, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  addPillText: { ...typography.smallStrong, color: colors.text },
  remove: { ...typography.smallStrong, color: colors.textMuted },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4, marginTop: -spacing.sm },
  linkText: { ...typography.smallStrong, color: colors.brand },
});
