import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Collapse } from '@/components/ui/Collapse';
import { FoldChevron } from '@/components/ui/FoldChevron';
import { plainList } from '@/components/plain/settingsCard';
import { Button, Screen } from '@/components/ui';
import { isSupabaseConfigured } from '@/lib/supabase';
import { replayTour } from '@/features/tour/tourStore';
import { TOUR_ON } from '@/features/tour/tourSeen';
import { useApp } from '@/store/AppContext';
import { useAiCoachOn } from '@/features/aiCoach/switch';
import { usePaidBooking } from '@/features/coaching/bookings';
import { DISCOVER } from '@/features/community/communityMapLook';
import { SCALES } from '@/features/players/ratingScales';
import { useInstantsOn } from '@/features/stories/instantsSwitch';
import { colors, spacing, typography } from '@/theme';

/** `go`: the button under an answer that takes you to what it is about. */
interface Topic { title: string; body: string; go?: { label: string; to: Href } }

const range = (scale: 'NTRP' | 'UTR') => `${SCALES[scale].min.toFixed(1)}–${SCALES[scale].max.toFixed(1)}`;

/**
 * The answers, as things stand for this person: the payment answer only once
 * paid booking is open to them, the AI coach's only once it is switched on,
 * and Instants only while they are (features/stories/instantsSwitch), so Help
 * never describes something they cannot find (App Review 2.1).
 */
function topicsFor({ aiCoachOn, paidBooking, instantsOn }: { aiCoachOn: boolean; paidBooking: boolean; instantsOn: boolean }): Topic[] {
  return [
  {
    title: 'How do I find someone to hit with?',
    body: `Open Community. Tap Up to hit on the map and friends who follow you back can see you’re up today. To join a hit near you, or say when you’re free to play, tap + and then Find a hit. To set up your own, tap + and then Schedule a hit.`,
    go: { label: 'Find a hit', to: '/find-hit' },
  },
  {
    title: 'Where are the hits I’m in?',
    body: 'Community, under the map: the ones you posted or joined come first in Open hits. Once someone joins, the hit has its own chat in Messages too.',
    go: { label: 'Open Messages', to: '/messages' },
  },
  {
    title: 'How do I log a session?',
    body: `Tap + and then Session. Start one when you get on court, or log one you have already played.${Platform.OS === 'ios' ? ' Sessions from a connected watch show up there to log.' : ''}`,
    go: { label: 'Log a session', to: '/log-session' },
  },
  {
    title: 'How do I join or start a group?',
    body: 'Messages → Find a group. Join one near you, or start your own and invite people. Your groups are also under Profile → ☰ → Groups.',
    go: { label: 'Find a group', to: '/find-groups' },
  },
  {
    title: 'How do I connect my watch?',
    body: Platform.OS === 'web'
      ? 'Profile → ☰ → Settings → Watch, health and nutrition. Apple Watch connects in the iPhone app, not on the website.'
      : 'Profile → ☰ → Settings → Watch, health and nutrition.',
    go: { label: 'Watch and health', to: '/health' },
  },
  {
    title: 'How do I invite a friend?',
    body: 'Profile → Share CourtSide. Show your QR code, or send your link.',
    go: { label: 'Share CourtSide', to: '/share-app' },
  },
  {
    title: 'Who can see me?',
    body: 'You choose in the Privacy center: a private account, who can see you on the map, and the players you blocked or muted.',
    go: { label: 'Privacy center', to: '/privacy-center' },
  },
  {
    title: 'How do I log out or delete my account?',
    body: 'Log out is at the end of Settings. Deleting your account is in Settings → Account center.',
    go: { label: 'Account center', to: '/account' },
  },
  {
    title: 'How does the feed decide what I see?',
    body: `${DISCOVER ? 'Discover' : 'The Feed'} mixes clips, ${instantsOn ? 'Instants' : 'photos'} and Community threads` + ', leaning toward newer ones, and deals them in a fresh order each time you open it. Things you have not seen come before things you have, and new players’ first posts appear near the top so they get a welcome. Muting someone removes their posts without unfollowing.',
  },
  {
    title: 'What is my NTRP or UTR badge?',
    // The ranges are the ones the rating box takes (ratingScales), so Help never asks for a number it then refuses.
    body: `It is the rating you chose when you joined. To change it: Profile → Edit profile → Rating. NTRP runs ${range('NTRP')}, UTR ${range('UTR')}. It only changes when you change it; nothing here rates you automatically.`,
    go: { label: 'Edit profile', to: '/edit-profile' },
  },
  {
    title: 'How do I ask a coach?',
    body: 'Coaching → Ask a coach. Describe what you are stuck on and add a clip if you have one. Questions are public, so other players learn from the answer too. Asking is free. You can also message a coach from their page.',
    go: { label: 'Ask a coach', to: '/ask-coach' },
  },
  ...(paidBooking ? [{
    title: 'How does paying for coaching work?',
    body: 'Pick a lesson on a coach\'s page and pay on Stripe\'s page. CourtSide never sees your card. Settings → Account center → Payments lists everything you have paid for.',
  }] : []),
  {
    title: 'How do I change my username?',
    body: 'Edit profile → Username. You can change it once every 30 days. Your old username is held for 14 days so nobody can take it, and invite links with it keep working.',
    go: { label: 'Change username', to: '/change-handle' },
  },
  ...(aiCoachOn ? [{
    title: 'Is the AI coach medical advice?',
    body: 'No. It builds training weeks from your profile, calendar, and any injury notes you add, and it will cap volume around those notes. It is general training information, not a diagnosis. See a professional for pain.',
  }] : []),
  {
    title: 'How do I block or report someone?',
    body: 'Open their profile and tap the ••• button in the top right. Blocking stops one-to-one messages between you and hides each of your posts, hits, threads and replies from the other. Your chat with them leaves your inbox. In a group chat you are both in, their messages are folded away for you. To report a post, use its ••• menu; to report a thread, the flag at the top of it; to report a comment, a reply or a chat message, press and hold it. A person reviews every report.',
  },
  {
    title: 'Where do my videos go?',
    body: isSupabaseConfigured ? 'Videos you post are uploaded to your account and shown only where you post them. Anything you delete is removed.' : 'In this demo build, nothing is uploaded. Videos stay on your device and disappear when you close the app.',
  },
  {
    title: 'How do I change the look?',
    // The website has two looks (ThemeProvider's WEB); the city courts are the app's.
    body: Platform.OS === 'web'
      ? 'Profile → ☰ → Theme. Pick Clean or Night, or turn on Match phone to follow your device; it applies everywhere straight away.'
      : 'Profile → ☰ → Theme. Pick a city court (Melbourne, Paris, London or New York), Night, or Clean; it applies everywhere straight away.',
    go: { label: 'Open Theme', to: '/theme' },
  },
  ];
}

