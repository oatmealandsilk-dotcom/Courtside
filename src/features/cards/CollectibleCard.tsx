import React, { useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SwipePressable } from '@/components/SwipePressable';
import type { PlayerProfile, SurfacePreference, User } from '@/data/types';
import { isOfficial } from '@/features/players/official';
import {
  daysUntil, gameSaid, ratingText, shortDate, stripItems, styleWord, surfaceOf, surfaceSlot, surfaceWord, tournamentName, type StripItem,
} from '@/features/players/tennisProfile';
import { usePerWeek } from '@/features/players/usePerWeek';
import { PROFILE_POLISH } from '@/features/profile/profilePolish';
import { font } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_SHRINK } from '@/theme/press';
import { themes, useTheme, type ThemeName } from '@/theme/ThemeProvider';
import { artSet } from './art';
import type { TierLook } from './art/types';
import { cardArt, type CardArt } from './cardArt';
import { CARD_NAMES, type CardTier } from './tiers';

/** The card's corner: the Tennis profile banner's 16, at the app's roundness (theme/look ROUNDNESS), as the banner's. */
export const CARD_RADIUS = corner(16);

/**
 * A collected profile card (owner, Oct 6: "Let's have everyone start out with a card that looks like the background
 * ... and then we're going to give them the cards"): the Tennis profile banner as a card, the same words in the same
 * places on every card, so a new card changes only its picture.
 *
 * THE FORMAT, kept exactly (Dec 15, owner: "the format isn't bad"): "Tennis profile" and its chevron (the Welcome
 * card's ribbon beside it), the rating in the card's heaviest figure with its system beside it, how they play (style,
 * the court's swatch and name), and the numbers along the bottom on hairlines (record, hours, days to the next
 * tournament). Nothing here changes from one art to another; the art (art/*.tsx, picked by cardArt) gives the card's
 * colours (`look`) and its picture (`Face`), drawn under the words.
 *
 * Held until the cards come out (about 12 weeks after launch): today only the demo's gallery (CardGallery) draws it.
 */
export function CollectibleCard({ user, tier, onPress, art, still = false }: {
  user: User;
  tier: CardTier;
  /** The card as a link (to the Tennis profile), as the banner is. */
  onPress?: () => void;
  /** Which art: left out, the one the cards wear (cardArt). */
  art?: CardArt;
  /** Every movement held on its resting frame (pictures). */
  still?: boolean;
}) {
  const { theme } = useTheme();
  const set = artSet(art ?? cardArt());
  // Worked out once for this card, court and art, while its court is drawn: inside a ThemeScope (the gallery's Night)
  // the live colours are that court's only then, and this card may draw again on its own later (the app's state).
  const look = useMemo(() => set.look(tier, theme), [set, tier, theme]);
  const week = usePerWeek(user);
  const p = user.profile;
  const system = p.skillSystem;
  // An official CourtSide account shows no rating (features/players/official), as on the banner.
  const official = isOfficial(user.id);
  const next = upcoming(user)[0];
  const items: StripItem[] = next ? [...stripItems(user, 2, week), nextItem(next)] : stripItems(user, 3, week);
  const game = gameSaid(p);
  const spoken = `${user.name}'s tennis profile, ${CARD_NAMES[tier]} card.${official ? '' : ` ${system} ${ratingText(p)}.`}${game ? ` ${game}.` : ''} ${items.map((i) => i.spoken).join(', ')}`;
  const frame = [styles.card, { borderRadius: CARD_RADIUS, backgroundColor: look.fill, borderColor: look.border, borderWidth: look.edge }];
  const body = (
    <>
      <set.Face tier={tier} look={look} theme={theme} joinedAt={user.joinedAt} radius={CARD_RADIUS} still={still} />
      <View style={styles.headRow}>
        <Text style={[styles.title, { color: look.ink }]}>Tennis profile</Text>
        <View style={styles.headEnd}>
          {tier === 'welcome' ? <View style={[styles.ribbon, { backgroundColor: look.pillFill }]}><Text style={[styles.ribbonText, { color: look.pillInk }]}>WELCOME</Text></View> : null}
          <Ionicons name="chevron-forward" size={15} color={look.muted} />
        </View>
      </View>
      {official ? null : (
        <View style={styles.heroRow}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.figure, { color: look.figure }]}>{ratingText(p)}</Text>
          <Text maxFontSizeMultiplier={1.3} style={[styles.system, PROFILE_POLISH && styles.systemPolished, { color: look.eyebrow }]}>{system}</Text>
        </View>
      )}
      <GameLine p={p} look={look} theme={theme} />
      {items.length ? <Strip items={items} look={look} theme={theme} /> : null}
    </>
  );
  if (!onPress) return <View accessible accessibilityRole="summary" accessibilityLabel={spoken} style={frame}>{body}</View>;
  return (
    <SwipePressable accessibilityRole="link" accessibilityLabel={spoken} onPress={onPress} style={({ pressed }) => [frame, pressed && styles.pressed]}>
      {body}
    </SwipePressable>
  );
}

