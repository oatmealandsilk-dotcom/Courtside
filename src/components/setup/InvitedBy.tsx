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
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { AskInput } from '@/features/onboarding/ask/AskBits';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';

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

const firstName = (f: Found) => (f.name?.trim().split(/\s+/)[0] || `@${f.handle}`);

/**
 * "Who invited you?" (Dec 22, owner: "a big as screen that says invited by who with good UI and good animations kinda
 * like Latent where it's super hard to miss who invites them"). The first thing a new account sees in setup, a whole
 * screen with one question, while it can still say who invited it (a day from joining, nobody set yet).
 *
 * Only a whole code or a whole @username shows anyone (Dec 28, owner: "make it so that randoms can’t be on there", "if
 * I just type will and someone pops up I can just put it"; invite_code_search, migration 284): their face, name and
 * @username, to tap. Part of one shows nobody, only what to type. The pick shows as a
 * row under the box; Continue saves exactly that account (claim_invite_code, once, never changed); "No one
 * invited me" goes on to setup. A code an invite link left on this phone is already in the box, its owner picked.
 * Saved, the screen says so ("You're in with Gabriel") and hands over. An older server with no list: the exact match
 * alone (invite_code_preview, migration 261), or before that, the code saved on Continue.
 */
export function InvitedBy({ initial, search, preview, claim, skipLabel = 'No one invited me', lead = 'Add their whole code or @username.', onDone }: {
  /** A code already known (the invite link this phone opened, the waitlist's match): in the box, looked up at once. */
  initial?: string | null;
  search: (q: string) => Promise<InviteMatch[] | null>;
  preview: (code: string) => Promise<InvitePreview | null>;
  claim: (code: string) => Promise<InviteCodeResult>;
  /** Under the question: what to add, and what it does for them. */
  lead?: string;
  /** The way on without a code. */
  skipLabel?: string;
  /** Saved (with who), or skipped (null). `late`: a real player's code, but no credit can be saved any more (a day on, or one is already). */
  onDone: (claimed: Claimed | null, late?: boolean) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [text, setText] = useState(initial ?? '');
  // Who they picked from the list (only a tap picks), and the list itself.
  const [found, setFound] = useState<Found | null>(null);
  const [matches, setMatches] = useState<InviteMatch[]>([]);
  // Nobody has exactly this (yet): said quietly, as they may still be typing.
  const [nobody, setNobody] = useState(false);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The server has no preview yet (an older database): the code is saved on Continue, as the old box did.
  const [blind, setBlind] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ name: string; lead: string } | null>(null);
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
    setNobody(false);
    // Counted before the box is found empty, so an answer still on its way is an old one there too.
    const mine = ++asked.current;
    if (!code || code.length < 2) { setLooking(false); return; }
    const fromLink = !!initial && code === handleFromText(initial);
    setLooking(true);
    const t = setTimeout(async () => {
      let lost = false;
      let list = await search(code).catch(() => { lost = true; return [] as InviteMatch[]; });
      // An older server with no list: the exact match alone, as one row to tap.
      if (list === null) {
        const r = await preview(code).catch((): InvitePreview => ({ error: 'offline' }));
        if (r === null) { if (mine === asked.current) { setLooking(false); setBlind(true); } return; }
        list = 'ok' in r && r.ok ? [{ id: r.id, handle: r.handle, name: r.name, avatarUrl: r.avatarUrl }] : [];
      }
      else list = list.filter((m) => m.handle === code || m.code === code); // (A server before 284 still sends near matches.)
      if (mine !== asked.current) return;
      setLooking(false);
      // The invite link's own code: its owner is picked already (the link chose them).
      const exact = list.find((m) => m.handle === code || m.code === code);
      if (fromLink && exact) { pick(exact, false); return; }
      // A group's code is only ever one person's, and was given to them: nobody to choose between.
      // (The keyboard stays: put away by itself, it slid Continue down from under a finger already on its way there.)
      if (list.length === 1 && list[0].group) { pick(list[0], true, false); return; }
      setMatches(list);
      if (lost) setError(ERRORS.offline);
      else setNobody(!list.length);
    }, fromLink ? 0 : 320);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (m: InviteMatch, felt = true, away = true) => {
    setFound(m);
    setMatches([]);
    setError(null);
    if (away) input.current?.blur();
    if (felt) haptics.landed();
  };

  const miss = (message: string) => {
    setError(message);
    haptics.reject();
    if (!still) shake.value = withSequence(withTiming(-10, { duration: 50 }), withTiming(9, { duration: 60 }), withTiming(-6, { duration: 60 }), withTiming(3, { duration: 50 }), withTiming(0, { duration: 50 }));
  };

  const confirm = async () => {
    // Exactly the account they tapped; only an older server with no list at all goes by the typed code.
    // (By their code when that is what was typed, so a code counted on its own is; it belongs to the same account.)
    const code = found ? (found.code && found.code === handleFromText(text) ? found.code : found.handle) : blind ? handleFromText(text) : '';
    if (!code || saving) return;
    setSaving(true);
    const r = await claim(code);
    setSaving(false);
    if (r.ok) {
      haptics.reward();
      const name = found ? firstName(found) : `@${r.handle}`;
      // The follow that comes with it is said here too (the claim shows no toast over this page).
      const team = found?.group && found.code === code ? `Your invite to ${found.group} is saved.` : null;
      setSaved({ name, lead: team ? team : !r.followed || r.asked === undefined ? 'They get the credit for bringing you.' : r.asked ? 'They get the credit for bringing you, and you asked to follow them.' : 'They get the credit for bringing you, and you follow them now.' });
      input.current?.blur();
      setTimeout(() => onDone(r), still ? 600 : 1500);
      return;
    }
    if (r.error === 'already' || r.error === 'too-late') { onDone(null, true); return; }
    miss(ERRORS[r.error] ?? ERRORS['not-found']);
  };

  const canSave = !!found || (blind && !!handleFromText(text));
  // Always the same word (Dec 28, owner: "Should it just say continue"): the row above, with its tick, says who it is.
  const label = 'Continue';

  // Who it could be, under the box: a list to tap, then the one picked as a row. Below everything else, so nothing above
  // it moves as it opens.
  const who = (
    <View style={styles.reveal}>
      {!found && matches.length ? (
        <Animated.View entering={still ? FadeIn : FadeInDown.duration(260).easing(Easing.out(Easing.exp))} >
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
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personHandle} numberOfLines={1}>{m.group ? `Invited you to ${m.group}` : `@${m.handle}${m.code && m.code !== m.handle ? ` · code ${m.code}` : ''}`}</Text>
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
          accessibilityLabel={`${found.name ? `${found.name}, ` : ''}@${found.handle}${found.group ? `, invited you to ${found.group}` : ''}${saved ? ', saved as who invited you' : ''}`}
        >
          <Avatar uri={found.avatarUrl} name={found.name || found.handle} seed={found.id} size={40} quiet />
          <View style={styles.personWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personName} numberOfLines={1}>{found.name || `@${found.handle}`}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.personHandle} numberOfLines={found.group ? 2 : 1}>{found.group ? `Invited you to ${found.group}` : `@${found.handle}`}</Text>
          </View>
          <Animated.View entering={still ? undefined : FadeIn.delay(200).duration(240)} style={styles.tick}>
            <Ionicons name="checkmark" size={14} color={colors.brandInk} />
          </Animated.View>
        </Animated.View>
      ) : null}
      {/* Said under someone picked as well: saving them can fail (no connection). */}
      {error && !saved ? (
        <Animated.Text entering={FadeIn.duration(200)} maxFontSizeMultiplier={TextScale.CARD} style={styles.error} accessibilityLiveRegion="polite">{error}</Animated.Text>
      ) : nobody ? (
        <Animated.Text entering={FadeIn.duration(200)} maxFontSizeMultiplier={TextScale.CARD} style={styles.hint} accessibilityLiveRegion="polite">Nobody has exactly that. Type their whole code or @username.</Animated.Text>
      ) : null}
    </View>
  );

  if (ASK_PAGES) {
    return (
      <View style={styles.page} accessibilityViewIsModal>
        <AskPage
          count={null}
          step={saved ? 'saved' : 'ask'}
          title={saved ? `You’re in with ${saved.name}.` : 'Who invited you?'}
          lead={saved ? saved.lead : lead}
          foot={(under) => (
            <View style={saved && styles.footGone} pointerEvents={saved ? 'none' : 'auto'}>
              <SetupFooter
                edge={under}
                primary={{ label, disabled: !canSave, loading: saving, onPress: () => void confirm() }}
                link={{ label: skipLabel, onPress: () => { haptics.tap(); onDone(null); } }}
              />
            </View>
          )}
        >
          {saved ? null : (
            <Animated.View style={shakeStyle}>
              <AskInput
                inputRef={input}
                accessibilityLabel="Who invited you"
                value={text}
                onChangeText={(t) => setText(t.replace(/^@+/, ''))}
                placeholder="Code or @username"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                spellCheck={false}
                editable={!saving}
                returnKeyType="done"
                onSubmitEditing={() => { if (canSave) void confirm(); }}
                wrong={!!error}
                right={looking ? <Animated.View entering={FadeIn.duration(160)} style={styles.dot} /> : null}
              />
            </Animated.View>
          )}
          {who}
        </AskPage>
      </View>
    );
  }

  return (
    <View style={styles.page} accessibilityViewIsModal>
      <CourtGlowBand bleed={0} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <View style={[styles.body, { paddingTop: insets.top + spacing.xxl }]}>
          {/* The court draws itself as the screen opens: CourtSide's mark, the one moment that moves on its own. Kept
              through both states, so nothing slides when it saves. */}
          <View style={styles.mark} accessible={false} importantForAccessibility="no-hide-descendants">
            <MarkDraw size={26} play={!still} />
          </View>
          {saved ? (
            <Animated.View key="saved" entering={still ? FadeIn.delay(160) : FadeInDown.delay(190).duration(520).easing(Easing.out(Easing.exp))}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
                You’re in with {saved.name}.
              </Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{saved.lead}</Text>
            </Animated.View>
          ) : (
            <Animated.View key="ask" exiting={FadeOut.duration(160)}>
              <Animated.Text entering={still ? undefined : FadeInDown.duration(620).easing(Easing.out(Easing.exp))} maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header">
                Who invited you?
              </Animated.Text>
              <Animated.Text entering={still ? undefined : FadeInDown.delay(110).duration(620).easing(Easing.out(Easing.exp))} maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
                {lead}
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
          </Animated.View>

          {who}
        </View>

        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm }, saved && styles.footGone]} pointerEvents={saved ? 'none' : 'auto'}>
          <Button label={label} onPress={() => void confirm()} disabled={!canSave} loading={saving} full />
          <Pressable accessibilityRole="button" accessibilityLabel={skipLabel} hitSlop={8} onPress={() => { haptics.tap(); onDone(null); }} style={({ pressed }) => [styles.skip, pressed && styles.skipPressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.skipText}>{skipLabel}</Text>
          </Pressable>
        </View>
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
  mark: { marginBottom: spacing.xl, alignSelf: 'flex-start' },
  title: { ...setupLook.title },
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
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64 },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  // The hairline belongs to the words, so it starts at the name, not the picture (DESIGN.md).
  rowWords: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // A row, not a box (DESIGN.md): the face and name large enough to be the screen's answer.
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64 },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  personWords: { flex: 1, minWidth: 0 },
  foot: { paddingHorizontal: spacing.xl, gap: spacing.xs, alignItems: 'stretch', maxWidth: 460, width: '100%', alignSelf: 'center' },
  footGone: { opacity: 0 },
  skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  skipPressed: { opacity: 0.6 },
  skipText: { ...font('500'), fontSize: 15, color: colors.textMuted },
  personName: { ...font('500'), fontSize: 16, color: colors.text },
  personHandle: { ...font('400'), fontSize: 14, color: colors.textMuted },
  hint: { ...font('400'), fontSize: 14, lineHeight: 20, color: colors.textMuted },
  error: { ...font('400'), fontSize: 14, lineHeight: 20, color: colors.danger },
});
