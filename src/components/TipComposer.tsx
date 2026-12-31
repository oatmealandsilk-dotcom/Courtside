import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { corner } from '@/theme/look';
import { PickBox, PickFill, PickWords } from '@/components/PickEase';
import { Press } from '@/components/Press';

/** Tips and the AI coach box stop here; a coach's answer to a booking passes its own, longer limit. */
const MAX = 500;

/**
 * A box to write in, with a small Send pill tucked in its corner that wakes
 * up once there is something to send: a shade off the page, no outline.
 * Tips use it (the feed's tip page and the board), and so does the AI coach.
 */
export function TipComposer({ onSubmit, onSent, initial = '', placeholder = 'Your tip', accessibilityLabel = 'Your tip', maxLength = MAX, line = false, waiting = false, onText }: {
  onSubmit: (body: string) => Promise<void> | void;
  onSent?: () => void;
  /** Text to start with (a suggestion tapped above it). */
  initial?: string;
  placeholder?: string;
  /** What a screen reader calls the box: a tip by default, but the same box takes a coach's answer and an AI coach question. */
  accessibilityLabel?: string;
  /** How many characters the box takes: 500 for a tip unless a screen says otherwise. */
  maxLength?: number;
  /**
   * One line, like Messages' box (Oct 25, "D all for less ai", item 9: the AI coach): a rounded field with a
   * hairline that grows with the words, and a round Send arrow at its end instead of the Send pill under it.
   */
  line?: boolean;
  /** The last words sent are still being answered (the AI coach): Send waits, typing does not. */
  waiting?: boolean;
  /** What is in the box, as it changes. */
  onText?: (text: string) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const input = useRef<TextInput>(null);
  const reveal = useRevealOnFocus();
  const [body, setBody] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = body.trim();
  const ready = !!text && !busy && !waiting;
  // Its Send keeps its color while the words go, the spinner in place of its own.
  const awake = ready || busy;
  const [focused, setFocused] = useState(false);
  // The one-line box grows with the words in a browser too, as a phone's does by itself (to its maxHeight, then it scrolls).
  useEffect(() => {
    if (Platform.OS !== 'web' || !line) return;
    const box = input.current as unknown as HTMLTextAreaElement | null;
    if (!box?.style) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  }, [body, line]);
  useEffect(() => { onText?.(body); }, [body, onText]);
  const typedNow = useRef(body);
  typedNow.current = body;
  const send = async () => {
    if (!ready) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit(text);
      // Emptied of what went; words typed while it was going stay (sweep Dec 30).
      setBody((now) => (now.trim() === text ? '' : now));
      if (typedNow.current.trim() === text) input.current?.blur();
      onSent?.();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'That did not send. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const left = body.length > maxLength - Math.max(80, maxLength * 0.1) ? `${maxLength - body.length} left` : '';
  if (line) return (
    <View style={styles.wrap}>
      <View style={styles.lineBox}>
        <TextInput
          ref={input}
          value={body}
          onChangeText={setBody}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          multiline
          // A browser's box starts one line tall, as Messages' does.
          {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
          // Return sends in a browser, Shift and Return starts a new line, as in Messages.
          onKeyPress={Platform.OS === 'web' ? (e) => {
            const key = e.nativeEvent as unknown as { key: string; keyCode?: number; shiftKey?: boolean; isComposing?: boolean };
            // Not the Enter that picks a Chinese, Japanese or Korean word (Safari marks that one only by 229).
            if (key.key !== 'Enter' || key.shiftKey || key.isComposing || key.keyCode === 229) return;
            (e as unknown as { preventDefault: () => void }).preventDefault();
            void send();
          } : undefined}
          enterKeyHint={Platform.OS === 'web' ? 'send' : undefined}
          maxLength={maxLength}
          accessibilityLabel={accessibilityLabel}
          onFocus={() => reveal(input.current as unknown as Parameters<typeof reveal>[0])}
          style={styles.lineInput}
        />
        <Press
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !ready, busy }}
          disabled={!ready}
          onPress={send}
          hitSlop={6}
          style={styles.lineSend}
        >
          <PickFill on={awake} style={styles.lineSendOn} />
          {busy ? <ActivityIndicator size="small" color={colors.brandInk} /> : <Ionicons name="arrow-up" size={18} color={ready ? colors.brandInk : colors.textFaint} />}
        </Press>
      </View>
      {left ? <Text style={[styles.left, styles.lineLeft]}>{left}</Text> : null}
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
  return (
    <View style={styles.wrap}>
      <PickBox style={[styles.box, focused && styles.boxFocused]}>
        <TextInput
          ref={input}
          value={body}
          onChangeText={setBody}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          multiline
          maxLength={maxLength}
          accessibilityLabel={accessibilityLabel}
          onFocus={() => { setFocused(true); reveal(input.current as unknown as Parameters<typeof reveal>[0]); }}
          onBlur={() => setFocused(false)}
          style={styles.input}
        />
        <View style={styles.foot}>
          <Text style={styles.left}>{left}</Text>
          <Press
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !ready, busy }}
            disabled={!ready}
            onPress={send}
            hitSlop={6}
            style={styles.send}
          >
            <PickFill on={awake} style={styles.sendOn} />
            {busy ? <ActivityIndicator size="small" color={colors.bg} /> : <PickWords style={[styles.sendText, !ready && styles.sendTextOff]}>Send</PickWords>}
          </Press>
        </View>
      </PickBox>
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm },
  box: { borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  boxFocused: { borderColor: colors.borderStrong },
  input: { ...typography.body, color: colors.text, minHeight: 72, maxHeight: 180, paddingTop: 0, paddingBottom: 0, textAlignVertical: 'top', ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', resize: 'none' } as object) : null) },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: spacing.xs },
  left: { ...typography.caption, color: colors.textFaint },
  send: { minWidth: 72, height: buttonShape.smallHeight, paddingHorizontal: 16, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  // In ink once there is something to send, as every main button is.
  sendOn: { borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text },
  sendText: { fontSize: 14, ...font('600'), color: colors.bg },
  sendTextOff: { color: colors.textFaint },
  error: { ...typography.small, color: colors.danger, paddingHorizontal: spacing.sm },
  // The one-line box (`line`): Messages' rounded field, flat, with a hairline; the words and the arrow share its foot.
  lineBox: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, minHeight: 46, borderRadius: corner(23), backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, paddingLeft: spacing.lg, paddingRight: 6, paddingVertical: 5 },
  lineInput: { ...typography.body, flex: 1, minWidth: 0, color: colors.text, maxHeight: 140, paddingTop: 7, paddingBottom: 7, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', resize: 'none' } as object) : null) },
  lineSendOn: { borderRadius: 17, backgroundColor: colors.brand },
  lineSend: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  lineLeft: { paddingHorizontal: spacing.lg },
});
