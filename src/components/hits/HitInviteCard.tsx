import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HitGlyph } from '@/components/HitGlyph';
import { Tappable } from '@/components/Tappable';
import { Button } from '@/components/ui';
import type { Message } from '@/data/types';
import { DECLINE_WORDS, inviteSide, inviteState } from '@/features/hits/freeTap';
import { FORMAT_LABEL, hitWhen } from '@/features/hits/format';
import { placeLabel } from '@/features/hits/flexible';
import { showHitAgeRefusal } from '@/features/share/hitAgeRefusal';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/** Hit cards already looked for once (see the refresh below), so a card for a hit really gone asks only once. */
const lookedFor = new Set<string>();
/** A card this recent whose hit this phone doesn't have yet: the hits are asked for again (an invite can land before its hit). */
const FRESH_MS = 2 * 86_400_000;

/**
 * A hit invite in a one-to-one chat (features/hits/freeTap, FREE_TAP_FOR): the hit's card, answered on the card.
 * To the invited player: I'm in (joins the hit, as its page's I'm in does) and Can't make it (a reply to the card with
 * those words, so the chat says it the way a person would, and the poster hears it as a message). Once answered, and
 * on the poster's side, one line says where it stands: "You're in", "Sam's in", "Sam can't make it", "Waiting for Sam".
 * Any other hit's card, and this one while the switch is off for you, is the chat's own card (`fallback`).
 */
export function HitInviteCard({ message, sentAt, onLongPress, fallback }: { message: Message; sentAt: string; onLongPress?: () => void; fallback: React.ReactElement }) {
  const styles = useThemedStyles(styleDefinitions);
  const { hitRequests, conversations, messages, users, currentUserId, currentUser, blockedIds, blockedMeIds, actions } = useApp();
  const hit = hitRequests.find((h) => h.id === message.sharedId && !h.cancelled);
  const chat = conversations.find((c) => c.id === message.conversationId);
  const other = chat && !chat.isGroup ? chat.participantIds.find((id) => id !== currentUserId) ?? null : null;
  const side = hit ? inviteSide(hit, message, currentUserId, other) : null;
  // Not on this phone yet (an invite can arrive before its hit does): the hits once more, while the card is new.
  const missing = !hit && !!message.sharedId && Date.now() - Date.parse(message.createdAt) < FRESH_MS;
  useEffect(() => {
    if (!missing || lookedFor.has(message.id)) return;
    lookedFor.add(message.id);
    void actions.refreshHits();
  }, [missing, message.id, actions]);
  const said = useMemo(() => messages.filter((m) => m.conversationId === message.conversationId && m.replyToId === message.id), [messages, message.conversationId, message.id]);
  const [busy, setBusy] = useState<'in' | 'no' | null>(null);
  if (!hit || !side || !other || !currentUserId) return fallback;

  const invitee = side === 'theirs' ? currentUserId : other;
  const them = users.find((u) => u.id === other);
  const first = them?.name.split(' ')[0] ?? 'They';
  const blocked = blockedIds.includes(other) || blockedMeIds.includes(other);
  const state = inviteState(hit, message, invitee, said, side === 'theirs');
  const asking = state === 'ask' && !blocked;

  const join = async () => {
    if (busy) return;
    setBusy('in');
    const result = await actions.joinHit(hit.id);
    setBusy(null);
    if (!result.error) return;
    if (result.reason === 'age') showHitAgeRefusal(currentUser, first);
    else showToast({ title: result.error, icon: 'alert-circle-outline' });
  };
  const decline = async () => {
    if (busy) return;
    setBusy('no');
    await actions.sendMessage(message.conversationId, DECLINE_WORDS, message.id);
    setBusy(null);
  };

  // Where it stands, in one line (nothing while it is yours to answer, or once it has started).
  const status = state === 'in' ? { icon: 'checkmark-circle' as const, words: side === 'theirs' ? 'You’re in' : `${first}’s in`, on: true }
    : state === 'declined' ? { icon: 'close-circle-outline' as const, words: side === 'theirs' ? 'You can’t make it' : `${first} can’t make it`, on: false }
      : state === 'waiting' ? { icon: 'time-outline' as const, words: `Waiting for ${first}`, on: false }
        : state === 'full' ? { icon: 'people-outline' as const, words: 'No spots left', on: false }
          : null;
  const what = [placeLabel(hit.place), FORMAT_LABEL[hit.format]].filter(Boolean).join(' · ');
  const note = hit.note?.trim();

  return (
    <View style={styles.card}>
      <Tappable
        accessibilityRole="link"
        accessibilityLabel={`Hit invite${side === 'theirs' ? ` from ${first}` : ` to ${first}`}, ${hitWhen(hit.startsAt)}, ${what}${status ? `. ${status.words}` : ''}, sent ${sentAt}`}
        scaleTo={0.97}
        onLongPress={onLongPress}
        onPress={() => router.push(`/hit-request/${hit.id}`)}
        style={styles.details}
      >
        <View style={styles.head}>
          <HitGlyph size={16} color={colors.brand} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.kind}>Hit invite</Text>
        </View>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.when}>{hitWhen(hit.startsAt)}</Text>
        <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={2} style={styles.body}>{what}</Text>
        {note ? <Text maxFontSizeMultiplier={TextScale.BODY} numberOfLines={3} style={styles.note}>{note}</Text> : null}
      </Tappable>
      {asking ? (
        <View style={styles.answers}>
          <Button label="I’m in" accessibilityLabel={`I’m in. Join ${first}’s hit`} size="sm" onPress={() => { void join(); }} loading={busy === 'in'} disabled={!!busy && busy !== 'in'} style={styles.answer} />
          <Button label="Can’t make it" accessibilityLabel={`Can’t make it. Tell ${first}`} size="sm" variant="secondary" onPress={() => { void decline(); }} loading={busy === 'no'} disabled={!!busy && busy !== 'no'} style={styles.answer} />
        </View>
      ) : status ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <Ionicons name={status.icon} size={16} color={status.on ? colors.brand : colors.textMuted} />
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.statusText, status.on && styles.statusOn]}>{status.words}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The chat's own card (app/messages/[id].tsx sharedCard): the bubble's colour, its padding and corner.
  card: { maxWidth: '100%', minWidth: 236, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bubble, gap: spacing.md },
  details: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kind: { ...typography.caption, color: colors.brand },
  when: { ...typography.bodyStrong, color: colors.text },
  body: { ...typography.small, color: colors.text, lineHeight: 19 },
  note: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  answers: { flexDirection: 'row', gap: spacing.sm },
  answer: { flexGrow: 1, paddingHorizontal: spacing.md },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusText: { ...typography.smallStrong, color: colors.textMuted, flexShrink: 1 },
  statusOn: { color: colors.text },
});
