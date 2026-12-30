import { PRESS_DIM } from '@/theme/press';
import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SwipePressable } from '@/components/SwipePressable';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { FeedGroupInvite, ID } from '@/data/types';
import { Fold, FoldList } from '@/components/ui/Fold';
import { WebHitLayer } from '@/components/WebHitLayer';
import { GroupTile } from '@/features/groups/GroupTile';
import { popUp } from '@/features/notifications/whereTo';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { MAX_GROUPS } from '@/store/feedGroups';
import { buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { LESS_AI as LESS_AI_LOOK } from '@/theme/look';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { InkButton, PlainActions, TextAction } from '@/components/plain/Plain';
// The iPhone has Discover in the Feed's place (no Feed, no top row): a Join's note says where the group is there (sweep, Nov 30).
import { DISCOVER } from '@/features/community/communityMapLook';
import { WEB_DISCOVER } from '@/features/feed/webNewFeed';

/** No boxes (features/noBoxes): the hand-made row (a small Join at its end, Not now in words), Join in ink. */
const PLAIN = noBoxes(44);
const LESS_AI = LESS_AI_LOOK || PLAIN;

/*
 * Invites to groups waiting for your answer (migration 181), as one
 * self-contained block: the Groups sheet (the Feed's "+") puts it first, the
 * Groups page above "Your groups". Each row is the group's face, who invited
 * you, and Join / Not now. Join gets you in ("You're in Silver Lake
 * sunrise"), Ask to join or not (migration 182: whoever invited you let you
 * in); only someone an admin took out, invited by a member who isn't an
 * admin, is asked about to the admins instead; Not now clears it and tells nobody. Already in 3
 * groups, Join is dimmed from the start (as Create a group is) and the cap
 * is said once under them, with a way to your groups; Not now still works. Tapping the
 * group opens its page, where the same Join waits. Nothing at all when there
 * are no invites.
 */

export function inviterName(inv: FeedGroupInvite, users: { id: ID; name: string }[]): string {
  const u = users.find((x) => x.id === inv.inviterId);
  return (u?.name ?? inv.inviterName ?? 'Someone').split(' ')[0] || 'Someone';
}

/** Manage's reach: a 16pt word to 44pt, sideways no further than before. */
const MANAGE_SLOP = { top: 14, bottom: 14, left: 8, right: 8 } as const;

/** Under the invites when you're already in the most groups anyone can be in. */
export const INVITE_FULL = `You’re in ${MAX_GROUPS} groups, the most anyone can be in. Leave one to join another.`;

/** What a finished Join says, as a toast. `id`: a tap on it opens the group (none from the group's own page, where you already are). */
export function toastForJoin(outcome: string, name: string, id?: ID) {
  const href = id ? popUp.group(id) : undefined;
  if (outcome === 'requested') showToast({ title: 'Sent to the admins', body: `You were taken out of ${name}, so an admin lets you back in.`, icon: 'hourglass-outline', href });
  else if (outcome === 'joined' || outcome === 'already') showToast({ title: `You’re in ${name}`, body: DISCOVER ? 'It’s under Your groups at the top of Discover.' : WEB_DISCOVER ? 'It’s under Your groups at the top of your Feed’s Posts.' : 'Its feed is on your Feed’s top row.', icon: 'checkmark-circle-outline', href });
}

export function GroupInvitesSection({ onOpen, hideManage = false, invites }: {
  /** Opens a page: the group's, or Groups (Manage). A sheet passes its own, so it closes first. */
  onOpen?: (href: string) => void;
  /** On the Groups page itself: no "Manage" (it opened a second copy of the page). */
  hideManage?: boolean;
  /** The invites to show, when the page keeps the last ones drawn while the block folds away; the app's own otherwise. */
  invites?: FeedGroupInvite[];
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { feedGroupInvites: appInvites, feedGroups, users, actions } = useApp();
  const feedGroupInvites = invites ?? appInvites;
  // Which invite is being answered, and which way, so only that button spins.
  const [answering, setAnswering] = useState<{ id: ID; accept: boolean } | null>(null);
  // A Join that could not go through, under its row (the 3-group cap, say).
  const [problem, setProblem] = useState<{ id: ID; text: string; full: boolean } | null>(null);
  if (!feedGroupInvites.length) return null;
  const open = (href: string) => (onOpen ? onOpen(href) : router.push(href as never));
  // In 3 groups already: said up front, not only after a Join. (Not counting a group whose invite is still drawn: one
  // just joined, folding away, never says the cap under itself.)
  const full = feedGroups.filter((g) => !feedGroupInvites.some((inv) => inv.groupId === g.id)).length >= MAX_GROUPS;

  const answer = async (inv: FeedGroupInvite, accept: boolean) => {
    if (answering) return;
    // Not now is done on the tap; only Join waits for the server's word (is there room in your 3, may you be in it).
    if (accept) setAnswering({ id: inv.groupId, accept });
    setProblem(null);
    const out = await actions.answerFeedGroupInvite(inv.groupId, accept);
    // In: its row folds away as it is, never offering Join again for that moment.
    if (accept && out.ok) setTimeout(() => setAnswering((now) => (now?.id === inv.groupId ? null : now)), 400);
    else if (accept) setAnswering(null);
    if (out.ok) { toastForJoin(out.outcome, inv.name, inv.groupId); return; }
    if (out.word === 'not_found') { showToast({ title: out.error, icon: 'alert-circle-outline' }); return; }
    setProblem({ id: inv.groupId, text: out.error, full: out.word === 'group_limit' });
  };

  // Why a Join can't be: under its own row, or under them all when it is the cap.
  const note = (text: string, manage: boolean, style?: object) => (
    <View style={[styles.problem, style]} accessibilityLiveRegion="polite">
      <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
      <Text style={styles.problemText}>{text}</Text>
      {/* Not on the Groups page itself, where it opened a second Groups page over the first (sweep Dec 15). */}
      {manage && !hideManage ? (
        <Press reach={false} accessibilityRole="link" accessibilityLabel="Manage your groups" hitSlop={MANAGE_SLOP} onPress={() => open('/groups')}>
          <WebHitLayer slop={MANAGE_SLOP} />
          <Text style={styles.link}>Manage</Text>
        </Press>
      ) : null}
    </View>
  );

  return (
    <View style={styles.part}>
      <Text style={styles.section} accessibilityRole="header">Invites</Text>
      <View style={styles.card}>
        {/* An answered invite folds away and the rows under it glide up (sweep Dec 15: they jumped). */}
        <FoldList items={feedGroupInvites} keyOf={(inv) => inv.groupId} render={(inv, i) => {
          const who = inviterName(inv, users);
          const members = `${inv.memberCount} ${inv.memberCount === 1 ? 'member' : 'members'}`;
          const busyHere = answering?.id === inv.groupId;
          const p = problem?.id === inv.groupId && !(full && problem.full) ? problem : null;
          return (
            <View style={[styles.row, i > 0 && styles.line]}>
              <View style={LESS_AI ? styles.groupLine : undefined}>
              <Press
                accessibilityRole="link"
                accessibilityLabel={`${who} invited you to ${inv.name}, ${inv.ask ? 'Ask to join' : 'Open'}, ${members}. Open it`}
                onPress={() => open(`/g/${inv.groupId}`)}
                style={styles.group}
              >
                <GroupTile name={inv.name} look={inv.look} size={44} />
                <View style={styles.words}>
                  <Text style={styles.who} numberOfLines={1}>{who} invited you</Text>
                  <Text style={styles.name} numberOfLines={1}>{inv.name}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{inv.ask ? 'Ask to join' : 'Open'} · {members}</Text>
                </View>
              </Press>
              {/* The hand-made look (Oct 24): a small soft Join at the row's end, Not now a text link under the words. */}
              {LESS_AI && !PLAIN ? (
                <SwipePressable
                  accessibilityRole="button"
                  accessibilityLabel={`Join ${inv.name}`}
                  accessibilityHint={full ? INVITE_FULL : undefined}
                  accessibilityState={{ busy: busyHere && answering?.accept, disabled: !!answering || full }}
                  disabled={!!answering || full}
                  hitSlop={6}
                  onPress={() => { void answer(inv, true); }}
                  style={({ pressed }) => [styles.joinSoft, PLAIN && styles.joinInk, full && styles.btnOff, (pressed || (!!answering && !(busyHere && answering?.accept))) && styles.btnDim]}
                >
                  {busyHere && answering?.accept ? <ActivityIndicator size="small" color={colors.brand} /> : <Text style={[styles.btnText, styles.joinSoftText, PLAIN && styles.joinInkText]}>Join</Text>}
                </SwipePressable>
              ) : null}
              </View>
              {PLAIN ? (
                // No boxes: the two answers together at the right, under the words: Not now, then a quiet Join (one per invite).
                <PlainActions style={styles.plainAnswers}>
                  <TextAction small tone="muted" label={busyHere && !answering?.accept ? 'Not now…' : 'Not now'} accessibilityLabel={`Not now, ${inv.name}`} disabled={!!answering} onPress={() => { void answer(inv, false); }} />
                  <InkButton small tone="quiet" label="Join" accessibilityLabel={`Join ${inv.name}`} loading={busyHere && answering?.accept} disabled={!!answering || full} onPress={() => { void answer(inv, true); }} />
                </PlainActions>
              ) : LESS_AI ? (
                <SwipePressable
                  accessibilityRole="button"
                  accessibilityLabel={`Not now, ${inv.name}`}
                  accessibilityState={{ busy: busyHere && !answering?.accept, disabled: !!answering }}
                  disabled={!!answering}
                  hitSlop={8}
                  onPress={() => { void answer(inv, false); }}
                  style={({ pressed }) => [styles.notNow, (pressed || !!answering) && styles.btnDim]}
                >
                  <Text style={styles.notNowText}>{busyHere && !answering?.accept ? 'Not now…' : 'Not now'}</Text>
                </SwipePressable>
              ) : <View style={styles.buttons}>
                <SwipePressable
                  accessibilityRole="button"
                  accessibilityLabel={`Join ${inv.name}`}
                  accessibilityHint={full ? INVITE_FULL : undefined}
                  accessibilityState={{ busy: busyHere && answering?.accept, disabled: !!answering || full }}
                  disabled={!!answering || full}
                  hitSlop={4}
                  onPress={() => { void answer(inv, true); }}
                  style={({ pressed }) => [styles.btn, styles.btnJoin, full && styles.btnOff, (pressed || (!!answering && !(busyHere && answering?.accept))) && styles.btnDim]}
                >
                  {busyHere && answering?.accept ? <ActivityIndicator size="small" color={colors.brandInk} /> : <Text style={[styles.btnText, styles.btnTextJoin]}>Join</Text>}
                </SwipePressable>
                <SwipePressable
                  accessibilityRole="button"
                  accessibilityLabel={`Not now, ${inv.name}`}
                  accessibilityState={{ busy: busyHere && !answering?.accept, disabled: !!answering }}
                  disabled={!!answering}
                  hitSlop={4}
                  onPress={() => { void answer(inv, false); }}
                  style={({ pressed }) => [styles.btn, styles.btnQuiet, (pressed || (!!answering && !(busyHere && !answering?.accept))) && styles.btnDim]}
                >
                  {busyHere && !answering?.accept ? <ActivityIndicator size="small" color={colors.textMuted} /> : <Text style={[styles.btnText, styles.btnTextQuiet]}>Not now</Text>}
                </SwipePressable>
              </View>}
              {p ? note(p.text, p.full, styles.problemIn) : null}
            </View>
          );
        }} />
      </View>
      {/* It opens as the joined invite folds away: what is under both glides once, with no jump first (Dec 29). */}
      <Fold open={full} gap={spacing.sm}>{note(INVITE_FULL, true)}</Fold>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  part: { gap: spacing.sm },
  section: { ...typography.bodyStrong, color: colors.text },
  // No boxes: the same surface as "Your groups" under it, on the same hairline.
  card: plainList,
  groupLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  joinSoft: { height: buttonShape.smallHeight, minWidth: 64, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  joinSoftText: { color: colors.brand },
  joinInk: { backgroundColor: colors.surfaceAlt },
  plainAnswers: { marginTop: spacing.xs },
  joinInkText: { color: colors.text },
  notNow: { alignSelf: 'flex-start', marginLeft: 44 + spacing.md, paddingVertical: 2 },
  notNowText: { ...typography.small, color: colors.textMuted },
  row: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg, gap: spacing.sm },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  group: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, ...(LESS_AI ? { flex: 1, minWidth: 0 } : null) },
  words: { flex: 1, minWidth: 0, gap: 1 },
  who: { ...typography.small, color: colors.textMuted },
  name: { ...typography.body, ...font('600'), color: colors.text },
  meta: { ...typography.small, color: colors.textFaint },
  // Join is the one green thing to press; Not now is quiet. They sit under the words, lined up with them.
  buttons: { flexDirection: 'row', gap: spacing.sm, paddingLeft: 44 + spacing.md },
  btn: { flex: 1, height: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center' },
  btnJoin: { backgroundColor: colors.surfaceAlt },
  btnQuiet: { backgroundColor: colors.surfaceAlt },
  btnDim: { opacity: PRESS_DIM },
  // In 3 groups: Join dimmed as Create a group is.
  btnOff: { opacity: 0.45 },
  btnText: { ...typography.smallStrong },
  btnTextJoin: { color: colors.text },
  btnTextQuiet: { color: colors.textMuted },
  problem: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  problemIn: { marginLeft: 44 + spacing.md },
  problemText: { ...typography.small, color: colors.text, flex: 1, lineHeight: 18 },
  link: { ...typography.smallStrong, color: colors.brand },
});