export default function Help() {
  const { currentUser } = useApp();
  const styles = useThemedStyles(styleDefinitions);
  const [open, setOpen] = useState<number | null>(null);
  const aiCoachOn = useAiCoachOn() === true;
  const paidBooking = usePaidBooking();
  const instantsOn = useInstantsOn() === true;
  const TOPICS = topicsFor({ aiCoachOn, paidBooking, instantsOn });

  return (
    <Screen title="Help" compactTitle onBack={() => goBack()}>
      <Text style={styles.lead}>Quick answers first. If yours isn’t here, contact us at the end of this page.</Text>
      <View style={styles.card}>
        {TOPICS.map((topic, index) => {
          const expanded = open === index;
          return (
            <View key={topic.title}>
              {/* The hairline runs from the question's left edge, as Settings' do from their words (Dec 22 polish). */}
              {index > 0 ? <View style={styles.rule} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? null : index)}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <Text style={styles.question}>{topic.title}</Text>
                <FoldChevron open={expanded} size={17} />
              </Pressable>
              <Collapse open={expanded}>
                <Text style={styles.answer}>{topic.body}</Text>
                {topic.go ? <View style={styles.go}><Button label={topic.go.label} variant="secondary" size="sm" onPress={() => { if (topic.go) router.push(topic.go.to); }} /></View> : null}
              </Collapse>
            </View>
          );
        })}
      </View>
      <View style={[styles.card, styles.links]}>
        {[
          // The first-run tutorial again, from Community on the map, where the app opens (admins only until it is switched on for everyone).
          ...(TOUR_ON || currentUser?.isAdmin ? [{ icon: 'compass-outline' as const, label: 'Show the tutorial', role: 'button' as const, open: replayTour }] : []),
          { icon: 'mail-outline' as const, label: 'Contact us', role: 'link' as const, open: () => { void Linking.openURL('mailto:support@courtsidebase.com?subject=CourtSide'); } },
          { icon: 'book-outline' as const, label: 'Community Guidelines', role: 'link' as const, open: () => router.push('/guidelines') },
          { icon: 'shield-checkmark-outline' as const, label: 'Privacy center', role: 'link' as const, open: () => router.push('/privacy-center') },
          { icon: 'information-circle-outline' as const, label: 'About CourtSide', role: 'link' as const, open: () => router.push('/about') },
        ].map((link, index) => (
          <Pressable key={link.label} accessibilityRole={link.role} onPress={link.open} style={({ pressed }) => [styles.linkRow, pressed && styles.rowPressed]}>
            <View style={styles.linkLead}><Ionicons name={link.icon} size={20} color={colors.textMuted} /></View>
            <View style={[styles.linkBody, index > 0 && styles.rowBorder]}>
              <Text style={styles.question}>{link.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </View>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingBottom: spacing.lg },
  card: plainList,
  links: { marginTop: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 52 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // Dec 22 polish: the hairline between questions, from the words' edge to the card's right (it was edge to edge).
  rule: { marginLeft: spacing.lg, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  // The links: Settings' own rows, the icon in its muted ink in a fixed lead, the hairline from the words.
  linkRow: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: spacing.lg },
  linkLead: { width: 26, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  linkBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: spacing.md, paddingRight: spacing.lg },
  // Under a finger, the tint Settings' rows take.
  rowPressed: { backgroundColor: colors.surfaceAlt },
  question: { ...typography.body, color: colors.text, flex: 1 },
  go: { alignItems: 'flex-start', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  answer: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
});
