import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { InkButton } from '@/components/plain/Plain';
import { EmptyState, Screen } from '@/components/ui';
import { HitStage, STAGE_INK } from '@/components/hits/HitStage';
import { MIN_PLAYERS, isFinal, monthName, morePlayersWords, nextTarget, ordinal, rankCities, resetsOn, sessionsWords } from '@/features/cityBoard/board';
import { cityLabel } from '@/features/cityBoard/catalog';
import { isAllTime } from '@/features/cityBoard/flag';
import { useCityBoard } from '@/features/cityBoard/useCityBoard';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/** One side of the net: a city, and the line under its name. */
interface Side { id: string; name: string; line: string; mine: boolean }

/**
 * Cities, "Across the net" (Dec 31, owner's pick of two drawings, after "don't make stuff look like a spreadsheet"): your
 * city on the near side of a court, the next one to pass on the far side, how many sessions it takes, and the one thing that
 * helps. The whole ranking, as it was, is behind "All cities" (app/all-cities).
 *
 * Who is across the net: the city one place up. For the leader, the one right behind. For a city not ranked yet, the last
 * ranked one. With no town picked, the leader, and an open spot on the near side.
 */
export default function Cities() {
  const styles = useThemedStyles(styleDefinitions);
  const { status, stale, month, board: data, cities, mySessions, countsHere, retry } = useCityBoard();
  const { currentUser } = useApp();
  const board = useMemo(() => rankCities(cities, 'total'), [cities]);
  const [court, setCourt] = useState({ width: 0, height: 0 });

  const me = data?.me;
  const at = me?.cityId ? board.findIndex((c) => c.id === me.cityId) : -1;
  const mine = at >= 0 ? board[at] : null;
  const allTime = isAllTime(month);
  const final = isFinal(month);
  const target = mine ? nextTarget(board, mine.id, 'total') : null;
  const behind = mine ? board[at + 1] : undefined;
  const homeName = mine ? cityLabel(mine) : me?.cityId && me.cityName ? cityLabel({ name: me.cityName, region: me.region ?? '' }) : null;
  const last = board[board.length - 1];

  const acrossCity = mine ? target?.city ?? behind : homeName ? last : board[0];
  const far: Side | null = acrossCity
    ? { id: acrossCity.id, name: cityLabel(acrossCity), line: `${ordinal(acrossCity.rank)} · ${sessionsWords(acrossCity.sessions)}`, mine: false } : null;
  const near: Side | null = homeName && me?.cityId
    ? { id: me.cityId, name: homeName, line: mine ? `Your city · ${sessionsWords(mine.sessions)}` : 'Your city · not ranked yet', mine: true } : null;

  // What it takes, in one line; and where things stand under it.
  const added = countsHere && mySessions > 0 ? ` You added ${mySessions}.` : '';
  const stand = mine ? `${homeName} is ${ordinal(mine.rank)} of ${board.length}.${added}` : '';
  const needed = me?.playersNeeded ?? MIN_PLAYERS;
  const words: { title: string; line: string } = mine
    ? target
      ? final
        ? { title: `${homeName} finished ${ordinal(mine.rank)}`, line: target.gap > 1 ? `${target.gap - 1} behind ${cityLabel(target.city)}.${added}` : `Level with ${cityLabel(target.city)}.${added}` }
        : { title: `${sessionsWords(target.gap)} to pass ${cityLabel(target.city)}`, line: stand }
      : { title: `${homeName} ${final ? 'finished' : 'is'} 1st`, line: `${behind ? mine.sessions === behind.sessions ? `Level with ${cityLabel(behind)}.` : `${sessionsWords(mine.sessions - behind.sessions)} ahead of ${cityLabel(behind)}.` : 'The only city ranked so far.'}${added}` }
    : near
      ? { title: `Get ${homeName} on the board`, line: `It needs ${morePlayersWords(needed)} to be ranked.` }
      : currentUser?.cityAt
        ? { title: 'No board near you yet', line: 'Your town isn’t near a city with a board.' }
        : { title: 'Which city do you play for?', line: 'Add your town and your sessions count for its city.' };
  // The one thing to do about it.
  const go = mine ? { label: 'Log a session', to: '/log-session' as const }
    : near ? { label: 'Invite a hitting partner', to: '/invite' as const }
      : currentUser?.cityAt ? { label: 'See all cities', to: '/all-cities' as const }
        : { label: 'Add your town', to: '/edit-profile' as const };
  // Who is coming up behind: only when the one across the net is ahead.
  const chaser = !final && target && behind && mine
    ? mine.sessions === behind.sessions ? `${cityLabel(behind)} is level with you.` : `${cityLabel(behind)} is next behind you, ${mine.sessions - behind.sessions} back.` : '';

  const loading = status === 'loading';
  const shown = loading || status === 'ready';
  return (
    <Screen title="Cities" subtitle={allTime || !shown ? undefined : final ? `${monthName(month)} · final` : `${monthName(month)} · resets ${resetsOn(month)}`} compactTitle fill onBack={() => goBack()}>
      {status === 'off' ? <EmptyState icon="podium-outline" title="City boards aren’t open yet" body={`When they are, your city’s tennis sessions${allTime ? '' : ' this month'} will show here.`} action={{ label: 'Back', onPress: () => goBack() }} /> : null}
      {status === 'error' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load the board" body="Check your connection and try again." action={{ label: 'Try again', onPress: retry }} /> : null}
      {shown ? (
        <View style={styles.page}>
          {stale ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>Offline: this is the board from earlier.</Text> : null}
          <View style={styles.words}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{loading ? ' ' : words.title}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{loading ? ' ' : words.line}</Text>
          </View>
          <View style={styles.court} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setCourt({ width: Math.round(width), height: Math.round(height) }); }}>
            {/* Laid over, never holding the court open: it gives way when the words above take another line. */}
            {court.width && court.height ? <View style={StyleSheet.absoluteFill}><HitStage surface="hard" width={court.width} height={court.height} top={14} foot={court.height - 14} far={NOBODY} near={NOBODY} /></View> : null}
            {loading ? null : (
              <>
                <View pointerEvents="box-none" style={[styles.half, styles.farHalf]}>{far ? <CityTag side={far} /> : null}</View>
                <View pointerEvents="box-none" style={[styles.half, styles.nearHalf]}>
                  {near ? <CityTag side={near} /> : <View style={onCourt.open}><Text maxFontSizeMultiplier={TextScale.CHROME} style={onCourt.openText}>Your city?</Text></View>}
                </View>
              </>
            )}
          </View>
          <View style={styles.under}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.chaser}>{loading ? ' ' : chaser}</Text>
            {go.to === '/all-cities' ? null : (
              <Pressable accessibilityRole="link" accessibilityLabel="All cities" hitSlop={12} onPress={() => router.push('/all-cities')} style={({ pressed }) => [styles.all, pressed && { opacity: PRESS_DIM }]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.allText}>All cities</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.text} />
              </Pressable>
            )}
          </View>
          <InkButton tone="brand" label={loading ? 'Log a session' : go.label} disabled={loading} onPress={() => router.push(go.to)} style={styles.button} />
        </View>
      ) : null}
    </Screen>
  );
}

