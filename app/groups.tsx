import { PRESS_DIM } from '@/theme/press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Button, EmptyState, Screen } from '@/components/ui';
import { Fold, FoldList } from '@/components/ui/Fold';
import { GroupInvitesSection } from '@/features/groups/GroupInvitesSection';
import { GroupTile } from '@/features/groups/GroupTile';
import { groupFailed } from '@/features/groups/groupFailed';
import { goBack } from '@/lib/goBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { usePracticeGroup } from '@/features/practiceGroup/usePracticeGroup';
import { useApp } from '@/store/AppContext';
import { MAX_GROUPS } from '@/store/feedGroups';
import { colors, font, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { LESS_AI } from '@/theme/look';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/*
 * Groups (migration 67): the ones you are in, the ones you asked to join,
 * and a button that opens a short sheet to start one (group-form). Reached
 * from Profile, and from "Manage" in Find groups (the Feed's "+"). Groups
 * are for everyone, teens included (migration 149).
 */

export default function Groups() {
  const styles = useThemedStyles(styleDefinitions);
  const { feedGroups, feedGroupsAsked, feedGroupsOn, feedGroupInvites, currentUserId, actions } = useApp();
  useEffect(() => { if (currentUserId) void actions.loadFeedGroups(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The practice group's streak on its row, or a way to pick one (features/practiceGroup).
  const practice = usePracticeGroup();
  const streak = practice && practice !== 'off' ? practice : null;
  const count = feedGroups.length;
  const full = count >= MAX_GROUPS;
  // They could not be read (no signal): said, with Try again, never "You're not in a group yet". Still on their way: the spinner.
  const off = feedGroupsOn === false;
  // (A link opened cold has no account yet for a moment: that is on its way too, not "You're not in a group yet".)
  const arriving = useStillLoading();
  const loading = feedGroupsOn === null && (!!currentUserId || arriving) && count === 0;
  const [retrying, setRetrying] = useState(false);
  const retry = () => { if (retrying) return; setRetrying(true); void actions.loadFeedGroups().catch(() => undefined).finally(() => setRetrying(false)); };

  return (
    <Screen title="Groups" compactTitle onBack={() => goBack()}>
      {LESS_AI ? null : <Text style={styles.intro}>A group’s feed shows everything its members post.</Text>}

      {/* The last invite answered folds the whole block away, so what is under it glides up rather than jumping; no
          Manage here, the page it opened (sweep Dec 15). Not drawn until your groups are in: they come together, so a
          page opened from a link has the invites there already, not unfolding and pushing your groups down. */}
      {loading ? null : <Fold open={feedGroupInvites.length > 0}><View style={styles.invites}><GroupInvitesSection hideManage invites={feedGroupInvites} /></View></Fold>}

      {/* (Nor this heading, nor Start a group below, until then: only the wheel, so nothing already read moves.) */}
      {loading ? null : <View style={styles.sectionRow}>
        <Text style={styles.section}>Your groups</Text>
        {count > 0 && !full && !off ? <TextAction label="Find a group" tone="brand" small onPress={() => router.push('/find-groups')} /> : LESS_AI && !off ? <Text style={styles.sectionCount} accessibilityLabel={`${count} of ${MAX_GROUPS} groups`}>{count} of {MAX_GROUPS}</Text> : null}
      </View>}
      {off ? (
        <EmptyState icon="cloud-offline-outline" title="Groups didn’t load" body="Check your connection and try again." action={{ label: retrying ? 'Trying again…' : 'Try again', onPress: retry }} />
      ) : loading ? (
        <View style={styles.loading}><CourtSpinner size={28} /></View>
      ) : count === 0 ? (
        <View style={[styles.card, styles.emptyCard]}>
          <Ionicons name="people-outline" size={22} color={colors.textFaint} />
          <Text style={styles.emptyTitle}>You’re not in a group yet</Text>
          {LESS_AI ? null : <Text style={styles.emptyBody}>Start one below, or find one near you.</Text>}
          <TextAction label="Find a group" tone="brand" small onPress={() => router.push('/find-groups')} />
        </View>
      ) : (
        <View style={styles.card}>
          {/* A group joined or left folds in or out; the rows under it glide (sweep Dec 15). */}
          <FoldList items={feedGroups} keyOf={(g) => g.id} render={(g, i) => {
            const admin = g.members.some((m) => m.id === currentUserId && m.admin);
            const asking = admin ? g.requests.length : 0;
            const members = `${g.members.length} ${g.members.length === 1 ? 'member' : 'members'}`;
            return (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${g.name}, ${members}${admin ? ', you’re the admin' : ''}${asking ? `, ${asking} asking to join` : ''}`}
                onPress={() => router.push({ pathname: '/g/[id]', params: { id: g.id } })}
                style={({ pressed }) => [styles.row, i > 0 && styles.line, pressed && styles.pressed]}
              >
                <GroupTile name={g.name} look={g.look} size={48} />
                <View style={styles.words}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name} numberOfLines={1}>{g.name}</Text>
                    {admin ? <View style={styles.chip}><Text style={styles.chipText}>Admin</Text></View> : null}
                  </View>
                  <Text style={styles.meta} numberOfLines={1}>
                    {members}
                    {asking ? <Text style={styles.metaOn}>{` · ${asking} asking to join`}</Text> : g.description ? ` · ${g.description}` : null}
                  </Text>
                </View>
                {asking ? <View style={styles.dot} /> : null}
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </Pressable>
            );
          }} />
        </View>
      )}
      {/* Read on its own, so it can come a moment after your groups: it unfolds, and what is under it glides. */}
      <Fold open={count > 0 && practice !== undefined && practice !== 'off'}>
        <View style={[styles.card, styles.practice]}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={streak ? `Group streak, ${streak.streak} ${streak.streak === 1 ? 'week' : 'weeks'}` : 'Pick your practice group'}
            onPress={() => router.push('/practice-group')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Ionicons name="flame" size={24} color={streak?.streak ? colors.clay : colors.textFaint} />
            <View style={styles.words}>
              <Text style={styles.name} numberOfLines={1}>{streak ? `${streak.streak}-week group streak` : 'Start a group streak'}</Text>
              <Text style={styles.meta} numberOfLines={1}>{streak ? feedGroups.find((g) => g.id === streak.groupId)?.name ?? 'Your practice group' : 'Pick a group and how many days you’ll play'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </Pressable>
        </View>
      </Fold>
      {off || loading ? null : LESS_AI ? (full ? <Text style={styles.footnote}>You can be in up to {MAX_GROUPS} groups.</Text> : null) : full ? null : <Text style={styles.footnote}>You can be in up to {MAX_GROUPS} groups · {count} of {MAX_GROUPS}</Text>}

      {/* A request called off folds away, the last one with the block (sweep Dec 15). */}
      <Fold open={feedGroupsAsked.length > 0}>
        <Text style={[styles.section, styles.sectionAlone]}>Waiting for a yes</Text>
        <View style={styles.card}>
          <FoldList items={feedGroupsAsked} keyOf={(a) => a.id} render={(a, i) => (
            // Narrow (a small phone, big text): Cancel goes under the name rather than squeezing it out of sight.
            <View style={[styles.row, styles.rowWraps, i > 0 && styles.line]}>
              {/* Its page: with nobody left in it to say yes, that is where to ask again. */}
              <Pressable accessibilityRole="link" accessibilityLabel={`${a.name}, asked to join`} onPress={() => router.push({ pathname: '/g/[id]', params: { id: a.id } })} style={({ pressed }) => [styles.askedOne, pressed && styles.pillPressed]}>
                <GroupTile name={a.name} look={a.look} size={40} />
                <View style={styles.words}>
                  <Text style={styles.name} numberOfLines={1}>{a.name}</Text>
                  <Text style={styles.meta}>Asked to join</Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Cancel your request to join ${a.name}`}
                hitSlop={8}
                onPress={() => { void actions.leaveFeedGroup(a.id).catch(groupFailed); }}
                style={({ pressed }) => [styles.pill, styles.pillEnd, pressed && styles.pillPressed]}
              >
                <Text style={styles.pillText}>Cancel</Text>
              </Pressable>
            </View>
          )} />
        </View>
      </Fold>

      {loading ? null : <View style={styles.start}>
        {/* No boxes: ink, sized to its words, at the left, not a full-width green slab. */}
        {noBoxes(44) ? <View style={{ alignItems: 'flex-start' }}><InkButton label="Start a group" onPress={() => router.push('/group-form')} disabled={full || off} /></View> : <Button
          label="Start a group"
          onPress={() => router.push('/group-form')}
          disabled={full || off}
          full
        />}
        {full ? <Text style={[styles.startWhy, noBoxes(44) && styles.startWhyLeft]}>You’re in {MAX_GROUPS} groups, the most anyone can be in. Leave one to start another.</Text> : null}
      </View>}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  practice: { marginTop: spacing.md },
  intro: { ...typography.body, color: colors.textMuted },
  invites: { paddingTop: spacing.xl },
  loading: { alignItems: 'center', paddingVertical: 60 },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: spacing.xl, paddingBottom: spacing.sm },
  section: { ...typography.bodyStrong, color: colors.text },
  sectionCount: { ...typography.small, color: colors.textFaint },
  sectionAlone: { paddingTop: spacing.xl, paddingBottom: spacing.sm },
  // The grouped list of Settings: a shade off the page, rows on hairlines.
  card: plainList,
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, minHeight: 72 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceAlt },
  words: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.body, ...font('600'), color: colors.text, flexShrink: 1 },
  meta: { ...typography.small, color: colors.textMuted },
  metaOn: { color: colors.brand, ...font('600') },
  chip: { paddingHorizontal: 7, height: 20, borderRadius: radius.pill, backgroundColor: colors.brandDim, justifyContent: 'center' },
  chipText: { ...typography.caption, letterSpacing: 0.2, color: colors.brand },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  footnote: { ...typography.small, color: colors.textFaint, paddingTop: spacing.sm },
  emptyCard: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  emptyTitle: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.xs },
  emptyBody: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  // Cancel, beside a request: plain words in a soft pill, the way Remove is on a chat group.
  pill: { paddingHorizontal: 12, height: 30, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  pillPressed: { opacity: PRESS_DIM },
  pillText: { ...typography.smallStrong, color: colors.text },
  // A request's row when it is too narrow for the name and Cancel side by side: the name keeps room for a few
  // letters and Cancel wraps under it, at the right. Wide enough (any phone at its usual text size): one line, as before.
  rowWraps: { flexWrap: 'wrap' },
  // Its picture, and never less than 96 for its name.
  askedOne: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minWidth: 40 + spacing.md + 96 },
  pillEnd: { marginLeft: 'auto' },
  start: { marginTop: spacing.xl, gap: spacing.sm },
  startWhy: { ...typography.small, color: colors.textMuted, textAlign: 'center', lineHeight: 19, paddingHorizontal: spacing.lg },
  // Under the button that stands at the left.
  startWhyLeft: { textAlign: 'left', paddingHorizontal: 0 },
});