/** A player's tournaments still to come, soonest first (PlayerCard's upcoming). */
function upcoming(user: Pick<User, 'profile'>, now = new Date()) {
  return user.profile.tournaments.filter((t) => daysUntil(t.startsAt, now) >= 0).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The countdown to the next tournament: "26 days" over its name with a trophy; "Today" on the day; from 100 days out, the date. */
function nextItem(t: User['profile']['tournaments'][number]): StripItem {
  const days = daysUntil(t.startsAt);
  const name = tournamentName(t.name);
  const when = days === 0 ? 'today' : days >= 100 ? `on ${shortDate(t.startsAt)}` : `in ${days} ${days === 1 ? 'day' : 'days'}`;
  const spoken = `Next tournament, ${name}, ${when}`;
  if (days === 0) return { key: 'next', figure: 'Today', label: name, word: true, spoken };
  if (days >= 100) return { key: 'next', figure: shortDate(t.startsAt), label: name, word: true, spoken };
  return { key: 'next', figure: String(days), unit: days === 1 ? 'day' : 'days', label: name, spoken };
}

/** How they play: their style, then their court's swatch and name ("Aggressive baseliner · ■ Hard court"); only what they picked. */
function GameLine({ p, look, theme }: { p: Pick<PlayerProfile, 'playStyle' | 'preferredSurface'>; look: TierLook; theme: ThemeName }) {
  const style = styleWord(p);
  const surface = surfaceOf(p);
  if (!style && !surface) return null;
  const word = [styles.small, { color: look.muted }];
  return (
    <View style={styles.inline}>
      {style ? <Text style={word}>{surface ? `${style} · ` : style}</Text> : null}
      {surface ? (
        <>
          <Swatch surface={surface} look={look} theme={theme} />
          <Text numberOfLines={1} style={[word, styles.shrink]}>{surfaceWord[surface]}</Text>
        </>
      ) : null}
    </View>
  );
}

/** The court's colour as a small square (this court's, by name); on a filled card a ring in the card's own ink. */
function Swatch({ surface, look, theme }: { surface: SurfacePreference; look: TierLook; theme: ThemeName }) {
  const ring = look.filled;
  return <View style={[styles.swatch, { backgroundColor: ring ? 'transparent' : themes[theme][surfaceSlot(surface)], borderWidth: ring ? 1.5 : 0, borderColor: look.ink }]} />;
}

/**
 * The numbers, side by side on hairlines: figures in the card's figure colour (a unit after one set small, on its
 * baseline), labels small under them. With text set very large (past 1.3x) four no longer fit across, so they sit two
 * by two. With the profile polish, columns are equal (not when a tournament's name, which can run long, is among them).
 */
function Strip({ items, look, theme }: { items: StripItem[]; look: TierLook; theme: ThemeName }) {
  const { fontScale } = useWindowDimensions();
  const size = 20;
  const grid = items.length >= 4 && fontScale > 1.3;
  const equal = PROFILE_POLISH && !grid && fontScale <= 1.15 && !items.some((i) => i.key === 'next');
  return (
    <View style={[styles.strip, grid && styles.stripGrid, { borderTopColor: look.lines }]}>
      {items.map((item, i) => {
        const divided = grid ? i % 2 === 1 : i > 0;
        return (
          <View key={item.key} style={[styles.cell, equal && { flexGrow: 0, flexShrink: 0, flexBasis: `${100 / items.length}%` }, grid && styles.cellGrid, grid && i >= 2 && styles.cellLower, divided && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: look.lines, paddingLeft: 12 }]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={[item.word ? styles.figureWord : styles.figureNumber, styles.tabular, { color: look.figure }]}>
              {item.figure}
              {item.unit ? <Text style={[styles.unit, { fontSize: Math.round(size * 0.62) }]}>{` ${item.unit}`}</Text> : null}
            </Text>
            <View style={styles.cellLabel}>
              {item.key === 'streak' ? <Ionicons name="flame" size={11} color={look.filled ? look.ink : themes[theme].clay} /> : null}
              {item.key === 'next' ? <Ionicons name="trophy-outline" size={11} color={look.muted} /> : null}
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, styles.shrink, { color: look.muted }]}>{item.label}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/*
 * The banner's own sizes (Oct 6), in the app's system face since Oct 22: its tracking at the system face's (about 60%
 * of Inter's, as every title's), the rating in the card's heaviest figure so it reads as a player card's number.
 */
const styles = StyleSheet.create({
  card: { paddingVertical: 14, paddingHorizontal: 16, overflow: 'hidden' },
  pressed: { transform: [{ scale: PRESS_SHRINK }] },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headEnd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { ...font('600'), fontSize: 17, letterSpacing: -0.2 },
  // The Welcome card's ribbon: small spaced capitals on the card's ink.
  ribbon: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  ribbonText: { ...font('700'), fontSize: 10, lineHeight: 12, letterSpacing: 1.2 },
  /*
   * The rating and its system as one lockup: the system small in spaced capitals beside the number, their capitals'
   * tops level, so the pair reads as one mark with nothing hanging under it.
   */
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 6 },
  figure: { ...font('700'), fontSize: 44, lineHeight: 46, letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  system: { ...font('600'), fontSize: 11, lineHeight: 14, letterSpacing: 1, marginTop: 5 },
  // The profile polish: measured on the phone, the system's capitals stood 3pt below the rating's top; 2 puts them level.
  systemPolished: { marginTop: 2 },
  inline: { flexDirection: 'row', alignItems: 'center', marginTop: 4, minWidth: 0 },
  small: { ...font('400'), fontSize: 13, lineHeight: 19 },
  shrink: { flexShrink: 1 },
  swatch: { width: 9, height: 9, borderRadius: 2, marginRight: 5 },
  strip: { flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  // Columns share the width by what they hold (a record is wider than a streak), so none is cut short.
  cell: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, gap: 2 },
  cellLabel: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  stripGrid: { flexWrap: 'wrap' },
  cellGrid: { flexGrow: 0, flexBasis: '50%', width: '50%' },
  cellLower: { marginTop: 12 },
  figureNumber: { ...font('600'), fontSize: 20, lineHeight: 23, letterSpacing: -1.1 },
  figureWord: { ...font('600'), fontSize: 16, lineHeight: 23, letterSpacing: -0.2 },
  label: { ...font('400'), fontSize: 12, lineHeight: 16 },
  // A unit after a figure ("26 days"): smaller and lighter, on the figure's baseline, in its colour.
  unit: { ...font('500'), letterSpacing: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
});
