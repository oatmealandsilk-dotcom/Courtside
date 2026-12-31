import { PRESS_DIM } from '@/theme/press';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Button } from '@/components/ui';
import { Wash } from '@/components/Wash';
import { inviteLink, type InviteCourt } from '@/features/invite/referral';
import { canReadContacts } from '@/features/contacts/phoneContacts';
import { CONTACTS_LABEL, FRIENDS_LINE, FRIENDS_TITLE } from '@/features/invite/friendsWords';
import * as haptics from '@/lib/haptics';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';
import { InkButton, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { mapWords } from '@/features/players/mapPeople';

/** No boxes (features/noBoxes): plain words on the page, no tinted card, no wash, no icon tile. */
const PLAIN = noBoxes(23);

/**
 * "You're early in Columbus": Find Players with nobody sharing a spot
 * within 30 miles. Rather than an empty map, the way to fill it: your own
 * link and a poster for your court. When there is a court to name (one you
 * follow, else the nearest public one), the link carries it, so a friend who
 * joins lands on that court's page.
 *
 * `friends` (Oct 5, owner: "Do all"): the same card for a teen, or anyone
 * not known to be an adult, with no friend on their map yet. Their map only
 * ever shows friends who follow each other with them, so the way to fill it
 * is the same link, carrying no court (a link or poster naming where a teen
 * plays would put them in front of strangers), and finding a friend by
 * their @handle. Nothing about who sees whom changes.
 *
 * It sits right under the map, so its button shows without scrolling, and
 * the tutorial's first tip lights the whole card (`leadRef`). It has the
 * prompt card's look, the same as the first-move page's and "Looking for
 * someone to play?" below it: a softly lifted card, a dim green tile with
 * the icon, the title and one line beside it, then the one green pill.
 */
export function EarlyInvite({ city, court, friends = false, leadRef }: { city: string | null; court: InviteCourt | null; friends?: boolean; /** The tutorial's target: the whole card. */ leadRef?: (node: View | null) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  if (!currentUser) return null;
  const carried = friends ? null : court;
  const link = inviteLink(currentUser.handle, carried);
  const share = async () => {
    try {
      const said = await shareOutside(carried ? `Hit with me at ${carried.name} on CourtSide` : friends ? 'Join me on CourtSide' : 'Hit with me on CourtSide', link);
      // Closed without sending (an iPhone or a browser can tell): no buzz for nothing.
      if (said === null) return;
      haptics.commit();
      if (said) showToast({ title: said, icon: 'link-outline' });
    } catch { /* the share sheet was closed */ }
  };
  const poster = () => router.push(court ? { pathname: '/club-poster', params: { court: court.id, name: court.name, lat: court.lat.toFixed(5), lng: court.lng.toFixed(5) } } : '/club-poster');
  return (
    // Never folded away by the phone's renderer, or the tutorial could not measure it.
    <View ref={leadRef} collapsable={false} style={PLAIN ? styles.plainCard : styles.card}>
      {PLAIN ? null : <View pointerEvents="none" style={styles.washClip}><Wash height={220} strength={0.6} fade={colors.surface} style={styles.wash} /></View>}
      <View style={styles.head}>
        {PLAIN ? null : <View style={styles.tile}><Ionicons name={friends ? 'people' : 'paper-plane'} size={20} color={colors.brand} /></View>}
        <View style={styles.headWords}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.title, PLAIN && styles.plainTitle]}>{friends ? FRIENDS_TITLE : city ? `You’re early in ${city}` : 'You’re early here'}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.body, PLAIN && styles.plainBody]}>{friends ? FRIENDS_LINE : mapWords('The map fills up with the people you already play with. Send them your link.', 'CourtSide fills up with the people you already play with. Send them your link.')}</Text>
        </View>
      </View>
      {/* The feature card's shape: one primary pill, one quiet link under it. */}
      <View style={[styles.actions, PLAIN && styles.plainActions]}>
        {PLAIN ? <InkButton small label="Share my link" onPress={() => { void share(); }} /> : <Button label="Share my link" onPress={() => { void share(); }} full />}
      </View>
      {/* The people you already know who are here (owner, Oct 6). A phone app with contacts only; the Find friends page keeps its own rules. */}
      {canReadContacts() ? (
        <Pressable accessibilityRole="link" accessibilityLabel={CONTACTS_LABEL} hitSlop={8} onPress={() => router.push('/find-contacts')} style={({ pressed }) => [styles.link, PLAIN && styles.plainLink, pressed && { opacity: PRESS_DIM }]}>
          <Ionicons name="people-outline" size={15} color={colors.textMuted} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>{CONTACTS_LABEL}</Text>
        </Pressable>
      ) : null}
      {friends ? (
        // Teen search (migration 118): by name or @handle, never by town.
        <Pressable accessibilityRole="link" accessibilityLabel="Find a friend by their @username" hitSlop={8} onPress={() => router.push({ pathname: '/search', params: { scope: 'players', find: 'friend' } })} style={({ pressed }) => [styles.link, PLAIN && styles.plainLink, pressed && { opacity: PRESS_DIM }]}>
          <Ionicons name="search" size={15} color={colors.textMuted} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>Find a friend by @username</Text>
        </Pressable>
      ) : (
        <>
          <Pressable accessibilityRole="link" accessibilityLabel={court ? `Print a poster for ${court.name}` : 'Print a poster'} hitSlop={8} onPress={poster} style={({ pressed }) => [styles.link, PLAIN && styles.plainLink, pressed && { opacity: PRESS_DIM }]}>
            <Ionicons name="print-outline" size={15} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkText}>{court ? 'Print a poster for my court' : 'Print a poster'}</Text>
          </Pressable>
          {court ? <Text style={PLAIN ? styles.plainFine : styles.fine} numberOfLines={2}>Both open on {court.name} for whoever joins.</Text> : null}
        </>
      )}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The prompt card, as "Looking for someone to play?" below it: surface, 20px corners, the soft lift, the wash inside it.
  card: { borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.lg, gap: spacing.sm },
  // The wash is clipped to the card's corners by a layer of its own, so the card's lift is not clipped with it.
  washClip: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: corner(20), overflow: 'hidden' },
  wash: { position: 'absolute', left: 0, right: 0, top: 0 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  plainCard: { paddingVertical: spacing.lg, gap: spacing.sm },
  plainTitle: { ...plainText.titleMd },
  plainBody: { ...plainText.bodyMd },
  plainActions: { alignItems: 'flex-start' },
  plainLink: { alignSelf: 'flex-start' },
  plainFine: { ...plainText.fine, marginTop: 0 },
  // The empty state's tile: the icon on Dim Green, as "Looking for someone to play?" and the first-move page hold theirs.
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  headWords: { flex: 1, minWidth: 0, gap: 2, paddingTop: 2 },
  title: { ...typography.heading, color: colors.text },
  body: { ...typography.small, color: colors.textMuted, lineHeight: 19, maxWidth: 420 },
  actions: { marginTop: spacing.sm, maxWidth: 440 },
  // 44 to the finger.
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', minHeight: 44 },
  linkText: { ...typography.smallStrong, color: colors.textMuted },
  fine: { ...typography.caption, letterSpacing: 0, color: colors.textFaint, textAlign: 'center' },
});
