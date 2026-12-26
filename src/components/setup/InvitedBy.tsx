import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import { MarkDraw } from '@/components/MarkDraw';
import { CourtGlowBand } from '@/components/tennis/PlayerCard';
import { Button } from '@/components/ui/Button';
import type { InviteCodeResult, InviteMatch, InvitePreview } from '@/data/remote';
import { handleFromText } from '@/features/invite/referral';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { colors, font, radius, spacing } from '@/theme';
import { SetupFooter, setupLook } from '@/components/setup/SetupBits';
import { SHEET_MOST, SheetGlow } from '@/features/onboarding/court/SheetGlow';
import { CourtStage, LAP, courtSoFar, noteInviter, useStageHeight } from '@/features/onboarding/court/CourtStage';
import { COURT_SETUP } from '@/features/onboarding/court/switch';

type Found = InviteMatch;
type Claimed = Extract<InviteCodeResult, { ok: true }>;

const ERRORS: Record<string, string> = {
  'not-found': 'No one with that code yet. Check the spelling.',
  self: 'That’s you. Type the code of whoever invited you.',
  already: 'Someone is already saved as your inviter.',
  'too-late': 'Codes can only be added on the day you join.',
  offline: 'Couldn’t check that. Try again.',
  closed: 'Someone is already saved as your inviter.',
};

const standing = (f: Found) => ({ id: f.id, name: f.name || f.handle, avatarSeed: f.id, avatarUrl: f.avatarUrl ?? undefined });
const firstName = (f: Found) => (f.name?.trim().split(/\s+/)[0] || `@${f.handle}`);

/**
 * "Who invited you?" (Dec 22, owner: "a big as screen that says invited by who with good UI and good animations kinda
 * like Latent where it's super hard to miss who invites them"). The first thing a new account sees in setup, a whole
 * screen with one question, while it can still say who invited it (a day from joining, nobody set yet).
 *
 * As a code or @username is typed (the whole short code, or 3 letters of a longer one), a list drops down of who it
 * could be (invite_code_search, migration 262): face, name, @username. They tap the one who invited them, so a stranger
 * whose name happens to match never gets the credit (owner: "That way randoms won't get credits"). The pick shows as a
 * pill under the box; "That’s Gabriel" saves exactly that account (claim_invite_code, once, never changed); "No one
 * invited me" goes on to setup. A code an invite link left on this phone is already in the box, its owner picked.
 * Saved, the screen says so ("You're in with Gabriel") and hands over. An older server with no list: the exact match
 * alone (invite_code_preview, migration 261), or before that, the code saved on Continue.
 */
