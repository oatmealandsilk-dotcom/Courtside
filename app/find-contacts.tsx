import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { Press } from '@/components/Press';
import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import { canReadContacts, type PhoneContact } from '@/features/contacts/phoneContacts';
import { textContact } from '@/features/contacts/textContact';
import { useContacts } from '@/features/contacts/useContacts';
import { SETTINGS_LINE } from '@/features/contacts/words';
import { notKnownAdult } from '@/features/players/age';
import { inviteLink } from '@/features/invite/referral';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { FollowPill } from '@/components/FollowPill';
import { confirmUnfollow } from '@/lib/confirm';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { PHONE_LINKING } from '@/lib/phoneLinking';
import { LESS_AI_ROUND2, corner } from '@/theme/look';
import { shownName } from '@/features/people/shownName';

/**
 * A plain, up-front word, before the phone's own question, whenever contacts
 * leave the phone: what goes, where, and what happens to it. Google Play asks
 * for it, and Apple's rules want the same clarity, so both phones say it (Oct 5).
 */
const INTRO = 'To find friends, CourtSide sends the phone numbers and emails in your contacts to its server, checks them against CourtSide accounts, then deletes them. Nothing from your contacts is saved or shown to anyone.';

const PAGE = 40;

/**
 * Find friends from your contacts (Oct 4, owner): which of the people in
 * your phone are already on CourtSide, with Follow, and a text invite with
 * your own link for the rest. Numbers and emails are checked once and not
 * kept (migration 88). Phone app only; a browser cannot read contacts.
 */
