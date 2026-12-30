import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Press } from '@/components/Press';
import { DragSheet } from '@/components/DragSheet';
import { Avatar, Button, Field } from '@/components/ui';
import { SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import type { User } from '@/data/types';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { afterReport } from '@/features/moderation/reportThanks';
import { HIT_NOTE_MAX, cleanHitNote, hitNoteAudience } from '@/features/players/hitNote';
import { confirmReport } from '@/lib/confirm';
import { goBack, useStillInFront } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * The short note while you're up to hit (Dec 27, owner: "like Instagram we can add a short note"; migration 270).
 * /hit-note: write yours, change it or take it off. /hit-note?user=…: read someone's whole, and answer it.
 */
export default function HitNoteSheet() {
  const { user: id } = useLocalSearchParams<{ user?: string }>();
  const { currentUser, users } = useApp();
  const who = typeof id === 'string' && id && id !== currentUser?.id ? users.find((u) => u.id === id) : undefined;
  if (typeof id === 'string' && id && id !== currentUser?.id) return <ReadNote who={who} />;
  return <WriteNote me={currentUser} />;
}

function WriteNote({ me }: { me: User | null }) {
  const styles = useThemedStyles(styleDefinitions);
  const { hitNotes, actions } = useApp();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const [was, setWas] = useState(() => (me ? hitNotes[me.id] ?? '' : ''));
  const [words, setWords] = useState(was);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [contentH, setContentH] = useState(0);
  const keyboard = useFormKeyboard();
  const input = useRef<TextInput>(null);
  // The keyboard comes once the sheet is up, never during its rise.
  useEffect(() => { const t = setTimeout(() => input.current?.focus(), 350); return () => clearTimeout(t); }, []);
  const note = cleanHitNote(words);
  const newest = useRef(note);
  newest.current = note;

  const save = async (next: string | null) => {
    if (saving) return;
    setSaving(true);
    setError('');
    const asked = newest.current;
    const saved = await actions.saveHitNote(next);
    setSaving(false);
    if (saved === 'saved') {
      haptics.commit();
      // Typed on while it was going: it stays open with those words, Save ready, rather than closing without them (sweep Dec 30).
      if (newest.current === asked) close(); else setWas(next ?? '');
      return;
    }
    haptics.reject();
    setError(saved === 'blocked' ? BLOCKED_WORDS_NOTE : saved === 'not-up' ? 'You’re not up to hit any more. Turn it on first.' : 'That didn’t save. Check your connection and try again.');
  };

  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack()} peekFraction={0.8} waitForFit contentHeight={contentH || undefined}
      header={<SheetTitle title={was ? 'Your note' : 'Add a note'} line={me ? hitNoteAudience(me) : undefined} lines={2} onClose={close} />}>
      <KeyboardScrollContext.Provider value={keyboard.reveal}>
        <ScrollView ref={keyboard.scroller} contentContainerStyle={formBody} keyboardShouldPersistTaps="handled" onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_, h) => { keyboard.contentChanged(); const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
          <View style={styles.box}>
            <Field soft inputRef={input} accessibilityLabel="Your note" value={words} onChangeText={(t) => { setWords(t); if (error) setError(''); }} placeholder="After 6, anyone 3.5?" maxLength={HIT_NOTE_MAX} onSubmitEditing={() => { if (note && note !== was) void save(note); }} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, !!error && styles.error]}>{error || `${words.length}/${HIT_NOTE_MAX}`}</Text>
          </View>
          <Submit label={was ? 'Save' : 'Add note'} onPress={() => { void save(note); }} disabled={!note || note === was} busy={saving} busyLabel="Saving…" />
          {was ? <Quiet label="Remove note" onPress={() => { void save(null); }} /> : null}
        </ScrollView>
      </KeyboardScrollContext.Provider>
    </DragSheet>
  );
}

function ReadNote({ who }: { who?: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const { hitNotes, actions } = useApp();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const [contentH, setContentH] = useState(0);
  const [opening, setOpening] = useState(false);
  const inFront = useStillInFront();
  // Held as it was opened, so it does not vanish mid-read as they stop being up.
  const [note] = useState(() => (who ? hitNotes[who.id] : undefined));
  const first = who?.name.split(' ')[0] ?? '';

  const message = async () => {
    if (!who || opening) return;
    setOpening(true);
    try {
      const lock = actions.canMessage(who.id) ? null : await actions.messageLock(who.id);
      // Closed while that was being asked: the page you went to stays.
      if (!inFront()) return;
      if (lock) { showToast({ title: lock, icon: 'lock-closed-outline', long: true }); return; }
      router.replace(`/messages/${actions.openConversationWith(who.id)}`);
    } finally { setOpening(false); }
  };

  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack()} peekFraction={0.8} waitForFit contentHeight={contentH || undefined}
      header={<SheetTitle title={who ? `${first}’s note` : 'Note'} onClose={close} />}>
      <ScrollView contentContainerStyle={formBody} onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {who && note ? (
          <>
            <View style={styles.said}>
              <Avatar name={who.name} seed={who.avatarSeed} uri={who.avatarUrl} size={44} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.words}>{note}</Text>
            </View>
            <View style={styles.buttons}>
              <Button label={`Message ${first}`} onPress={() => { void message(); }} loading={opening} full />
              <Button label="See profile" variant="secondary" onPress={() => router.replace(`/user/${who.id}`)} full />
            </View>
            <Quiet label="Report note" onPress={() => confirmReport('note', () => { afterReport(actions.reportHitNote(who.id), who, actions); close(); })} />
          </>
        ) : (
          <>
            <Text style={styles.gone}>This note is gone. They’re no longer up to hit.</Text>
            <View style={styles.buttons}><Button label="Close" variant="secondary" onPress={close} full /></View>
          </>
        )}
      </ScrollView>
    </DragSheet>
  );
}

/** The quiet way out, under the buttons: words alone, the size of a finger. */
function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={styles.quiet}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>{label}</Text>
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  box: { gap: spacing.sm },
  small: { ...typography.small, color: colors.textMuted },
  error: { color: colors.danger },
  said: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { ...typography.heading, ...font('500'), color: colors.text, flex: 1 },
  buttons: { gap: spacing.sm },
  gone: { ...typography.body, color: colors.textMuted },
  quiet: { alignSelf: 'center', minHeight: 44, paddingHorizontal: spacing.xl, justifyContent: 'center', marginTop: -spacing.sm },
  quietText: { ...typography.smallStrong, color: colors.textMuted },
});
