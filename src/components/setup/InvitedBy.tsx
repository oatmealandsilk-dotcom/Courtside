import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import { MarkDraw } from '@/components/MarkDraw';
import { CourtGlowBand } from '@/components/tennis/PlayerCard';
import { SetupFooter } from '@/components/setup/SetupBits';
import type { InviteCodeResult, InvitePreview } from '@/data/remote';
import { handleFromText } from '@/features/invite/referral';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { colors, font, spacing } from '@/theme';

type Found = Extract<InvitePreview, { ok: true }>;
type Claimed = Extract<InviteCodeResult, { ok: true }>;

const ERRORS: Record<string, string> = {
  'not-found': 'No player with that code yet. Check the spelling.',
  self: 'That’s you. Type the code of whoever invited you.',
  already: 'Someone is already saved as your inviter.',
  'too-late': 'Codes can only be added on the day you join.',
  offline: 'Couldn’t check that. Try again.',
  closed: 'Someone is already saved as your inviter.',
};

const firstName = (f: Found) => (f.name?.trim().split(/\s+/)[0] || `@${f.handle}`);

/**
 * "Who invited you?" (Dec 22, owner: "a big as screen that says invited by who with good UI and good animations kinda
 * like Latent where it's super hard to miss who invites them"). The first thing a new account sees in setup, a whole
 * screen with one question, while it can still say who invited it (a day from joining, nobody set yet).
 *
 * As a code or @username is typed, who it belongs to rises into view (invite_code_preview, migration 261): their face
 * and name, so the right person gets the credit. "Yes, Gabriel invited me" saves it (claim_invite_code, once, never
 * changed); "No one invited me" goes on to setup. A code an invite link left on this phone is already in the box.
 * Saved, the screen says so ("You're in with Gabriel") and hands over.
 */
