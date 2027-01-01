import { PRESS_DIM } from '@/theme/press';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { PaneFade, PickBox } from '@/components/PickEase';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useReducedMotion } from '@/lib/useReducedMotion';

import { Press } from '@/components/Press';
import { Button, EmptyState, Screen } from '@/components/ui';
import { PAGE_WASH, PageWashContext } from '@/components/ui/pageWash';
import { Wash } from '@/components/Wash';
import { BoardHead, Medal, Movement, hasCoin } from '@/features/cityBoard/BoardBits';
import { MIN_PLAYERS, isFinal, isHot, monthName, morePlayersWords, nextTarget, ordinal, rankCities, resetsOn, sessionsWords, whenWords, type BoardMode, type RankedCity } from '@/features/cityBoard/board';
import { isAllTime } from '@/features/cityBoard/flag';
import { useCityBoard } from '@/features/cityBoard/useCityBoard';
import { useApp } from '@/store/AppContext';
import { cityLabel, zeroCities, type ZeroCity } from '@/features/cityBoard/catalog';
import { useBarInset } from '@/features/navigation/barInset';
import { goBack } from '@/lib/goBack';
import { LAYOUT } from '@/lib/useResponsive';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';
import { PlainNote } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** No boxes (features/noBoxes): the foot's ask as plain words at the left, the way one ink button. */
const PLAIN = noBoxes(32);

/** The podium's rows are taller, their numbers bigger: the top 3 read first. */
const PODIUM_H = 74;
const ROW_H = 62;
/** The line under 3rd. */
const CUT_H = 20;
/** The "you" dock over the bottom while your row is off screen: its row is a list row, drawn this far above the bar. */
const YOU_H = 62;
const DOCK_ROW_TOP = YOU_H + 10;
const DOCK_PAD = 4;
/** Where row i starts in the list (fixed heights, so the bar and the opening scroll know without measuring). */
const rowTop = (i: number) => (i < 3 ? i * PODIUM_H : 3 * PODIUM_H + CUT_H + (i - 3) * ROW_H);
const rowHeight = (i: number) => (i < 3 ? PODIUM_H : ROW_H);
/** The place column: a podium coin's width, giving back 2 points after it (the head's "Rank" is centred over it). */
const RANK_W = 40;
const RANK_SHIFT = -2;

/** In a browser the page's own sticky positioning pins the table's head, exactly in step with the scroll (as the Tennis profile's tabs). */
const WEB = Platform.OS === 'web';
const webSticky = WEB ? ({ position: 'sticky', top: 0 } as unknown as ViewStyle) : null;
/** A browser element's place on the screen (React Native for Web's views are the page's own elements). */
const rect = (node: unknown): DOMRect | null => {
  const el = node as { getBoundingClientRect?: () => DOMRect } | null;
  return el && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
};

/**
 * "All cities", behind the Cities page (app/city-board, "Across the net"):
 * the whole month's city board (city_board, migration 196), as a standings
 * table, as approved (design/city-board, rounds 2 to 5) (owner, Oct 27: the first one "looks hella AI and hella plain"):
 *
 *   - big, heavy place numbers; the top 3 taller, with a line under 3rd;
 *   - this week's movement beside each city, and the one filled mark for a
 *     city on a run (up 3 or more this week);
 *   - your city tinted, with the number to chase and what you added to it;
 *   - opening it scrolls to your city ("when you tap in to the leaderboard,
 *     it will scroll down to where your city is at");
 *   - while your row is off screen, it rides along the bottom (in place of
 *     the old "5 ⋮ 9" gap), one tap back to it;
 *   - Sessions / Per player as the value column's own heading, the way a
 *     stats table is sorted, not a segmented switch (round 4: "Sessions",
 *     the app's own word for a logged one, where it said "Hits");
 *   - a head row under them, Rank · City · Sessions ("Per player" on that
 *     tab), the rows' numbers bare (round 5, owner, Oct 28: "something on
 *     the top that says like position or rank or whatever and then city, and
 *     then sessions. Like a header"); scrolled down the long list, the tabs
 *     and the head row stay pinned at the top, so the columns stay named;
 *   - the week's moments on top ("Raleigh passed Atlanta · today");
 *   - under the ranked cities, every other city at 0 (owner, Oct 28: "Also
 *     add the other cities on the list. You can just put them at 0"): a dash
 *     for a place, 0, yours first, then the biggest cities (owner, Oct 30:
 *     "Let's put like the bigger cities in the country first"); never ordered by
 *     anything they did. They come from the phone's own list (catalog.ts),
 *     never the server, so a city with too few players to rank looks exactly
 *     like one where nobody has played. "214 cities · 1 ranked" over the
 *     table; places and "of 15" count ranked cities only.
 * Starts again on the 1st (which shows last month's final board). Every
 * number but yours is as of yesterday; yours is up to the minute, added to
 * your own city only (withMine). Still coming: the rows' shapes; offline:
 * the last board there was; not open to you: says so.
 */