export function InvitedBy({ initial, search, preview, claim, onDone }: {
  /** A code already known (the invite link this phone opened, the waitlist's match): in the box, looked up at once. */
  initial?: string | null;
  search: (q: string) => Promise<InviteMatch[] | null>;
  preview: (code: string) => Promise<InvitePreview | null>;
  claim: (code: string) => Promise<InviteCodeResult>;
  /** Saved (with who), or skipped (null). `typed`: picked by a typed @username, not from a link or an affiliate's code. */
  onDone: (claimed: Claimed | null, typed?: boolean) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [text, setText] = useState(initial ?? '');
  // On the court (COURT_SETUP): whoever they pick walks on over the net. Shorter while they type, clear of the keys, and
  // tall again once one is picked: not as the box is left, which moved the list out from under the tap on it.
  const [typing, setTyping] = useState(false);
  const stage = useStageHeight(typing ? 0.24 : 0.46);
  // Who they picked from the list (only a tap picks), and the list itself.
  const [found, setFound] = useState<Found | null>(null);
  const [matches, setMatches] = useState<InviteMatch[]>([]);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The server has no preview yet (an older database): the code is saved on Continue, as the old box did.
  const [blind, setBlind] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ name: string } | null>(null);
  const asked = useRef(0);
  const input = useRef<TextInput>(null);

  // The box shakes once on a miss.
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  // Who it could be, asked a moment after typing stops; an older answer never overwrites a newer one. Typing again
  // undoes a pick.
  useEffect(() => {
    const code = handleFromText(text);
    setError(null);
    setFound(null);
    setMatches([]);
    if (!code || code.length < 2) { setLooking(false); return; }
    const mine = ++asked.current;
    const fromLink = !!initial && code === handleFromText(initial);
    setLooking(true);
    const t = setTimeout(async () => {
      let list = await search(code).catch(() => [] as InviteMatch[]);
      // An older server with no list: the exact match alone, as one row to tap.
      if (list === null) {
        const r = await preview(code).catch((): InvitePreview => ({ error: 'offline' }));
        if (r === null) { if (mine === asked.current) { setLooking(false); setBlind(true); } return; }
        list = 'ok' in r && r.ok ? [{ id: r.id, handle: r.handle, name: r.name, avatarUrl: r.avatarUrl }] : [];
      }
      if (mine !== asked.current) return;
      setLooking(false);
      // The invite link's own code: its owner is picked already (the link chose them).
      const exact = list.find((m) => m.handle === code || m.code === code);
      if (fromLink && exact) { pick(exact, false); return; }
      setMatches(list);
      if (!list.length && code.length >= 3) setError(ERRORS['not-found']);
    }, fromLink ? 0 : 320);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (m: InviteMatch, felt = true) => {
    setFound(m);
    setMatches([]);
    setError(null);
    setTyping(false);
    input.current?.blur();
    if (felt) haptics.landed();
  };

  const miss = (message: string) => {
    setError(message);
    haptics.reject();
    if (!still) shake.value = withSequence(withTiming(-10, { duration: 50 }), withTiming(9, { duration: 60 }), withTiming(-6, { duration: 60 }), withTiming(3, { duration: 50 }), withTiming(0, { duration: 50 }));
  };

  const confirm = async () => {
    // Exactly the account they tapped; only an older server with no list at all goes by the typed code.
    const code = found ? found.handle : blind ? handleFromText(text) : '';
    if (!code || saving) return;
    setSaving(true);
    const r = await claim(code);
    setSaving(false);
    if (r.ok) {
      haptics.reward();
      const name = found ? firstName(found) : `@${r.handle}`;
      if (found) noteInviter(standing(found));
      setSaved({ name });
      input.current?.blur();
      const fromLink = !!initial && handleFromText(initial) === r.handle;
      setTimeout(() => onDone(r, !fromLink && !found?.code), still ? 600 : 1500);
      return;
    }
    if (r.error === 'already' || r.error === 'too-late') { onDone(null); return; }
    miss(ERRORS[r.error] ?? ERRORS['not-found']);
  };

  const canSave = !!found || (blind && !!handleFromText(text));
  // Names who it is, so the tap reads as a yes to that person.
  const label = found ? `That’s ${firstName(found)}` : 'Continue';

  return (
    <View style={styles.page} accessibilityViewIsModal>
      {COURT_SETUP ? <SheetGlow top={stage - LAP} /> : null}
      {COURT_SETUP ? <CourtStage height={stage} scene={{ ...courtSoFar(null), across: found ? [standing(found)] : [] }} /> : <CourtGlowBand bleed={0} />}
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {COURT_SETUP ? <View style={{ height: stage - 26 }} pointerEvents="none" /> : null}
        <View style={[styles.body, COURT_SETUP ? styles.sheet : { paddingTop: insets.top + spacing.xxl }]}>
          {COURT_SETUP ? <SheetGlow top={stage - LAP} inside /> : null}
          {/* The court draws itself as the screen opens: CourtSide's mark, the one moment that moves on its own. Kept
              through both states, so nothing slides when it saves. */}
          {COURT_SETUP ? null : <View style={styles.mark} accessible={false} importantForAccessibility="no-hide-descendants">
            <MarkDraw size={26} play={!still} />
          </View>}
          {saved ? (
            <Animated.View key="saved" entering={still ? FadeIn.delay(160) : FadeInDown.delay(190).duration(520).easing(Easing.out(Easing.exp))}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
                You’re in with {saved.name}.
              </Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>They get the credit for bringing you.</Text>
            </Animated.View>
          ) : (
            <Animated.View key="ask" exiting={FadeOut.duration(160)}>
              <Animated.Text entering={still ? undefined : FadeInDown.duration(620).easing(Easing.out(Easing.exp))} maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header">
                Who invited you?
              </Animated.Text>
              <Animated.Text entering={still ? undefined : FadeInDown.delay(110).duration(620).easing(Easing.out(Easing.exp))} maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
                Add their code or @username.
              </Animated.Text>
            </Animated.View>
          )}

          {/* The box: one rounded field, its edge green once something is typed, red on a miss. */}
          <Animated.View entering={still ? undefined : FadeInDown.delay(220).duration(620).easing(Easing.out(Easing.exp))} style={[styles.field, shakeStyle, saved && styles.fieldDone]}>
            <View style={[styles.fieldBox, !!text && styles.fieldOn, !!error && styles.fieldError]}>
              <TextInput
                ref={input}
                accessibilityLabel="Who invited you"
                value={text}
                onChangeText={(t) => setText(t.replace(/^@+/, ''))}
                placeholder="Code or @username"
                placeholderTextColor={colors.textFaint}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                spellCheck={false}
                // On the court the scene is seen first; the keys come up on a tap.
                autoFocus={!initial && !COURT_SETUP}
                onFocus={() => setTyping(true)}
                editable={!saved && !saving}
                returnKeyType="done"
                onSubmitEditing={() => { if (canSave) void confirm(); }}
                maxFontSizeMultiplier={TextScale.TITLE}
                selectionColor={colors.brand}
                style={styles.input}
              />
              {looking ? <Animated.View entering={FadeIn.duration(160)} style={styles.dot} /> : null}
            </View>
          </Animated.View>

          {/* Who it could be, under the box: a list to tap, then the one picked as a pill. Below everything else, so
              nothing above it moves as it opens. */}
          <View style={styles.reveal}>
            {!found && matches.length ? (
              <Animated.View entering={still ? FadeIn : FadeInDown.duration(260).easing(Easing.out(Easing.exp))} style={styles.list}>
                {matches.map((m, i) => (
                  <Pressable
                    key={m.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Pick ${m.name || `@${m.handle}`}, @${m.handle}`}
                    onPress={() => pick(m)}
                    style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                  >
                    <Avatar uri={m.avatarUrl} name={m.name || m.handle} seed={m.id} size={40} quiet />
                    <View style={[styles.rowWords, i > 0 && styles.rowLine]}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personName} numberOfLines={1}>{m.name || `@${m.handle}`}</Text>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personHandle} numberOfLines={1}>@{m.handle}{m.code && m.code !== m.handle ? ` · code ${m.code}` : ''}</Text>
                    </View>
                  </Pressable>
                ))}
              </Animated.View>
            ) : found ? (
              <Animated.View
                key={found.id}
                entering={still ? FadeIn : FadeInDown.duration(320).easing(Easing.out(Easing.exp))}
                style={styles.person}
                accessible
                accessibilityLabel={`${found.name ? `${found.name}, ` : ''}@${found.handle}${saved ? ', saved as who invited you' : ''}`}
              >
                <Avatar uri={found.avatarUrl} name={found.name || found.handle} seed={found.id} size={40} quiet />
                <View style={styles.personWords}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personName} numberOfLines={1}>{found.name || `@${found.handle}`}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personHandle} numberOfLines={1}>@{found.handle}</Text>
                </View>
                <Animated.View entering={still ? undefined : FadeIn.delay(200).duration(240)} style={styles.tick}>
                  <Ionicons name="checkmark" size={14} color={colors.brandInk} />
                </Animated.View>
              </Animated.View>
            ) : error ? (
              <Animated.Text entering={FadeIn.duration(200)} maxFontSizeMultiplier={TextScale.CARD} style={styles.error} accessibilityLiveRegion="polite">{error}</Animated.Text>
            ) : null}
          </View>
        </View>

        {COURT_SETUP ? (
          <View style={saved && styles.footGone} pointerEvents={saved ? 'none' : 'auto'}>
            <SetupFooter
              primary={{ label, disabled: !canSave, loading: saving, onPress: () => void confirm() }}
              link={{ label: 'No one invited me', onPress: () => { haptics.tap(); onDone(null); } }}
            />
          </View>
        ) : (
        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm }, saved && styles.footGone]} pointerEvents={saved ? 'none' : 'auto'}>
          <Button label={label} onPress={() => void confirm()} disabled={!canSave} loading={saving} full />
          <Pressable accessibilityRole="button" accessibilityLabel="No one invited me" hitSlop={8} onPress={() => { haptics.tap(); onDone(null); }} style={({ pressed }) => [styles.skip, pressed && styles.skipPressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.skipText}>No one invited me</Text>
          </Pressable>
        </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg, zIndex: 50 },
  fill: { flex: 1 },
  // Dec 23 (owner: "This screen still seems too childish"): the same frame as every other setup page, the question at
  // the top left in setup's own title and lead, an ordinary-size box, the list and the pick as inset rows. Started
  // from the top, so the list opening under the box never moves anything above it.
  body: { flex: 1, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, maxWidth: 460, width: '100%', alignSelf: 'center' },
  // On the court: the question on a sheet lapping up over it, as every page after this one.
  sheet: { paddingTop: spacing.xl, backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxWidth: SHEET_MOST },
  mark: { marginBottom: spacing.xl, alignSelf: 'flex-start' },
  title: { ...setupLook.title, ...(COURT_SETUP ? { fontSize: 26, lineHeight: 31 } : null) },
  lead: { ...setupLook.lead, marginTop: spacing.sm },
  field: { marginTop: setupLook.sectionGap },
  fieldDone: { opacity: 0.6 },
  fieldBox: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  fieldOn: { borderColor: colors.borderStrong },
  fieldError: { borderColor: colors.danger },
  // The browser's own focus box off: the box's darker edge is the focus.
  input: { flex: 1, ...font('400'), fontSize: 17, color: colors.text, paddingVertical: spacing.md, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brand, opacity: 0.6, marginLeft: spacing.sm },
  reveal: { marginTop: spacing.md, alignItems: 'stretch' },
  list: { ...setupLook.inset },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, minHeight: 64 },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  // The hairline belongs to the words, so it starts at the name, not the picture (DESIGN.md).
  rowWords: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', paddingRight: spacing.lg },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // A row, not a box (DESIGN.md): the face and name large enough to be the screen's answer.
  // Who it is, as one pill under the field: their face, name and @username, and a tick.
  person: { ...setupLook.inset, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.lg, minHeight: 64 },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  personWords: { flex: 1, minWidth: 0 },
  foot: { paddingHorizontal: spacing.xl, gap: spacing.xs, alignItems: 'stretch', maxWidth: 460, width: '100%', alignSelf: 'center' },
  footGone: { opacity: 0 },
  skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  skipPressed: { opacity: 0.6 },
  skipText: { ...font('500'), fontSize: 15, color: colors.textMuted },
  personName: { ...font('500'), fontSize: 16, color: colors.text },
  personHandle: { ...font('400'), fontSize: 14, color: colors.textMuted },
  error: { ...font('400'), fontSize: 14, lineHeight: 20, color: colors.danger },
});
