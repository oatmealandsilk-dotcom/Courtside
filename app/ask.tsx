import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DragSheet } from '@/components/DragSheet';
import { Field } from '@/components/ui';
import { Chips, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { TOPIC_META } from '@/components/QuestionCard';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { clearUnsentThread, peekUnsentThread } from '@/features/community/unsentThread';
import { WebHitLayer } from '@/components/WebHitLayer';
import { confirm } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import type { QuestionTopic } from '@/data/types';
import { colors, spacing, typography } from '@/theme';
import { goBack } from '@/lib/goBack';
import { hashtagsIn } from '@/features/feed/tags';

const TOPICS = Object.keys(TOPIC_META) as QuestionTopic[];

/**
 * Ask the room, as a card that rises two-thirds of the way up with the page
 * you came from still showing above it. The handle drags it fully open or
 * all the way closed — nothing in between.
 */
export default function Ask() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  // On Clean the white boxes all but vanished on the white sheet: a thin outline there only (Nov 3).
  const edged = useTheme().theme === 'clean';
  // A thread that didn't post comes back already typed (its toast's "Post again").
  const [unsent] = useState(peekUnsentThread);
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
  const pollOk = !poll || poll.filter((o) => o.trim()).length >= 2;

  const canSubmit = title.trim().length >= 3 && !!topic && pollOk;

  // A quick second tap would post it twice.
  const [checking, setChecking] = useState(false);
  const submit = () => {
    if (!canSubmit || !topic || checking || posted) return;
    setChecking(true);
    // Words CourtSide refuses (migration 117) are said here, and the card
    // stays open with what you wrote, to change and post again.
    void actions.wordsRefused([title, body, ...(poll ?? [])]).then((refused) => {
      setChecking(false);
      if (refused) {
        haptics.reject();
        showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and post again.', icon: 'alert-circle-outline', long: true });
        return;
      }
      const id = actions.addQuestion({
        title: title.trim(),
        body: body.trim(),
        topic,
        tags: hashtagsIn(body),
        poll: poll ?? undefined,
      });
      setPosted(id);
      setCloseSignal((n) => n + 1);
    });
  };

  // Closing with a question typed (the ×, a drag down, a tap on the page outside, Escape, Android's Back) asks before it
  // is thrown away; an empty card closes as before (sweep Dec 15). While it is being posted, the card stays until it is.
  const typed = !!title.trim() || !!body.trim() || !!poll?.some((o) => o.trim());
  const close = () => setCloseSignal((n) => n + 1);
  const mayClose = (): boolean => {
    if (checking) return false;
    if (posted || !typed) return true;
    confirm({ title: 'Discard your question?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: close });
    return false;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;

  return (
    <DragSheet fitContent
      closeSignal={closeSignal}
      onDismissed={() => (posted ? router.replace(`/question/${posted}`) : goBack())}
      beforeClose={() => guard.current()}
      header={<SheetTitle title="Ask the room" line="Players and coaches can answer. Everyone sees it." lines={2} onClose={() => { if (guard.current()) close(); }} />}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={formBody} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}>
          <Section title="Your question">
            {/* The most the database keeps (300 for the question, 10,000 for the details): longer looked posted and was lost. */}
            {/* Grows up to three lines, so a long question never runs off the edge (Dec 15, fix 10). */}
            <Field soft edged={edged} growTo={3} value={title} onChangeText={setTitle} placeholder={edged ? 'What do you want to know?' : undefined} accessibilityLabel="Your question" maxLength={300} />
          </Section>
          <Section title="Topic">
            <Chips options={TOPICS.map((t) => ({ value: t, label: TOPIC_META[t].label }))} value={topic} onChange={(t) => { if (t) setTopic(t); }} />
          </Section>
          <Section title="Details">
            <Field soft edged={edged} value={body} onChangeText={setBody} placeholder="Optional" accessibilityLabel="Details" multiline minHeight={96} mentions maxLength={10000} />
          </Section>
          {poll ? (
            <Section title="Poll" right={<Pressable accessibilityRole="button" accessibilityLabel="Remove the poll" hitSlop={REMOVE_SLOP} onPress={() => setPoll(null)}><WebHitLayer slop={REMOVE_SLOP} /><Text style={styles.remove}>Remove</Text></Pressable>}>
              {poll.map((option, i) => (
                <Field key={i} soft value={option} onChangeText={(v) => setPoll((p) => p && p.map((o, j) => (j === i ? v.slice(0, 80) : o)))} placeholder={`Option ${i + 1}`} />
              ))}
              {poll.length < 4 ? (
                <Pressable accessibilityRole="button" hitSlop={ADD_OPTION_SLOP} onPress={() => setPoll((p) => (p && p.length < 4 ? [...p, ''] : p))} style={styles.link}>
                  <WebHitLayer slop={ADD_OPTION_SLOP} />
                  <Ionicons name="add" size={18} color={colors.brand} /><Text style={styles.linkText}>Add an option</Text>
                </Pressable>
              ) : null}
            </Section>
          ) : (
            <Pressable accessibilityRole="button" hitSlop={ADD_POLL_SLOP} onPress={() => setPoll(['', ''])} style={styles.link}>
              <WebHitLayer slop={ADD_POLL_SLOP} />
              <Ionicons name="stats-chart-outline" size={17} color={colors.brand} />
              <Text style={styles.linkText}>Add a poll</Text>
            </Pressable>
          )}
          <Submit label="Post to the room" onPress={submit} disabled={!canSubmit} busy={checking} waiting={title.trim().length < 3 ? 'Write your question first' : !topic ? 'Pick a topic first' : 'Fill in two poll options'} />
        </ScrollView>
      </KeyboardAvoidingView>
    </DragSheet>
  );
}

// The poll's small words to 44pt tall, reaching only into the empty room around them, never over a field:
// Remove (16pt) up into the 20 between parts and down to the first option; Add an option (26pt, right under the last
// option) only down; Add a poll (26pt) a little either way.
const REMOVE_SLOP = { top: 20, bottom: 8, left: 8, right: 8 } as const;
const ADD_OPTION_SLOP = { top: 0, bottom: 18, left: 8, right: 8 } as const;
const ADD_POLL_SLOP = { top: 8, bottom: 10, left: 8, right: 8 } as const;

const styleDefinitions = StyleSheet.create({
  remove: { ...typography.smallStrong, color: colors.textMuted },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4, marginTop: -spacing.sm },
  linkText: { ...typography.smallStrong, color: colors.brand },
});
