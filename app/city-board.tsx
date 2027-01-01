import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { InkButton } from '@/components/plain/Plain';
import { EmptyState, Screen } from '@/components/ui';
import { HitStage, STAGE_INK } from '@/components/hits/HitStage';
import { MIN_PLAYERS, isFinal, monthName, morePlayersWords, nextTarget, ordinal, rankCities, resetsOn, sessionsWords, type RankedCity } from '@/features/cityBoard/board';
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

// The sideline: how wide it is, and how much height one city takes there with the air around it.
const SIDE_WIDTH = 116;
const SIDE_ROOM = 56;

/**
 * Who waits on the sideline, in order: everyone from 3rd down, as many as fit. Your city always, with the one it is after and
 * the one after it, however far down it is.
 */
function sideline(board: RankedCity[], at: number, room: number): RankedCity[] {
  const near = at > 1 ? [board[at], board[at - 1], board[at + 1]] : [];
  const rest = board.slice(2);
  const picked = new Set<RankedCity>();
  for (const c of [...near, ...rest]) if (c && rest.includes(c) && picked.size < room) picked.add(c);
  return rest.filter((c) => picked.has(c));
}

/**
 * Cities, on court (Dec 31, owner: "Maybe have the other cities on the sideline and the main two on court", then "the leader
 * is playing and not on sideline"): 1st plays 2nd, everyone else waits on the sideline in order, yours standing out wherever
 * it is. Over it, how many sessions your city needs to move up; under it, the one thing that helps. The whole ranking, as it
 * was, is behind "All cities" (app/all-cities).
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

  // 1st on the far side, 2nd on the near one.
  const short = court.width < 320;
  const side = (c: RankedCity | undefined): Side | null => (c ? { id: c.id, name: cityLabel(c), mine: c === mine, line: c === mine ? `Your city · ${ordinal(c.rank)} · ${c.sessions}` : `${ordinal(c.rank)} · ${short ? c.sessions : sessionsWords(c.sessions)}` } : null);
  const far = side(board[0]);
  const near = side(board[1]);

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
    : homeName
      ? { title: `Get ${homeName} on the board`, line: `It needs ${morePlayersWords(needed)} to be ranked.` }
      : currentUser?.cityAt
        ? { title: 'No board near you yet', line: 'Your town isn’t near a city with a board.' }
        : { title: 'Which city do you play for?', line: 'Add your town to play for its city.' };
  // The one thing to do about it.
  const go = mine ? { label: 'Log a session', to: '/log-session' as const }
    : homeName ? { label: 'Invite a hitting partner', to: '/invite' as const }
      : currentUser?.cityAt ? { label: 'See all cities', to: '/all-cities' as const }
        : { label: 'Add your town', to: '/edit-profile' as const };
  // The rest, on the sideline: as many as its height holds over "All cities". Yours is taller.
  const unranked = !mine && homeName && me?.cityId ? { id: me.cityId, name: homeName } : null;
  const onSide = at > 1 || !!unranked;
  const room = Math.floor((court.height - 92 - (onSide ? 24 : 0)) / SIDE_ROOM) - (unranked ? 1 : 0);
  const waiting = sideline(board, at, room);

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
            {court.width && court.height ? <View style={StyleSheet.absoluteFill}><HitStage surface="hard" width={court.width} height={court.height} top={14} foot={court.height - 14} far={NOBODY} near={NOBODY} aside={SIDE_WIDTH} /></View> : null}
            {loading ? null : (
              <>
                <View pointerEvents="box-none" style={[styles.half, styles.farHalf]}>{far ? <CityTag side={far} /> : <OpenPlace words="1st is open" />}</View>
                <View pointerEvents="box-none" style={[styles.half, styles.nearHalf]}>
                  {near ? <CityTag side={near} /> : <OpenPlace words="2nd is open" />}
                </View>
                <View pointerEvents="box-none" style={styles.side}>
                  {waiting.length || unranked ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={onCourt.sideTitle}>{final ? 'The others' : 'Waiting to play'}</Text> : null}
                  {waiting.map((c) => <SideCity key={c.id} id={c.id} name={cityLabel(c)} place={`${ordinal(c.rank)} · ${c.sessions}`} said={`${ordinal(c.rank)}, ${sessionsWords(c.sessions)}`} mine={c === mine} />)}
                  {unranked ? <SideCity id={unranked.id} name={unranked.name} place="Not ranked yet" said="not ranked yet" mine /> : null}
                  {go.to === '/all-cities' ? null : (
                    <Pressable accessibilityRole="link" accessibilityLabel="All cities" hitSlop={6} onPress={() => router.push('/all-cities')} style={({ pressed }) => [onCourt.all, pressed && { opacity: PRESS_DIM }]}>
                      <Text maxFontSizeMultiplier={TextScale.CHROME} style={onCourt.allText}>All cities</Text>
                      <Ionicons name="chevron-forward" size={14} color="#FFFFFF" />
                    </Pressable>
                  )}
                </View>
              </>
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

/** A place on court nobody has taken. */
function OpenPlace({ words }: { words: string }) {
  return <View style={onCourt.open}><Text maxFontSizeMultiplier={TextScale.CHROME} style={onCourt.openText}>{words}</Text></View>;
}