const NOBODY: [] = [];

/** A city standing on its side of the court. A tap opens its own page. */
function CityTag({ side }: { side: Side }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${side.name}, ${side.line}`} onPress={() => router.push({ pathname: '/city/[id]', params: { id: side.id } })} style={({ pressed }) => [onCourt.tag, side.mine && onCourt.tagMine, pressed && onCourt.tagPressed]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[onCourt.tagName, side.mine && onCourt.tagNameMine]}>{side.name}</Text>
      <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={onCourt.tagLine}>{side.line}</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, paddingBottom: spacing.sm },
  words: { gap: 4, paddingBottom: spacing.md },
  title: { ...font('700'), fontSize: 27, lineHeight: 32, letterSpacing: -0.7, color: colors.text },
  line: { ...typography.body, color: colors.textMuted },
  // As tall as the page leaves it; on a small phone it gives way before the button does.
  court: { flex: 1, minHeight: 210, borderRadius: corner(20), overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  half: { position: 'absolute', left: spacing.lg, right: spacing.lg, height: '50%', alignItems: 'center', justifyContent: 'center' },
  farHalf: { top: 0 },
  nearHalf: { bottom: 0 },
  under: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44, marginVertical: 2 },
  chaser: { ...typography.small, color: colors.textMuted, flex: 1 },
  button: { alignSelf: 'stretch' },
  all: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  allText: { ...typography.smallStrong, color: colors.text },
});

// On a photo, which is the same in every theme: so what lies on it is too (a plain sheet, which no theme recolours).
const onCourt = StyleSheet.create({
  tag: { maxWidth: '100%', alignItems: 'center', gap: 2, paddingHorizontal: 18, paddingVertical: 11, borderRadius: corner(16), backgroundColor: '#FFFFFD', boxShadow: '0px 6px 18px rgba(0, 0, 0, 0.25)' },
  tagMine: { backgroundColor: '#F5EFE0' },
  tagPressed: { transform: [{ scale: 0.97 }] },
  tagName: { ...font('700'), fontSize: 19, letterSpacing: -0.3, color: STAGE_INK },
  tagNameMine: { color: '#236B3F' },
  tagLine: { ...font('500'), fontSize: 13, lineHeight: 17, color: '#4B5966' },
  open: { paddingHorizontal: 20, paddingVertical: 13, borderRadius: corner(16), borderWidth: 2.5, borderStyle: 'dashed', borderColor: '#FFFFFF', backgroundColor: 'rgba(15,20,25,0.3)' },
  openText: { ...font('700'), fontSize: 17, color: '#FFFFFF' },
});