export default function FindContacts() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, followingIds, actions, prefs, users } = useApp();
  // An iPhone or iPad (Apple's 5.1.1(iv), build 22 review, Nov 12): opening this page is the ask, so Apple's Contacts
  // question comes first, with nothing of CourtSide's own on the page before or behind it ('asking'). Allowed: the
  // word about what goes to the server and the button, as before, so nothing leaves the phone until that tap.
  const { phase, found, others, shared, run, ask, more } = useContacts(!canReadContacts() ? 'unavailable' : Platform.OS === 'ios' ? 'asking' : 'start');
  useEffect(() => { if (phase === 'asking') void ask(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [shown, setShown] = useState(PAGE);
  const [hasPhone, setHasPhone] = useState(true);
  useEffect(() => { if (currentUserId) void actions.myPhone().then((p) => setHasPhone(!!p)).catch(() => undefined); }, [actions, currentUserId]);

  const link = currentUser ? inviteLink(currentUser.handle) : '';
  const invite = (contact: PhoneContact) => {
    haptics.tap();
    void textContact(contact, 'Come hit with me on CourtSide 🎾', link);
  };
  const following = useMemo(() => new Set(followingIds), [followingIds]);

  return (
    <Screen title="Find friends" compactTitle onBack={() => goBack()}>
      {phase === 'asking' ? (
        <View style={styles.intro}><CourtSpinner /></View>
      ) : phase === 'start' || phase === 'reading' ? (
        <View style={styles.intro}>
          <View style={styles.badge}><Ionicons name="people" size={24} color={colors.brand} /></View>
          <Text style={styles.title}>See who you know on CourtSide</Text>
          <Text style={styles.lead}>{INTRO}</Text>
          <Button label={phase === 'reading' ? 'Checking your contacts…' : 'Find friends from contacts'} onPress={() => void run()} loading={phase === 'reading'} full />
        </View>
      ) : phase === 'denied' ? (
        <EmptyState icon="lock-closed-outline" title="CourtSide can’t see your contacts" body={SETTINGS_LINE} action={{ label: 'Open Settings', onPress: () => void Linking.openSettings() }} />
      ) : phase === 'ask-again' ? (
        <EmptyState icon="lock-closed-outline" title="CourtSide can’t see your contacts" body="Tap Try again and choose Allow to find friends. Nothing from your contacts is kept." action={{ label: 'Try again', onPress: () => void run() }} />
      ) : phase === 'unavailable' ? (
        <EmptyState icon="phone-portrait-outline" title={Platform.OS === 'web' ? 'Find friends in the iPhone app' : 'Update CourtSide to use this'}
          body={Platform.OS === 'web' ? 'Checking your contacts works there, not in a browser. Here you can send friends your link.' : 'Finding friends from your contacts needs the newest version of the app.'}
          action={{ label: 'Invite friends', onPress: () => router.replace('/invite') }} />
      ) : phase === 'limit' ? (
        <EmptyState icon="time-outline" title="That’s enough for today" body="You can check your contacts again tomorrow." />
      ) : phase === 'failed' ? (
        <EmptyState icon="cloud-offline-outline" title="That didn’t work" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => void run() }} />
      ) : (
        <View style={styles.results}>
          {/* Not when "Let people find me from their contacts" is off (migration 89): a number would find no one to you. */}
          {PHONE_LINKING && !hasPhone && prefs.contactsFindable && currentUser && !notKnownAdult(currentUser) ? (
            <Press accessibilityRole="link" onPress={() => router.push('/link-phone')} style={styles.nudge}>
              <Ionicons name="call-outline" size={18} color={colors.brand} />
              <Text style={styles.nudgeText}>Link your phone number so friends can find you too</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Press>
          ) : null}

          {/* An iPhone shares only the people you choose, if you say so there: said, or the rest would read as not on CourtSide. */}
          {shared !== null ? (
            <Press accessibilityRole="button" onPress={() => void more()} style={styles.nudge}>
              <Ionicons name="person-add-outline" size={18} color={colors.brand} />
              <Text style={styles.nudgeText}>{`You shared ${shared} ${shared === 1 ? 'contact' : 'contacts'}. Add more`}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Press>
          ) : null}

          <Text style={styles.section}>On CourtSide{found.length ? ` · ${found.length}` : ''}</Text>
          {found.length === 0 ? <Text style={styles.empty}>None of your contacts are on CourtSide yet. Invite a few below.</Text> : null}
          {found.map(({ match, contactName }) => {
            const on = following.has(match.id);
            return (
              <View key={match.id} style={styles.row}>
                <Press accessibilityRole="link" accessibilityLabel={`Open ${shownName(match)}'s profile`} onPress={() => router.push(`/user/${match.id}`)} style={styles.who}>
                  <Avatar name={match.name || match.handle} seed={match.id} uri={match.avatarUrl} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>{shownName(match)}</Text>
                    {/* Their real name is the only name (Dec 15: the @handle is on their profile); under it, who they are in your phone. */}
                    {contactName ? <Text style={styles.meta} numberOfLines={1}>{contactName} in your contacts</Text> : null}
                  </View>
                </Press>
                {/* The pill knows about an ask sent to a private account: it reads Requested, not Follow. */}
                <FollowPill small soft={LESS_AI_ROUND2} following={on} userId={match.id} name={match.name || match.handle} onPress={() => { const who = users.find((u) => u.id === match.id); if (on && who) confirmUnfollow(who, () => actions.toggleFollow(match.id)); else actions.toggleFollow(match.id); }} />
              </View>
            );
          })}

          {others.length ? <Text style={[styles.section, { marginTop: spacing.lg }]}>Invite to CourtSide</Text> : null}
          {others.slice(0, shown).map((c) => (
            <View key={c.id} style={styles.row}>
              <View style={styles.who}>
                <Avatar name={c.name} seed={c.id} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>{c.name}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{c.phones[0]}</Text>
                </View>
              </View>
              <Press accessibilityRole="button" accessibilityLabel={`Invite ${c.name} by text`} onPress={() => invite(c)} hitSlop={buttonShape.smallSlop} style={[styles.pill, styles.pillOff]}>
                <Text style={[styles.pillText, styles.pillTextOff]}>Invite</Text>
              </Press>
            </View>
          ))}
          {others.length > shown ? <Button label={`Show more (${others.length - shown})`} variant="ghost" onPress={() => setShown((n) => n + PAGE)} full /> : null}
        </View>
      )}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  intro: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl, paddingHorizontal: spacing.sm },
  // Dec 22 polish: DESIGN's empty-state tile (56, 16 corners, brand-dim, the icon at 24 in brand) in place of a 72 disc,
  // on the start page, which asks; every "can't" page is the app's own quiet note (EmptyState).
  badge: { width: 56, height: 56, borderRadius: corner(16), alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandDim, marginBottom: spacing.xs },
  title: { ...typography.title, color: colors.text, textAlign: 'center' },
  // The body under the title at a reading measure (300, as an empty state's), not the page's full width.
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22, textAlign: 'center', maxWidth: 320, marginBottom: spacing.sm },
  results: { gap: 4 },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: corner(16), backgroundColor: colors.surfaceAlt, marginBottom: spacing.md },
  nudgeText: { ...typography.smallStrong, color: colors.text, flex: 1 },
  section: { ...typography.smallStrong, color: colors.textMuted, marginBottom: 4 },
  empty: { ...typography.small, color: colors.textFaint, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8 },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // A name in a row: body at 500 and 16 (DESIGN; PersonRow's), not body-strong.
  name: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted },
  pill: { height: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: colors.brand },
  pillOff: { borderWidth: 1, borderColor: colors.borderStrong },
  pillText: { ...typography.smallStrong },
  pillTextOn: { color: colors.brandInk },
  pillTextOff: { color: colors.text },
});
