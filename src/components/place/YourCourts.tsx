import { PRESS_SHRINK } from '@/theme/press';
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SwipePressable } from '@/components/SwipePressable';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HereTag } from '@/components/place/CourtLife';
import type { FollowedCourt } from '@/data/types';
import { HitGlyph } from '@/components/HitGlyph';
import { hitShort } from '@/features/hits/format';
import { hitOverAt } from '@/features/hits/visible';
import { openCourt } from '@/features/players/courtLink';
import { nowStatus } from '@/features/players/courtSummary';
import { awayWords, milesBetween } from '@/features/players/geo';
import { useOpenClock } from '@/features/players/useOpenClock';
import type { LatLng } from '@/features/players/positions';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { FirstReveal } from '@/features/feed/FirstReveal';

const CARD = 168;

/** When the next hit at a court you follow is over: the server's answer may be hours old on a page left open. */
const hitOver = (c: FollowedCourt) => (c.nextHitAt ? hitOverAt({ startsAt: c.nextHitAt }) : undefined);

/** What is new at a court you follow, as a card's small badges: new posts, the next hit, how it is right now. */
function whatsNew(c: FollowedCourt): { hit?: string; posts?: string; now?: string } {
  const now = nowStatus(c);
  const over = hitOver(c);
  return {
    ...(c.nextHitAt && over && Date.parse(over) > Date.now() ? { hit: hitShort(c.nextHitAt).replace(/^Tomorrow/, 'Tmrw') } : {}),
    ...(c.newPosts ? { posts: `${c.newPosts} new ${c.newPosts === 1 ? 'post' : 'posts'}` } : {}),
    ...(now ? { now: now.line } : {}),
  };
}

/**
 * What to call a court you follow: its own name, or, for one OpenStreetMap
 * left unnamed, "Courts 0.8 mi away" (never "Public courts": who may play
 * there may not be known). Without anywhere to measure from, "Tennis courts".
 */
function nameOf(c: FollowedCourt, from: LatLng | null): string {
  if (c.name && c.name !== 'Tennis courts') return c.name;
  return from ? `Courts ${awayWords(milesBetween(from, c))}` : 'Tennis courts';
}

/**
 * "Your courts" on Find Players: the courts you follow (the heart on a
 * court's card or page), with what is new at each this week (posts, the
 * next open hit, how it is right now), the busiest first, and "You're here"
 * with Check out where you are checked in. A card opens the court's page.
 * Nothing until you follow one. `from` is where distances are measured from.
 */
export function YourCourts({ from = null, revealOrder }: { from?: LatLng | null; /** On the start page: its place in the first showing's stagger (FirstReveal). */ revealOrder?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const { followedCourts, courtExtras, courtNow, currentUserId, actions } = useApp();
  useEffect(() => { if (currentUserId) void actions.loadFollowedCourts(); }, [currentUserId, actions]);
  // Drawn again as each of those hits is over, and at midnight ("Tmrw" is "Today" then).
  useOpenClock((followedCourts ?? []).map(hitOver));
  if (courtExtras === false || !followedCourts?.length) return null;
  const strip = (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.title}>Your courts</Text>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.count}>{followedCourts.length === 1 ? '1 court' : `${followedCourts.length} courts`}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.row}>
        {followedCourts.map((c) => {
          const name = nameOf(c, from);
          const news = whatsNew(c);
          // Checked in here: what the court's card last said, else what Your courts was told.
          const here = courtNow[c.courtId] ? courtNow[c.courtId].youHere : !!c.youHere;
          const quiet = !news.hit && !news.posts && !news.now;
          return (
            <SwipePressable
              key={c.courtId}
              accessibilityRole="link"
              accessibilityLabel={[name, here ? 'you’re here' : null, news.posts, news.hit ? `hit ${news.hit}` : null, news.now, quiet ? 'nothing new this week' : null].filter(Boolean).join(', ')}
              onPress={() => openCourt({ id: c.courtId, name, lat: c.lat, lng: c.lng })}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            >
              {/* The heart with the court's biggest news beside it (the next hit, else new posts), the
                  rest as one quiet line under the name, so the card stays short (Oct 2). */}
              <View style={styles.top}>
                <View style={styles.tile}><Ionicons name="heart" size={16} color={colors.brand} /></View>
                {news.hit ? <View style={[styles.badge, styles.badgeNew, styles.badgeRow]}><HitGlyph size={11} color={colors.brand} /><Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.badgeText, styles.badgeNewText]} numberOfLines={1}>{news.hit}</Text></View>
                  : news.posts ? <View style={[styles.badge, styles.badgeNew]}><Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.badgeText, styles.badgeNewText]} numberOfLines={1}>{news.posts}</Text></View> : null}
              </View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={2}>{name}</Text>
              {here ? <HereTag small onCheckOut={() => { void actions.checkOutOfCourt(); }} /> : null}
              {quiet ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>Nothing new this week</Text> : (() => {
                // Each piece kept whole ("5 new posts", "20 min ago"): a line break only ever falls between pieces, never
                // between a number and its words ('… 20 min ago · 5' / 'new posts', sweep Dec 15, round 4).
                const rest = [news.now?.replace(/(\d+) (\S+) ago/g, '$1\u00A0$2\u00A0ago'), news.hit && news.posts ? news.posts.replace(/ /g, '\u00A0') : null].filter(Boolean).join(' · ');
                // Two lines: on a phone one cut off the new-posts count, the news the card is for.
                return rest ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={2}>{rest}</Text> : null;
              })()}
            </SwipePressable>
          );
        })}
      </ScrollView>
    </View>
  );
  return revealOrder === undefined ? strip : <FirstReveal order={revealOrder}>{strip}</FirstReveal>;
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.md },
  // The same head and cards as Courts near you, so the two strips read as one family.
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: spacing.sm },
  title: { ...typography.title, color: colors.text },
  count: { ...typography.small, color: colors.textMuted },
  scroller: { flexGrow: 0 },
  row: { gap: spacing.sm, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  card: { width: CARD, padding: spacing.md, gap: 4, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  cardPressed: { transform: [{ scale: PRESS_SHRINK }] },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  tile: { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  name: { ...typography.bodyStrong, color: colors.text, lineHeight: 20 },
  meta: { ...typography.small, color: colors.textMuted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  badge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.bgElevated, maxWidth: CARD - spacing.md * 2, flexShrink: 1 },
  badgeText: { ...typography.caption, letterSpacing: 0, color: colors.textMuted },
  badgeNew: { backgroundColor: colors.brandDim },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badgeNewText: { color: colors.brand },
});
