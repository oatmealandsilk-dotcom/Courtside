import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar } from '@/components/ui/Avatar';
import type { InviteMatch, InvitePreview } from '@/data/remote';
import { AskInput } from '@/features/onboarding/ask/AskBits';
import { handleFromText, isWaitlistCode } from '@/features/invite/referral';
import * as haptics from '@/lib/haptics';
import { useRevealOnFocus, type Measurable } from '@/lib/keyboardScroll';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, spacing } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const UNCHECKED = 'Couldn’t check that username. Check your signal and try again.';

/** The air kept between all of this and the keyboard, in a browser. */
const AIR = 16;

/** The note for a name typed with nobody added, as the page's button was tapped (said below, with the button's own word). */
export const NOBODY_ADDED = 'nobody-added';

/**
 * "Which friend?", under "How did you find CourtSide?" once "A friend" is tapped (Dec 30, owner: "If you click a friend on
 * sign up, it should be someway to find who"). For whoever passed "Who invited you?" by at the start.
 *
 * Nobody shows until a whole @username or code is typed (Dec 28, owner: "you have to make it so that randoms can't be on
 * there"), and only a tap picks them. Nothing is saved here: Finish saves the one picked, by the same claim as
 * "Who invited you?".
 */
export function FriendPick({ inputRef, text, onText, picked, onPick, note, button, hint, busy, search, preview, onSubmit }: {
  inputRef?: React.RefObject<TextInput | null>;
  text: string;
  onText: (next: string) => void;
  picked: InviteMatch | null;
  onPick: (friend: InviteMatch | null) => void;
  /** Why Finish stopped here. */
  note?: string;
  /** The word on the page's button: Finish, or Continue with more of setup to come. */
  button: string;
  /** Said while there is nothing else to say. */
  hint: string;
  busy: boolean;
  search: (q: string) => Promise<InviteMatch[] | null>;
  preview: (code: string) => Promise<InvitePreview | null>;
  onSubmit: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const [matches, setMatches] = useState<InviteMatch[]>([]);
  const [missed, setMissed] = useState<string | null>(null);
  const asked = useRef(0);
  // Done on the keyboard asks again after a lookup that failed.
  const [again, setAgain] = useState(0);

  // All of it stays in sight while it is typed in: the friend found under the box, and the words, not the box alone. They
  // opened under the page's button and the keyboard, where nobody could be picked (Dec 31, seen on a simulated iPhone).
  const whole = useRef<View>(null);
  const reveal = useRevealOnFocus();
  // A phone's browser covers the page's end with its keyboard and leaves the page as tall: as much room, to scroll into.
  const [covered, setCovered] = useState(0);
  const show = useCallback(() => {
    const node = whole.current as unknown as Measurable | null;
    if (!node || !inputRef?.current?.isFocused()) return;
    if (Platform.OS !== 'web') { reveal(node, { want: () => 0, got: () => undefined }); return; }
    const el = node as unknown as HTMLElement;
    const seen = window.visualViewport;
    el.style.scrollMarginTop = `${AIR}px`;
    el.style.scrollMarginBottom = `${(seen ? Math.max(0, window.innerHeight - seen.height - seen.offsetTop) : 0) + AIR}px`;
    el.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [inputRef, still]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (Platform.OS !== 'web' || !window.visualViewport) return undefined;
    const seen = window.visualViewport;
    const sized = () => setCovered(inputRef?.current?.isFocused() ? Math.max(0, Math.round(window.innerHeight - seen.height)) : 0);
    seen.addEventListener('resize', sized);
    return () => seen.removeEventListener('resize', sized);
  }, [inputRef]);
  useEffect(() => {
    const t = setTimeout(show, 60);
    return () => clearTimeout(t);
  }, [matches, missed, note, covered, show]);

  // Asked a moment after typing stops; an older answer never overwrites a newer one.
  useEffect(() => {
    const mine = ++asked.current;
    const code = handleFromText(text);
    setMatches([]);
    setMissed(null);
    if (!code || code.length < 2 || picked) return undefined;
    const t = setTimeout(async () => {
      // A friend's waitlist code is known to the exact match only.
      let list: InviteMatch[] | null;
      try { list = isWaitlistCode(code) ? null : await search(code); } catch { if (mine === asked.current) setMissed(UNCHECKED); return; }
      if (list === null) {
        // That, or an older server with no list: the exact match alone.
        const r = await preview(code).catch((): InvitePreview => ({ error: 'offline' }));
        if (r && 'error' in r && r.error === 'offline') { if (mine === asked.current) setMissed(UNCHECKED); return; }
        list = r && 'ok' in r && r.ok ? [{ id: r.id, handle: r.handle, name: r.name, avatarUrl: r.avatarUrl, code }] : [];
      }
      if (mine !== asked.current) return;
      const whole = list.filter((m) => m.handle.toLowerCase() === code || m.code?.toLowerCase() === code);
      setMatches(whole);
      if (!whole.length && code.length >= 3) setMissed('No one with that username. It has to be the whole one.');
    }, 320);
    return () => { clearTimeout(t); asked.current += 1; };
  }, [text, picked, again]); // eslint-disable-line react-hooks/exhaustive-deps

  const row = (m: InviteMatch, on: boolean) => (
    <Animated.View key={`${m.id}${on ? '-on' : ''}`} entering={on ? undefined : still ? FadeIn : FadeInDown.duration(260).easing(Easing.out(Easing.exp))}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${on ? '' : 'Pick '}${m.name || `@${m.handle}`}, @${m.handle}${m.group ? `, invited you to ${m.group}` : ''}${on ? ', picked. Tap to change' : ''}`}
        disabled={busy}
        onPress={() => { haptics.tap(); inputRef?.current?.blur(); onPick(on ? null : m); }}
        style={({ pressed }) => [styles.row, pressed && { opacity: PRESS_DIM }]}
      >
        <Avatar uri={m.avatarUrl} name={m.name || m.handle} seed={m.id} size={40} quiet />
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{m.name || `@${m.handle}`}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.handle} numberOfLines={m.group ? 2 : 1}>{m.group ? `Invited you to ${m.group}` : `@${m.handle}`}</Text>
        </View>
        {on ? <View style={styles.tick}><Ionicons name="checkmark" size={14} color={colors.brandInk} /></View> : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.add}>Add</Text>}
      </Pressable>
    </Animated.View>
  );

  const wrong = note !== NOBODY_ADDED ? note ?? missed
    : missed ? `${missed === UNCHECKED ? 'Couldn’t check that username.' : 'No one with that username.'} Tap ${button} again to go on without.`
      : `Tap Add next to your friend, or tap ${button} again to go on without.`;
  return (
    <>
    <View ref={whole} collapsable={false} style={styles.box}>
      <AskInput
        inputRef={inputRef}
        onFocus={show}
        accessibilityLabel="Which friend"
        value={text}
        onChangeText={(t) => { onPick(null); onText(t.replace(/^@+/, '')); }}
        placeholder="Their @username"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        editable={!busy}
        returnKeyType="done"
        onSubmitEditing={() => { if (missed === UNCHECKED) setAgain((n) => n + 1); onSubmit(); }}
        wrong={!!missed}
      />
      {picked ? row(picked, true) : matches.map((m) => row(m, false))}
      {wrong ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.hint, !!missed && styles.wrong]} accessibilityLiveRegion="polite">{wrong}</Text>
        : picked || matches.length ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>{hint}</Text>}
    </View>
    {covered ? <View style={{ height: covered }} /> : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  box: { gap: spacing.sm, paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  words: { flex: 1, minWidth: 0 },
  name: { ...font('500'), fontSize: 16, color: colors.text },
  handle: { ...font('400'), fontSize: 14, color: colors.textMuted },
  add: { ...font('600'), fontSize: 15, color: colors.text },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  hint: { ...font('400'), fontSize: 14, lineHeight: 20, color: colors.textMuted },
  wrong: { color: colors.danger },
});