export function InvitedBy({ initial, preview, claim, onDone }: {
  /** A code already known (the invite link this phone opened, the waitlist's match): in the box, looked up at once. */
  initial?: string | null;
  preview: (code: string) => Promise<InvitePreview | null>;
  claim: (code: string) => Promise<InviteCodeResult>;
  /** Saved (with who), or skipped (null). */
  onDone: (claimed: Claimed | null) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [text, setText] = useState(initial ?? '');
  const [found, setFound] = useState<Found | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The server has no preview yet (an older database): the code is saved on Continue, as the old box did.
  const [blind, setBlind] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ name: string } | null>(null);
  const asked = useRef(0);
  const input = useRef<TextInput>(null);

  // The underline: grows across in green as something is typed, clay on an error; the box shakes once on a miss.
  const line = useSharedValue(text ? 1 : 0);
  const shake = useSharedValue(0);
  const lineStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: line.value }] }));
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  useEffect(() => {
    line.value = still ? (text ? 1 : 0) : withTiming(text ? 1 : 0, { duration: 420, easing: Easing.out(Easing.exp) });
  }, [!!text, still]); // eslint-disable-line react-hooks/exhaustive-deps

  // Who it is, asked a moment after typing stops; an older answer never overwrites a newer one.
  useEffect(() => {
    const code = handleFromText(text);
    setError(null);
    setFound(null);
    if (!code || code.length < 2) { setLooking(false); return; }
    const mine = ++asked.current;
    setLooking(true);
    const t = setTimeout(async () => {
      const r = await preview(code).catch((): InvitePreview => ({ error: 'offline' }));
      if (mine !== asked.current) return;
      setLooking(false);
      if (r === null) { setBlind(true); return; }
      if ('ok' in r && r.ok) {
        setFound(r);
        haptics.landed();
        return;
      }
      // Still typing a longer code: say nothing yet; a finished word that matches no one gets the line.
      setError(ERRORS[r.error] ?? ERRORS['not-found']);
    }, initial && code === handleFromText(initial) ? 0 : 420);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const miss = (message: string) => {
    setError(message);
    haptics.reject();
    if (!still) shake.value = withSequence(withTiming(-10, { duration: 50 }), withTiming(9, { duration: 60 }), withTiming(-6, { duration: 60 }), withTiming(3, { duration: 50 }), withTiming(0, { duration: 50 }));
  };

  const confirm = async () => {
    const code = handleFromText(text);
    if (!code || saving) return;
    setSaving(true);
    const r = await claim(code);
    setSaving(false);
    if (r.ok) {
      haptics.reward();
      const name = found ? firstName(found) : `@${r.handle}`;
      setSaved({ name });
      input.current?.blur();
      setTimeout(() => onDone(r), still ? 600 : 1500);
      return;
    }
    if (r.error === 'already' || r.error === 'too-late') { onDone(null); return; }
    miss(ERRORS[r.error] ?? ERRORS['not-found']);
  };

  const canSave = !!found || (blind && !!handleFromText(text));
  const label = found ? `Yes, ${firstName(found)} invited me` : 'Continue';

  return (
    <View style={styles.page} accessibilityViewIsModal>
      <CourtGlowBand bleed={0} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.body, { paddingTop: insets.top + spacing.xxl }]}>
          {saved ? (
            <Animated.View key="saved" entering={still ? FadeIn.delay(160) : FadeInDown.delay(190).duration(520).easing(Easing.out(Easing.exp))} style={styles.savedWrap}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
                You’re in with {saved.name}.
              </Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>They get the credit for bringing you.</Text>
            </Animated.View>
          ) : (
            <Animated.View key="ask" exiting={FadeOut.duration(160)}>
              {/* The court draws itself as the screen opens: CourtSide's mark, the one moment that moves on its own. */}
              <View style={styles.mark} accessible={false} importantForAccessibility="no-hide-descendants">
                <MarkDraw size={44} play={!still} />
              </View>
              <Animated.Text entering={still ? undefined : FadeInDown.duration(620).easing(Easing.out(Easing.exp))} maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header">
                Who invited you?
              </Animated.Text>
              <Animated.Text entering={still ? undefined : FadeInDown.delay(110).duration(620).easing(Easing.out(Easing.exp))} maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
                Type the code they sent you. They get the credit for bringing you, and you’ll find each other here.
              </Animated.Text>
            </Animated.View>
          )}

          {/* The box: big enough to read across a room; its line grows as you type. */}
          <Animated.View entering={still ? undefined : FadeInDown.delay(220).duration(620).easing(Easing.out(Easing.exp))} style={[styles.field, shakeStyle, saved && styles.fieldDone]}>
            <View style={styles.fieldRow}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.at, !!text && styles.atOn]}>@</Text>
              <TextInput
                ref={input}
                accessibilityLabel="Who invited you"
                value={text}
                onChangeText={(t) => setText(t.replace(/^@+/, ''))}
                placeholder="code or username"
                placeholderTextColor={colors.textFaint}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                spellCheck={false}
                autoFocus={!initial}
                editable={!saved && !saving}
                returnKeyType="done"
                onSubmitEditing={() => { if (canSave) void confirm(); }}
                maxFontSizeMultiplier={TextScale.TITLE}
                selectionColor={colors.brand}
                style={styles.input}
              />
              {looking ? <Animated.View entering={FadeIn.duration(160)} style={styles.dot} /> : null}
            </View>
            <View style={styles.rule}>
              <Animated.View style={[styles.ruleFill, error ? styles.ruleError : null, lineStyle]} />
            </View>
          </Animated.View>

          {/* Who it is: rises into view when the code matches someone. A fixed room, so nothing below jumps. */}
          <View style={styles.reveal}>
            {found ? (
              <Animated.View
                key={found.id}
                entering={still ? FadeIn : FadeInDown.springify().damping(15).stiffness(170)}
                style={[styles.person, saved && styles.personDone]}
                accessible
                accessibilityLabel={`${found.name ? `${found.name}, ` : ''}@${found.handle}${saved ? ', saved as who invited you' : ''}`}
              >
                <View>
                  <Avatar uri={found.avatarUrl} name={found.name || found.handle} seed={found.id} size={76} ring />
                  <Animated.View entering={still ? undefined : ZoomIn.delay(260).springify().damping(11)} style={styles.tick}>
                    <Ionicons name="checkmark" size={16} color={colors.brandInk} />
                  </Animated.View>
                </View>
                <View style={styles.personWords}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personName} numberOfLines={1}>{found.name || `@${found.handle}`}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personHandle} numberOfLines={1}>@{found.handle}</Text>
                </View>
              </Animated.View>
            ) : !text && !saved ? (
              <Animated.Text entering={still ? undefined : FadeIn.delay(500).duration(400)} maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>
                It’s in the link or message they sent you.
              </Animated.Text>
            ) : error ? (
              <Animated.Text entering={FadeIn.duration(200)} maxFontSizeMultiplier={TextScale.CARD} style={styles.error} accessibilityLiveRegion="polite">{error}</Animated.Text>
            ) : null}
          </View>
        </View>

        {saved ? <View style={{ height: insets.bottom + spacing.xxl }} /> : (
          <SetupFooter
            primary={{ label, onPress: () => void confirm(), disabled: !canSave, loading: saving, dim: !canSave }}
            link={{ label: 'No one invited me', onPress: () => { haptics.tap(); onDone(null); } }}
          />
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg, zIndex: 50 },
  fill: { flex: 1 },
  body: { flex: 1, paddingHorizontal: spacing.xl },
  savedWrap: {},
  // Large, at the Medium Top weight (nothing this size heavier than 500).
  mark: { marginBottom: spacing.xl },
  hint: { ...font('400'), fontSize: 15, lineHeight: 21, color: colors.textFaint },
  title: { ...font('500'), fontSize: 40, lineHeight: 44, letterSpacing: -1.2, color: colors.text },
  lead: { ...font('400'), fontSize: 17, lineHeight: 23, color: colors.textMuted, marginTop: spacing.md, maxWidth: 340 },
  field: { marginTop: spacing.xxl + spacing.lg },
  fieldDone: { opacity: 0.55 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  at: { ...font('500'), fontSize: 36, color: colors.textFaint },
  atOn: { color: colors.brand },
  // The browser's own focus box off: the green line under it is the focus.
  input: { flex: 1, ...font('500'), fontSize: 36, letterSpacing: -0.8, color: colors.text, paddingVertical: spacing.sm, minHeight: 56, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand, opacity: 0.6 },
  rule: { height: 2, backgroundColor: colors.border, borderRadius: 1, overflow: 'hidden' },
  ruleFill: { ...StyleSheet.absoluteFill, backgroundColor: colors.brand, transformOrigin: 'left' },
  ruleError: { backgroundColor: colors.danger },
  reveal: { minHeight: 112, marginTop: spacing.xl, justifyContent: 'flex-start' },
  // A row, not a box (DESIGN.md): the face and name large enough to be the screen's answer.
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.sm },
  personDone: {},
  tick: { position: 'absolute', right: -3, bottom: -1, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.bg },
  personWords: { flex: 1, minWidth: 0, gap: 2 },
  personName: { ...font('500'), fontSize: 26, letterSpacing: -0.6, color: colors.text },
  personHandle: { ...font('400'), fontSize: 16, color: colors.textMuted },
  error: { ...font('400'), fontSize: 15, lineHeight: 21, color: colors.danger },
});