/** A city on the sideline, with its place; yours stands out. A tap opens its own page. */
function SideCity({ id, name, place, said, mine }: { id: string; name: string; place: string; said: string; mine: boolean }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${name}, ${mine ? 'your city, ' : ''}${said}`} hitSlop={4} onPress={() => router.push({ pathname: '/city/[id]', params: { id } })} style={({ pressed }) => [onCourt.sideCity, mine && onCourt.sideMine, pressed && onCourt.tagPressed]}>
      {mine ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={onCourt.sideYours}>Your city</Text> : null}
      <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[onCourt.sideName, mine && onCourt.sideNameMine]}>{name}</Text>
      <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={onCourt.sideLine}>{place}</Text>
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
  half: { position: 'absolute', left: spacing.sm, right: SIDE_WIDTH + spacing.sm, height: '50%', alignItems: 'center', justifyContent: 'center' },
  farHalf: { top: 0 },
  nearHalf: { bottom: 0 },
  side: { position: 'absolute', right: 8, top: 14, bottom: 12, width: SIDE_WIDTH - 12, gap: 8 },
  button: { alignSelf: 'stretch', marginTop: spacing.md },
});

// On a photo, which is the same in every theme: so what lies on it is too (a plain sheet, which no theme recolours).
const onCourt = StyleSheet.create({
  tag: { maxWidth: '100%', alignItems: 'center', gap: 2, paddingHorizontal: 18, paddingVertical: 11, borderRadius: corner(16), backgroundColor: '#FFFFFD', boxShadow: '0px 6px 18px rgba(0, 0, 0, 0.25)' },
  tagMine: { backgroundColor: '#F5EFE0' },
  tagPressed: { transform: [{ scale: 0.97 }] },
  tagName: { ...font('700'), fontSize: 19, letterSpacing: -0.3, color: STAGE_INK },
  tagNameMine: { color: '#236B3F' },
  tagLine: { ...font('500'), fontSize: 13, lineHeight: 17, color: '#4B5966' },
  sideTitle: { ...font('600'), fontSize: 12, lineHeight: 16, color: '#FFFFFF', textShadowColor: 'rgba(0, 0, 0, 0.7)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4, paddingLeft: 2 },
  sideCity: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: corner(12), backgroundColor: 'rgba(255,255,253,0.92)' },
  sideMine: { marginLeft: -20, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#F5EFE0', borderWidth: 2, borderColor: '#236B3F', boxShadow: '0px 6px 18px rgba(0, 0, 0, 0.3)' },
  sideYours: { ...font('600'), fontSize: 11, lineHeight: 15, color: '#4B5966' },
  sideName: { ...font('600'), fontSize: 13.5, lineHeight: 17, color: STAGE_INK },
  sideLine: { ...font('500'), fontSize: 12, lineHeight: 16, color: '#4B5966' },
  sideNameMine: { ...font('700'), fontSize: 15, lineHeight: 20, color: '#236B3F' },
  all: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 36, marginTop: 'auto', borderRadius: corner(12), backgroundColor: 'rgba(15,20,25,0.72)' },
  allText: { ...font('600'), fontSize: 13, color: '#FFFFFF' },
  open: { paddingHorizontal: 20, paddingVertical: 13, borderRadius: corner(16), borderWidth: 2.5, borderStyle: 'dashed', borderColor: '#FFFFFF', backgroundColor: 'rgba(15,20,25,0.3)' },
  openText: { ...font('700'), fontSize: 17, color: '#FFFFFF' },
});
