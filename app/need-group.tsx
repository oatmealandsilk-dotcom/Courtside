import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Fold } from '@/components/ui/Fold';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, Button, Screen } from '@/components/ui';
import { TextAction } from '@/components/plain/Plain';
import { GroupInvitesSection } from '@/features/groups/GroupInvitesSection';
import { replaceWithStart } from '@/features/navigation/startTab';
import { countable, needGroupSoon } from '@/features/practiceGroup/practiceGroup';
import { useNeedsGroup } from '@/features/practiceGroup/usePracticeGroup';
import { demoShared } from '@/features/three/three';
import { goBack, useOnceInFront } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { NAME_MAX, tidyGroupName } from '@/store/feedGroups';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/** How often the page looks for someone who has joined, while it is on screen. */
const LOOK_EVERY_MS = 8000;
/** When someone was last let in: the page can be up twice (opened again over Settings), and only one copy moves on. */
let letInAt = 0;

/**
 * Where someone in no group of two or more waits while the lock is on (features/practiceGroup): join a group they are
 * invited to, find one, or start one and send its link. In the week before, it comes up once a day with Not now. The moment there are two in it, their days are next.
 */
export default function NeedGroupPage() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, feedGroups, feedGroupsAsked, feedGroupInvites, practiceGroup, actions } = useApp();
  const needs = useNeedsGroup();
  // In the week's notice before the lock: the day it starts, and a way past.
  const soon = needGroupSoon();
  const day = soon?.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const [busy, setBusy] = useState(false);
  // A group of one: theirs, still waiting for its second person.
  const solo = countable(feedGroups).find((g) => g.members.length === 1 && g.members[0].id === currentUserId);

  useEffect(() => {
    const look = () => { if (AppState.currentState !== 'background') void actions.loadFeedGroups(); };
    if (currentUserId) void actions.loadPracticeGroup();
    const t = setInterval(look, LOOK_EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') look(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  // In: on to picking their days, or into the app where the database has no practice groups yet.
  // (With Find groups or another page open over this one, once that has closed: it was replaced, whatever was typed in it.)
  const letIn = useOnceInFront(() => {
    if (needs !== false || Date.now() - letInAt < 5000) return;
    letInAt = Date.now();
    haptics.reward();
    replaceWithStart();
    if (practiceGroup === null) setTimeout(() => router.push('/practice-group'), 400);
  });
  useEffect(() => { if (needs === false) letIn(); }, [needs]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    if (busy || !currentUser) return;
    setBusy(true);
    // A name is on the link's page for anyone who has it: only a known adult's is used.
    const first = currentUser.ageGroup === 'adult' ? currentUser.name.trim().split(/\s+/)[0] : '';
    const named = tidyGroupName(first ? `${first}’s practice group` : '');
    try { await actions.createFeedGroup({ name: named && named.length <= NAME_MAX ? named : 'Our practice group', description: '', ask: false, discoverable: false }); }
    catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t go through. Try again.', icon: 'alert-circle-outline' }); }
    setBusy(false);
  };
  // A second tap, not the same one: a browser only opens its share sheet straight from a tap.
  const share = async () => {
    if (!solo) return;
    haptics.tap();
    try {
      const said = await shareOutside('Join my practice group on CourtSide', shareLink('group', solo.id, currentUser?.handle));
      if (said !== null) { if (said) showToast({ title: said, icon: 'link-outline' }); demoShared(solo.id); }
    } catch { showToast({ title: 'The link didn’t share', body: 'Try again.', icon: 'alert-circle-outline' }); }
  };

  // What happens next, under the buttons (kept while it folds away, so it never empties first).
  const note = solo ? 'You’re in as soon as one person joins from your link.' : feedGroupsAsked.length ? `You asked to join ${feedGroupsAsked[0].name}. You’re in once they say yes.` : '';
  const lastNote = useRef('');
  if (note) lastNote.current = note;

  return (
    <Screen title="Practice group" compactTitle>
      <View style={styles.page}>
        <View style={styles.seats} accessible accessibilityLabel="You, and a place for someone you play with">
          <Avatar uri={currentUser?.avatarUrl} name={currentUser?.name ?? 'You'} seed={currentUser?.avatarSeed ?? 'you'} size={72} />
          <View style={styles.empty}><Ionicons name="add" size={28} color={colors.textMuted} /></View>
        </View>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{day ? `Join a practice group by ${day}` : 'Join a practice group to keep playing'}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{day ? 'From then on, CourtSide only opens for people in a group. You need at least one other person in yours.' : 'Everyone on CourtSide plays with a group now. You need at least one other person in yours.'}</Text>
        {/* The last one answered folds away, as on Groups, and the buttons glide up. */}
        <Fold open={feedGroupInvites.length > 0} gap={spacing.md}><GroupInvitesSection invites={feedGroupInvites} /></Fold>
        {solo
          ? <Button label="Share my invite link" onPress={() => { void share(); }} full />
          : <Button label="Start a practice group" onPress={() => { void start(); }} loading={busy} disabled={busy} full />}
        <Button label="Find a group near me" variant="secondary" onPress={() => router.push('/find-groups')} full />
        <View accessibilityLiveRegion="polite"><Fold open={!!note} gap={spacing.md}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{note || lastNote.current}</Text></Fold></View>
        {soon ? <View style={styles.links}><TextAction label="Not now" tone="muted" onPress={() => goBack('/discuss')} /></View> : <View style={styles.links}>
          <TextAction label="Messages" tone="muted" onPress={() => router.push('/messages')} />
          <TextAction label="Settings" tone="muted" onPress={() => router.push('/settings')} />
        </View>}
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { paddingTop: spacing.xxl, gap: spacing.md, width: '100%', maxWidth: 460, alignSelf: 'center' },
  seats: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm },
  empty: { width: 72, height: 72, borderRadius: 36, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.display, fontSize: 26, lineHeight: 31, color: colors.text },
  lead: { ...typography.body, lineHeight: 21, color: colors.textMuted, marginBottom: spacing.sm },
  note: { ...typography.small, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
});
