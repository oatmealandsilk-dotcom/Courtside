import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CURRENT_USER_ID, userById } from '@/data/mock/users';
import type { SurfacePreference, User } from '@/data/types';
import { localDay } from '@/features/practice/stats';
import { font } from '@/theme';
import { ThemeScope, themeList, themes, type ThemeName } from '@/theme/ThemeProvider';
import { artSet } from './art';
import type { CardArt } from './cardArt';
import { CARD_WINDOW, cardDaysOf, useCardDays, type CardDays } from './cardDays';
import { CollectibleCard } from './CollectibleCard';
import { CARD_NAMES, CARD_TIERS, HOW_TO_EARN } from './tiers';

/** A court's name as the Theme page says it (never a tournament's). */
export const courtLabel = (court: ThemeName) => themeList.find((t) => t.name === court)?.label ?? court;

/**
 * The pictures' three players (the gallery's ?carddays=1, 9 or 22), as days ago, today first: a new player's first
 * day (today); a steady one, twice a week or so, on a 3-day streak; a busy one, most days, on a 9-day streak. Any
 * other count is spread evenly over the 30 days, today first.
 */
const SAMPLES: Record<number, number[]> = {
  1: [0],
  9: [0, 1, 2, 5, 9, 13, 17, 21, 25],
  22: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 13, 14, 15, 17, 18, 20, 21, 22, 24, 25, 27],
};

/** A sample player's last 30 days with `count` of them played (the pictures' states, never a real player's). */
export function sampleCardDays(count: number, now: Date = new Date()): CardDays {
  const n = Math.max(0, Math.min(CARD_WINDOW, Math.round(count)));
  const back = SAMPLES[n] ?? Array.from({ length: n }, (_, i) => Math.floor((i * CARD_WINDOW) / Math.max(1, n)));
  return cardDaysOf(new Set(back.map((d) => localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 12)))), now);
}

/**
 * Every profile card on one page, at the phone's width, for looking at the cards' art side by side (Dec 15): each
 * court asked for in a section of its own, drawn in that court's colours (a ThemeScope, as the share screen's colour
 * dots do), every card in the picker's order with its name and how it is earned over it. Every card shows the demo's
 * own player (Alex Rivera: NTRP 4.0, 24-17, 128 hours, LA Metro Open in 26 days), so only the art differs.
 *
 * The cards' days are that player's own last 30 days (useCardDays: signed in as them, ?as=you, their whole log; else
 * only what anyone may see of it), or a sample player's (`sample`, ?carddays=9) for the pictures' states. `surface`
 * (?surface=indoor) swaps the player's court, for the longest line of how they play ("Aggressive baseliner ·
 * Indoor court").
 *
 * Only the demo website draws it (CardGalleryHost, ?cards=all). Each card's picture sits in a box of its own the
 * width of the page (data-testid "cardshot-<court>-<card>"), for the capture script (scripts/card-art-shots.mjs).
 */
export function CardGallery({ courts, art, still, sample = null, surface = null }: {
  courts: ThemeName[];
  art: CardArt;
  still: boolean;
  sample?: number | null;
  surface?: SurfacePreference | null;
}) {
  const found = userById(CURRENT_USER_ID);
  const user = useMemo(() => (found && surface ? { ...found, profile: { ...found.profile, preferredSurface: surface } } : found), [found, surface]);
  const real = useCardDays(found?.id);
  const days = useMemo(() => (sample === null ? real : sampleCardDays(sample)), [sample, real]);
  const first = themes[courts[0] ?? 'clean'];
  // Ready once the page has been laid out twice over (each face draws to its own measured size after the first).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let a = 0;
    let b = 0;
    const t = setTimeout(() => { a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setReady(true)); }); }, 400);
    return () => { clearTimeout(t); cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, []);
  if (!user) return <View style={[styles.fill, { backgroundColor: first.bg }]}><Text style={{ color: first.text }}>No demo player.</Text></View>;
  return (
    <ScrollView style={[styles.fill, { backgroundColor: first.bg }]} contentContainerStyle={styles.page}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: first.text }]}>Profile cards</Text>
        <Text style={[styles.lede, { color: first.textMuted }]}>{artSet(art).idea}. The same words on every card; only the picture changes.</Text>
        <Text testID="card-gallery-days" style={[styles.lede, { color: first.textMuted }]}>
          {sample === null ? `${user.name}'s own last ${CARD_WINDOW} days: ${days.count} played.` : `A sample player: ${days.count} of the last ${CARD_WINDOW} days played.`}
        </Text>
      </View>
      {courts.map((court) => (
        <ThemeScope key={court} theme={court}>
          <CourtCards court={court} art={art} still={still} user={user} days={days} />
        </ThemeScope>
      ))}
      {ready ? <View testID="card-gallery-ready" style={styles.mark} /> : null}
    </ScrollView>
  );
}

function CourtCards({ court, art, still, user, days }: { court: ThemeName; art: CardArt; still: boolean; user: User; days: CardDays }) {
  // The court's own palette by name, never the live colours (see ThemeScope): this section may draw again on its own.
  const pal = themes[court];
  return (
    <View testID={`cardcourt-${court}`} style={[styles.court, { backgroundColor: pal.bg }]}>
      <Text style={[styles.courtName, { color: pal.text }]}>{courtLabel(court)}</Text>
      {CARD_TIERS.map((tier) => (
        <View key={tier}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: pal.text }]}>{CARD_NAMES[tier]}</Text>
            <Text style={[styles.how, { color: pal.textMuted }]}>{HOW_TO_EARN[tier]}</Text>
          </View>
          <View testID={`cardshot-${court}-${tier}`} style={styles.shot}>
            <CollectibleCard user={user} tier={tier} days={days} art={art} still={still} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingBottom: 40 },
  head: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 8, gap: 4 },
  title: { ...font('600'), fontSize: 28, letterSpacing: -0.5 },
  lede: { ...font('400'), fontSize: 14, lineHeight: 20 },
  court: { paddingTop: 20, paddingBottom: 12 },
  courtName: { ...font('600'), fontSize: 20, letterSpacing: -0.3, paddingHorizontal: 16, paddingBottom: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12 },
  name: { ...font('600'), fontSize: 15 },
  how: { ...font('400'), fontSize: 13 },
  // The card on the page as the profile has it: the page's 16-point margin, a little of the page above and below.
  shot: { paddingHorizontal: 16, paddingVertical: 10 },
  mark: { width: 1, height: 1 },
});