export default function AllCities() {
  const styles = useThemedStyles(styleDefinitions);
  const [mode, setMode] = useState<BoardMode>('total');
  const { status, stale, month, board: data, cities, mySessions, countsHere, retry } = useCityBoard();
  const board = useMemo(() => rankCities(cities, mode), [cities, mode]);
  const homeId = data?.me.cityId ?? null;
  const { currentUser } = useApp();
  // Every other city at 0, yours first, then the biggest: the same on both tabs (nothing they did can move them). In a
  // month with none ranked yet, every city (keyed by the ids, so a new count of yours does not sort them again).
  const rankedIds = useMemo(() => cities.map((c) => c.id).sort().join(','), [cities]);
  const zeros = useMemo(() => zeroCities(new Set(rankedIds ? rankedIds.split(',') : []), homeId), [rankedIds, homeId]);
  const mine = board.find((c) => c.id === homeId) ?? null;
  const at = mine ? board.indexOf(mine) : -1;
  const unrankedHome = !mine && homeId && data?.me.cityName ? { name: cityLabel({ name: data.me.cityName, region: data.me.region ?? '' }), needed: data.me.playersNeeded ?? MIN_PLAYERS } : null;
  const per = mode === 'per';
  const target = mine ? nextTarget(board, mine.id, mode) : null;
  // Kept the same between draws, so the 200 rows at 0 are not drawn again when the tab or the page moves.
  const open = useCallback((id: string) => router.push({ pathname: '/city/[id]', params: { id } }), []);
  const final = isFinal(month);
  // The all-time board (migration 211): no month to name, nothing to reset.
  const allTime = isAllTime(month);

  // The week's news: yours first, two lines at most.
  const moments = useMemo(() => {
    if (!data) return [];
    const name = (id: string) => { const c = data.cities.find((x) => x.id === id); return c ? cityLabel(c) : null; };
    const now = new Date();
    const lines = data.events.flatMap((e, i) => {
      const who = name(e.who);
      const passed = name(e.passed);
      const when = whenWords(e.at, now);
      return who && passed && when ? [{ key: `${e.who}-${e.passed}-${i}`, text: `${who} passed ${passed}`, when, yours: e.who === homeId || e.passed === homeId }] : [];
    });
    return [...lines].sort((a, b) => Number(b.yours) - Number(a.yours)).slice(0, 2);
  }, [data, homeId]);

  // ---- Where your row is, and whether it is on screen (all on the UI thread) ----
  const scrollRef = useRef<ScrollView | null>(null);
  const offsetY = useSharedValue(0);
  const listY = useSharedValue(0);
  const viewTop = useSharedValue(0);
  const { height: windowH, width: windowW } = useWindowDimensions();
  const barInset = useBarInset();
  const reduced = useReducedMotion();
  const probe = useRef<View | null>(null);
  const [placed, setPlaced] = useState(false);
  const myTop = at >= 0 ? rowTop(at) : -1;
  const myH = at >= 0 ? rowHeight(at) : 0;
  // The part of the page you can see, below the title and above the bar and the "you" bar.
  const seeH = useSharedValue(windowH);
  useEffect(() => { seeH.value = windowH - viewTop.value - barInset; }, [windowH, barInset, seeH, viewTop, placed]);
  // The table's head (the tabs and the Rank · City · Sessions row): where it sits in the page, and its height.
  // Scrolled past, it is pinned over the top of what you can see, and covers that much of it.
  const headTop = useSharedValue(1e9);
  const headH = useSharedValue(0);

  const showYou = useSharedValue(0);
  useAnimatedReaction(
    () => {
      if (myTop < 0 || listY.value <= 0) return false;
      const top = listY.value + myTop - offsetY.value;
      const bottom = top + myH;
      // Gone up under the pinned head (or off the top), or still below the dock's own row: the dock stands in for
      // it until the real row scrolls up into the very spot the dock's row is drawn in, then hands over.
      const cover = offsetY.value > headTop.value ? headH.value : 0;
      return bottom < cover + 4 || top > seeH.value - DOCK_ROW_TOP + DOCK_PAD + 1;
    },
    (off, was) => {
      if (off === was) return;
      // Handing over in place is instant (the two rows are the same, in the same spot); coming back from off the top slides up.
      const cover = offsetY.value > headTop.value ? headH.value : 0;
      const fromTop = off && listY.value + myTop + myH - offsetY.value < cover + 4;
      showYou.value = fromTop && !reduced ? withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }) : (off ? 1 : 0);
    },
    [myTop, myH, reduced],
  );
  const youStyle = useAnimatedStyle(() => ({ opacity: showYou.value, transform: [{ translateY: (1 - showYou.value) * 24 }] }));

  const scrollToMine = useCallback((animated: boolean) => {
    if (myTop < 0) return;
    // Your row a little above the middle of what you can see, under the head that will be pinned by then.
    const mid = listY.value + myTop + myH / 2;
    const free = mid - seeH.value * 0.45;
    const y = Math.max(0, free > headTop.value ? mid - headH.value - (seeH.value - headH.value) * 0.45 : free);
    scrollRef.current?.scrollTo({ y, animated });
  }, [myTop, myH, listY, seeH, headTop, headH]);

  // Opening the board takes you to your city, once the page has slid in, if it is not already in view.
  const opened = useRef(false);
  useEffect(() => {
    if (!placed || opened.current || myTop < 0) return;
    opened.current = true;
    // Once the rows have landed and been measured (they come after the page): already in the top half
    // of what you can see, nothing to do.
    const t = setTimeout(() => { if (listY.value + myTop + myH / 2 >= seeH.value * 0.55) scrollToMine(!reduced); }, 380);
    return () => clearTimeout(t);
  }, [placed, myTop, myH, listY, seeH, scrollToMine, reduced]);

  // The one number to chase: "62 to pass Austin", "Level with New York" (per player), or the lead.
  // Last month's final board (the 1st): how far behind it finished, not how many to pass.
  const behind = target ? target.city.value - mine!.value : 0;
  const chaseWords = !mine ? '' : target
    ? (per ? behind < 0.05 : final && behind === 0) ? `Level with ${cityLabel(target.city)}`
      : final ? `${per ? behind.toFixed(1) : behind} behind ${cityLabel(target.city)}`
        : `${per ? target.gap.toFixed(1) : target.gap} to pass ${cityLabel(target.city)}`
    : board[1] ? `${per ? (mine.value - board[1].value).toFixed(1) : mine.sessions - board[1].sessions} clear of ${cityLabel(board[1])}` : 'Only city ranked yet';
  const valueOf = (c: RankedCity) => (per ? c.value.toFixed(1) : String(c.sessions));
  // A small phone (320 wide) has room for the first half only: "57 to pass Austin · you ..." was cut.
  const narrow = windowW < 350;
  // A longer city's name needs a wider one ("26 clear of Los Angeles · you adde…" at 390, sweep Dec 30): about 6.5 points a
  // letter, in what the place and the count leave of the row. These words never grow with the phone's text size.
  const fits = (words: string) => words.length * 6.5 <= windowW - 162;
  const subOf = (c: RankedCity) => {
    if (c.id === mine?.id) {
      // "you added": yours this month, only while your month counts here (after a move it stays where it began).
      const both = `${chaseWords} · you added ${mySessions}`;
      return per || !countsHere || !mySessions || board.length === 1 || !fits(both) ? chaseWords : both;
    }
    if (per) return `${sessionsWords(c.sessions)} · ${c.players} players`;
    // A city on a run says how long it has lasted (from 2 weeks: "1 weeks running" says nothing).
    return !narrow && isHot(c) && (c.run ?? 0) >= 2 ? `${c.players} players · up ${c.run} weeks in a row` : `${c.players} players`;
  };

  return (
    <View style={styles.root}>
      <Screen title="All cities" subtitle={allTime ? 'All time' : final ? `${monthName(month)} · final` : `${monthName(month)} · resets ${resetsOn(month)}`} compactTitle onBack={() => goBack()} scrollRef={scrollRef} offsetY={offsetY}>
        <View
          ref={probe}
          onLayout={() => {
            // Where the scrolling part starts on screen (under the title), measured once at the top.
            probe.current?.measureInWindow((_x, y) => { viewTop.value = y; setPlaced(true); });
          }}
        />
        {/* Not open to you, or could not be loaded with nothing earlier to show. */}
        {status === 'off' ? <EmptyState icon="podium-outline" title="City boards aren’t open yet" body={`When they are, your city’s tennis sessions${allTime ? '' : ' this month'} will show here.`} action={{ label: "Back", onPress: () => goBack() }} /> : null}
        {status === 'error' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load the board" body="Check your connection and try again." action={{ label: "Try again", onPress: retry }} /> : null}
        {stale ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.stale}>Offline: this is the board from earlier.</Text> : null}
        {/* The week's moments: one line each, newest first. On both tabs, so the tab you tap stays under your finger. */}
        {moments.length ? (
          <View style={styles.moments}>
            {moments.map((m) => (
              <View key={m.key} style={styles.moment}>
                <Ionicons name="caret-up" size={11} color={colors.success} />
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.momentText}>{m.text}</Text>
                <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.momentWhen}>{m.when}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* The table's head: how many, and what it is ranked by (tap the other to re-rank); under it, what each
            column is. Pinned at the top while the long list scrolls under it. */}
        {/* Ready, there is always a table: in a month with none ranked yet, every city at 0 ("214 cities · 0 ranked"). */}
        {status === 'loading' || status === 'ready' ? (<>
        {/* Measured again once the board lands (the news lines above it arrive with it). */}
        <PinnedHead key={status} offsetY={offsetY} viewTop={viewTop} headTop={headTop} headH={headH}>
        <View style={styles.tableHead}>
          {/* Every city listed, and how many of them are ranked (the places, and a city page's "of 15", count those only). */}
          <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.headCount}>{status === 'loading' ? ' ' : `${board.length + zeros.length} ${board.length + zeros.length === 1 ? 'city' : 'cities'}${narrow ? '' : ` · ${board.length} ranked`}`}</Text>
          <View style={styles.sorts} accessibilityRole="tablist" accessibilityLabel="Rank cities by">
            {([['total', 'Sessions'], ['per', 'Per player']] as const).map(([value, label]) => {
              const on = mode === value;
              return (
                <Press key={value} accessibilityRole="tab" accessibilityLabel={value === 'per' ? 'Sessions per player' : 'Sessions'} accessibilityState={{ selected: on }} hitSlop={8} onPress={() => setMode(value)} style={styles.sort}>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.sortText, on && styles.sortOn]}>{label}</Text>
                  <PickBox style={[styles.sortBar, on && styles.sortBarOn]} />
                </Press>
              );
            })}
          </View>
        </View>
        {/* Round 5: what each column is, in the rows' own columns; the right one follows the tab. */}
        <BoardHead name="City" value={per ? 'Per player' : 'Sessions'} valueSpoken={per ? 'Sessions per player' : 'Sessions'} rankWidth={RANK_W} rankShift={RANK_SHIFT} style={styles.boardHead} />
        </PinnedHead>

        <PaneFade of={mode} style={styles.list} onLayout={(e) => { listY.value = e.nativeEvent.layout.y; }}>
          {/* Still coming: the rows' own shapes, so nothing jumps when they land. */}
          {status === 'loading' ? [0, 1, 2, 3, 4, 5].map((i) => (
            <React.Fragment key={i}>
              {i === 3 ? <View style={styles.cut}><View style={styles.cutLine} /></View> : null}
              <SkeletonRow podium={i < 3} line={i !== 0 && i !== 3} />
            </React.Fragment>
          )) : null}
          {board.map((c, i) => (
            <React.Fragment key={c.id}>
              {i === 3 ? <View style={styles.cut}><View style={styles.cutLine} /></View> : null}
              <Pressable accessibilityRole="link" accessibilityLabel={`${ordinal(c.rank)}, ${cityLabel(c)}${c.id === mine?.id ? ', your city' : ''}, ${per ? `${valueOf(c)} sessions per player` : sessionsWords(c.sessions)}${c.id === mine?.id ? `. ${subOf(c)}` : ''}`} onPress={() => open(c.id)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                <TableRow city={c} mine={c.id === mine?.id} podium={i < 3} line={i !== 0 && i !== 3 && board[i - 1].id !== mine?.id && c.id !== mine?.id} value={valueOf(c)} sub={subOf(c)} showMove={!per} />
              </Pressable>
            </React.Fragment>
          ))}
        </PaneFade>
        {/* Every other city at 0, under the ranked ones. Outside the tab's list: switching tabs leaves them be. */}
        {status === 'ready' && zeros.length ? <ZeroRows rows={zeros} homeId={homeId} needed={unrankedHome?.needed ?? null} clearTop={!board.length || board[board.length - 1].id === mine?.id} onOpen={open} /> : null}

        </>) : null}

        {status === 'ready' ? (
        <View style={styles.after}>
          {/* Your city, not ranked yet: how many more it needs (never whether one other is there). Nobody else's unranked city is ever named. */}
          {unrankedHome ? (
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.unranked}>
              {unrankedHome.name} needs {morePlayersWords(unrankedHome.needed)} to be ranked.
            </Text>
          ) : null}
          {/* A town picked already, with no city with a board near it (London), says so: picking it again changes nothing (sweep Dec 29). */}
          {!homeId ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.unranked}>{currentUser?.cityAt ? 'Your town isn’t near a city with a board yet.' : 'Pick your town from the search in Edit profile to join a city board.'}</Text> : null}
          {(mine || unrankedHome) && PLAIN ? (
            <PlainNote style={{ paddingHorizontal: 0, paddingBottom: spacing.lg }} title={`Help ${mine ? cityLabel(mine) : unrankedHome!.name} climb`} body="Every session a player from here logs counts." action={{ label: 'Invite a hitting partner', onPress: () => router.push('/invite') }} />
          ) : mine || unrankedHome ? (
            <View style={styles.climb}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.climbHead}>Help {mine ? cityLabel(mine) : unrankedHome!.name} climb</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.climbBody}>Every session a player from here logs counts.</Text>
              <View style={styles.climbButton}><Button label="Invite a hitting partner" variant="secondary" onPress={() => router.push('/invite')} full /></View>
            </View>
          ) : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.fine, PLAIN && { textAlign: 'left', paddingHorizontal: 0 }]}>A city’s number is the tennis sessions logged{allTime ? '' : ' this month'} by players who call it home. A city needs {MIN_PLAYERS} players to be ranked; until then it shows 0.</Text>
        </View>
        ) : null}
      </Screen>

      {/* Yours, docked over the bottom while its row is off screen (in place of the old "5 ⋮ 9"): the
          same row, in the page's own ground down to the bottom edge, so nothing shows through under
          it. Scrolling down to it hands over in place; one tap takes you there. */}
      {mine ? (
        <Animated.View pointerEvents="box-none" style={[styles.dock, { height: barInset + DOCK_ROW_TOP }, youStyle]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${cityLabel(mine)}, ${ordinal(mine.rank)}, ${per ? `${valueOf(mine)} sessions per player` : sessionsWords(mine.sessions)}. Show on the board`} onPress={() => scrollToMine(!reduced)} style={({ pressed }) => [styles.dockRow, pressed && { opacity: PRESS_DIM }]}>
            <TableRow city={mine} mine podium={false} line={false} value={valueOf(mine)} sub={subOf(mine)} showMove={!per} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Round 5. The table's head (the tabs and the Rank · City ·
 * Sessions row), pinned over the top of the page once the list scrolls up
 * under it, so the columns stay named all the way down the board. Pinned the
 * way the Tennis profile's tabs are: on a phone it is carried down by the
 * page's own scroll on the animation thread (`offsetY`, from Screen), frame
 * for frame with the finger; in a browser by the page's sticky positioning.
 * While pinned it stands on a band of the page's colour that hides the rows
 * passing under it, with a hairline along its foot, and the page's faint wash
 * carried on behind it where the wash still reaches (on a phone the wash
 * scrolls up with the page; in a browser it stays put).
 */
function PinnedHead({ offsetY, viewTop, headTop, headH, children }: {
  offsetY: SharedValue<number>;
  /** Where the scrolling part starts on screen (the wash is drawn from the screen's top). */
  viewTop: SharedValue<number>;
  /** Set here: where the head sits in the page, and its height. */
  headTop: SharedValue<number>;
  headH: SharedValue<number>;
  children: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // Phone: pinned once the page has scrolled it to the top, and from then on moved down exactly as far as the page moves up.
  const pin = useAnimatedStyle(() => (WEB ? {} : { transform: [{ translateY: Math.max(0, offsetY.value - headTop.value) }] }));
  const bandShown = useAnimatedStyle(() => (WEB ? {} : { opacity: offsetY.value > headTop.value ? 1 : 0 }));
  // Phone: the band's copy of the wash sits where the page's own is, which scrolls up with the page.
  const washAt = useAnimatedStyle(() => (WEB ? {} : { transform: [{ translateY: -viewTop.value - Math.max(0, offsetY.value) }] }));

  // Browser: whether the head is pinned, and where the page's wash falls behind its band then.
  const frame = useContext(PageWashContext);
  const spot = useRef<View>(null);
  const [webPinned, setWebPinned] = useState<{ top: number; left: number; width: number } | null | false>(false);
  const onWebPin = useCallback((on: boolean) => {
    if (!on) { setWebPinned(false); return; }
    // Pinned, the band's top is the top of the scrolling part, which sits `y` below the wash's top;
    // across, the wash spans the scrolling part from its left edge, and the band starts a gutter left of the head.
    const f = frame?.current;
    const box = f ? rect(f.node) : null;
    const head = rect(spot.current);
    setWebPinned(f && box && head ? { top: -f.y, left: box.left - (head.left - spacing.lg), width: box.width } : null);
  }, [frame]);
  useAnimatedReaction(
    () => WEB && offsetY.value > headTop.value,
    (on, was) => { if (WEB && on !== was && (on || was !== null)) runOnJS(onWebPin)(on); },
  );

  return (
    <Animated.View
      onLayout={(e) => { const { y, height } = e.nativeEvent.layout; headTop.value = y; headH.value = height; }}
      style={[styles.pinSpot, webSticky, pin]}
    >
      {WEB ? (
        webPinned !== false ? (
          <View pointerEvents="none" style={styles.pinBand}>
            {webPinned ? <Wash height={PAGE_WASH.height} strength={PAGE_WASH.strength} style={{ top: webPinned.top, left: webPinned.left, width: webPinned.width, right: undefined }} /> : null}
            <View style={styles.pinLine} />
          </View>
        ) : null
      ) : (
        <Animated.View pointerEvents="none" style={[styles.pinBand, bandShown]}>
          <Animated.View style={[StyleSheet.absoluteFill, washAt]}><Wash height={PAGE_WASH.height} strength={PAGE_WASH.strength} /></Animated.View>
          <View style={styles.pinLine} />
        </Animated.View>
      )}
      <View ref={spot}>{children}</View>
    </Animated.View>
  );
}

/** A row still loading: its coin or place, a name's length and a line under it, a number's width, in the faintest ink. */
function SkeletonRow({ podium, line }: { podium: boolean; line: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.row, { height: podium ? PODIUM_H : ROW_H }, line && styles.rowLine]}>
      <View style={styles.rankCol}><View style={[styles.skel, { width: podium ? 30 : 18, height: podium ? 30 : 18, borderRadius: 15 }]} /></View>
      <View style={styles.nameCol}>
        <View style={[styles.skel, { width: '52%', height: 13 }]} />
        <View style={[styles.skel, { width: '30%', height: 10, marginTop: 6 }]} />
      </View>
      <View style={[styles.skel, { width: 34, height: 13 }]} />
    </View>
  );
}

/** The cities at 0: the first screenful with the page, the rest a batch at a time once it has slid in, so opening stays quick with 200 rows. */
const ZERO_FIRST = 12;
/** A row at 0 is one line (no players under its name), so a little shorter than a ranked one. */
const ZERO_H = 54;
const ZERO_BATCH = 50;

/**
 * Every other city at 0, under the ranked ones, yours first, then the biggest. A
 * dash for a place (no place yet: not 200 cities tied for 2nd), the name,
 * 0. Yours, not ranked yet, is among them, tinted, with what it needs and
 * a dash for its number (you know you played there). A tap opens the city.
 */
const ZeroRows = React.memo(function ZeroRows({ rows, homeId, needed, clearTop, onOpen }: {
  rows: ZeroCity[];
  homeId: string | null;
  /** Your city, not ranked yet: how many more players it needs. */
  needed: number | null;
  /** No line over the first row here: it opens the table (none ranked), or the last ranked row is yours (tinted). */
  clearTop: boolean;
  onOpen: (id: string) => void;
}) {
  const [count, setCount] = useState(() => Math.min(rows.length, ZERO_FIRST));
  useEffect(() => {
    if (count >= rows.length) return;
    const t = setTimeout(() => setCount((n) => Math.min(rows.length, n + ZERO_BATCH)), count <= ZERO_FIRST ? 450 : 30);
    return () => clearTimeout(t);
  }, [count, rows.length]);
  return (
    <View>
      {rows.slice(0, count).map((c, i) => {
        const mine = c.id === homeId;
        const sub = mine ? (needed ? `Needs ${morePlayersWords(needed)} to be ranked` : 'Not ranked yet') : null;
        return (
          <Pressable key={c.id} accessibilityRole="link" accessibilityLabel={`Not ranked, ${cityLabel(c)}${mine ? `, your city. ${sub}` : ', 0 sessions'}`} onPress={() => onOpen(c.id)} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
            <ZeroRow city={c} mine={mine} sub={sub} line={!mine && !(i === 0 ? clearTop : rows[i - 1].id === homeId)} />
          </Pressable>
        );
      })}
    </View>
  );
});

const ZeroRow = React.memo(function ZeroRow({ city, mine, sub, line }: { city: ZeroCity; mine: boolean; sub: string | null; line: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.row, { height: sub ? ROW_H : ZERO_H }, mine ? styles.rowMine : line && styles.rowLine]}>
      <View style={styles.rankCol}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.rank, styles.rankLow, styles.rankDash, mine && styles.rankMine]}>–</Text>
      </View>
      <View style={styles.nameCol}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.name, styles.nameZero, mine && styles.nameMine]}>{cityLabel(city)}</Text>
        {sub ? <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.sub, styles.subMine]}>{sub}</Text> : null}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.value, styles.valueZero, mine && styles.valueMine]}>{mine ? '–' : '0'}</Text>
    </View>
  );
});

function TableRow({ city, mine, podium, line, value, sub, showMove }: { city: RankedCity; mine: boolean; podium: boolean; line: boolean; value: string; sub: string; showMove: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.row, { height: podium ? PODIUM_H : ROW_H }, mine ? styles.rowMine : line && styles.rowLine]}>
      {/* 1st to 3rd on a coin of their metal (round 3, owner: "have first second third be gold silver bronze").
          By place, not by row: two cities level on 2nd both wear silver. Yours keeps its metal; its name says it is yours. */}
      <View style={styles.rankCol}>
        {hasCoin(city.rank)
          ? <Medal rank={city.rank} size={RANK_W} fontSize={21} markSize={30} />
          : <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.rank, podium ? styles.rankPodium : styles.rankLow, mine && styles.rankMine]}>{city.rank}</Text>}
      </View>
      <View style={styles.nameCol}>
        <View style={styles.nameLine}>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.name, podium && styles.namePodium, mine && styles.nameMine]}>{cityLabel(city)}</Text>
          {showMove ? <Movement moved={city.moved} /> : null}
        </View>
        <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.sub, mine && styles.subMine]}>{sub}</Text>
      </View>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.value, podium && styles.valuePodium, mine && styles.valueMine]}>{value}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1 },
  moments: { gap: 6, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  moment: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  momentText: { ...typography.body, ...font('500'), color: colors.text, flexShrink: 1 },
  momentWhen: { ...typography.small, color: colors.textFaint, marginLeft: 'auto', paddingLeft: spacing.sm },
  tableHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingBottom: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  headCount: { ...typography.small, color: colors.textFaint, paddingBottom: 10 },
  sorts: { flexDirection: 'row', gap: spacing.lg },
  sort: { alignItems: 'center', paddingTop: 8, minHeight: 40, justifyContent: 'flex-end' },
  sortText: { ...typography.small, ...font('500'), color: colors.textFaint, paddingBottom: 7 },
  sortOn: { ...font('700'), color: colors.text },
  sortBar: { height: 2.5, alignSelf: 'stretch', borderRadius: 2, backgroundColor: 'transparent', marginBottom: -1.5 },
  sortBarOn: { backgroundColor: colors.brand },
  // The head row: under the tabs' line, close over the first row (whose coin has room of its own above it).
  boardHead: { paddingTop: spacing.md },
  list: {},
  // Behind the pinned head only: the page's colour, out over the 16-point gutters, so nothing passing under shows;
  // a hairline along its foot as wide as the rows' (the tabs' line above is the same width), where the list goes under.
  pinBand: { position: 'absolute', top: 0, bottom: 0, left: -spacing.lg, right: -spacing.lg, overflow: 'hidden', backgroundColor: colors.bg },
  pinLine: { position: 'absolute', bottom: 0, left: spacing.lg, right: spacing.lg, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  pinSpot: { zIndex: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowMine: { backgroundColor: colors.brandDim, borderRadius: corner(14) },
  // The place: big, heavy and tabular, a standings table's first column.
  // The place's column: a podium coin's width, every numeral centred under the coins; it gives back the
  // two points it grew by (from 38), so the names start where they did and their lines still fit.
  rankCol: { width: RANK_W, marginRight: RANK_SHIFT, alignItems: 'center' },
  rank: { ...font('700'), fontSize: 26, letterSpacing: -1, textAlign: 'center', fontVariant: ['tabular-nums'], color: colors.text },
  rankPodium: { fontSize: 34, letterSpacing: -1.4, color: colors.text },
  rankLow: { color: colors.textFaint },
  rankMine: { color: colors.brand },
  nameCol: { flex: 1, minWidth: 0, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { ...font('600'), fontSize: 17, letterSpacing: -0.2, color: colors.text, flexShrink: 1 },
  namePodium: { fontSize: 18 },
  nameMine: { color: colors.brand },
  sub: { ...typography.small, color: colors.textFaint },
  subMine: { ...typography.small, ...font('500'), color: colors.text },
  value: { ...font('700'), fontSize: 17, color: colors.text, fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'right' },
  valuePodium: { fontSize: 19 },
  valueMine: { color: colors.brand },
  // A city at 0: a light dash for its place, its name a weight lighter, its number in the faint ink of the places
  // below 3rd, so the ranked rows read first.
  rankDash: { ...font('500') },
  nameZero: { ...font('500') },
  valueZero: { color: colors.textFaint },
  // Under 3rd: the podium's edge.
  cut: { height: CUT_H, justifyContent: 'center' },
  cutLine: { height: 1, backgroundColor: colors.text, opacity: 0.7, marginHorizontal: spacing.md },
  after: { paddingTop: spacing.lg, gap: spacing.lg },
  unranked: { ...typography.small, color: colors.textMuted, paddingHorizontal: spacing.md },
  climb: { alignItems: 'center', gap: 4, paddingTop: spacing.lg },
  climbHead: { ...typography.heading, color: colors.text, textAlign: 'center' },
  climbBody: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  climbButton: { alignSelf: 'stretch', marginTop: spacing.md, maxWidth: 440, width: '100%', marginHorizontal: 'auto' },
  fine: { ...typography.small, color: colors.textFaint, lineHeight: 19, textAlign: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl + YOU_H },
  skel: { backgroundColor: colors.surfaceAlt, borderRadius: 6 },
  stale: { ...typography.small, color: colors.textFaint, paddingBottom: spacing.sm },
  // On a computer, under the table's own columns (Screen's column, less its gutters), not across the whole page.
  dockRow: { width: '100%', maxWidth: LAYOUT.soloColumn - spacing.lg * 2, alignSelf: 'center' },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: DOCK_PAD, paddingHorizontal: spacing.lg, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
