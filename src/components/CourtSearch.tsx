import { PRESS_DIM } from '@/theme/press';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { TextBox } from '@/components/ui/TextBox';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn } from 'react-native-reanimated';

import { CourtGlyph } from '@/components/map/CourtGlyph';
import type { HitRequest } from '@/data/types';
import { FLEXIBLE_LINE, FLEXIBLE_TITLE, flexiblePlace } from '@/features/hits/flexible';
import { courtRows, fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { awayWords, formatMiles, milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { plain } from '@/features/search/words';
import { labelOf, score } from '@/features/places/courtName';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, lift, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner, inputCorner } from '@/theme/look';

/**
 * Where a hit is played: a court from the list carries the map's id for it, so its card opens that court's page.
 * "Flexible" is no court yet (features/hits/flexible): its town and a rough area, never a spot.
 */
export type ChosenPlace = HitRequest['place'];

export { plain };
// Moved beside the other court-name rules; kept here for the screens that import them from the search.
export { labelOf, score };

/**
 * The name with the typed words in bold, so you see why each one came up.
 * With `wordStart`, only a match at the start of a word is bold (Search
 * matches that way, so "s" does not light every s in a sentence).
 */
export function Highlighted({ text, words, style, strong, lines = 2, wordStart = false }: { text: string; words: string[]; style: object; strong: object; lines?: number; wordStart?: boolean }) {
  // Letter by letter, so every position lines up with the text as written:
  // "é" reads as "e", and a double space in a name still bolds what follows.
  const lower = Array.from(text, (ch) => { const p = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return p.length === ch.length ? p : ch.toLowerCase(); }).join('');
  if (lower.length !== text.length || !words.length) return <Text maxFontSizeMultiplier={TextScale.CARD} style={style} numberOfLines={lines}>{text}</Text>;
  const marks = new Array(text.length).fill(false);
  for (const w of words) { let i = lower.indexOf(w); while (i >= 0) { if (!wordStart || i === 0 || !/[\p{L}\p{N}]/u.test(lower[i - 1])) for (let k = i; k < i + w.length; k++) marks[k] = true; i = lower.indexOf(w, i + 1); } }
  const parts: { s: string; on: boolean }[] = [];
  for (let i = 0; i < text.length; i++) { const last = parts[parts.length - 1]; if (last && last.on === marks[i]) last.s += text[i]; else parts.push({ s: text[i], on: marks[i] }); }
  return <Text maxFontSizeMultiplier={TextScale.CARD} style={style} numberOfLines={lines}>{parts.map((p, i) => <Text key={i} style={p.on ? strong : undefined}>{p.s}</Text>)}</Text>;
}

/** Courts on their way, in, or not to be had (offline). */
export type CourtsState = 'loading' | 'ready' | 'failed';

/**
 * Where to play, picked the way a search box works: before you type, the
 * courts nearest you; as you type, the courts whose names match, best match
 * first with what you typed in bold, and a last row to use what you typed
 * as the place. Names get two lines, so a long park name still reads.
 *
 * With `flexible` (Oct 25, the owner: "we don't have to choose a court right
 * now"), a last row under the nearest courts, "Flexible", posts the hit with
 * no court: whoever joins picks it with you in the chat. Not while typing (a
 * name typed is a place), and never when where you are isn't known: the hit
 * would have no town to be near.
 *
 * `asRows` (the hit sheet's step look, HIT_FORM_LOOK 'D'): the same search and the same rows, drawn as plain rows on
 * hairlines with no box round them and no tiles, and the chosen one ticked in the list rather than folded into a
 * card, so picking another is still one tap.
 */
export function CourtSearch({ home, nearby, nearbyState = 'ready', chosen, onChoose, typed, onType, flexible, asRows = false, focusSignal = 0 }: {
  home: LatLng | null;
  /** The courts already loaded around you. */
  nearby: Court[];
  /** Whether those are still on their way, or could not be loaded: an empty list alone would read as no courts around you. */
  nearbyState?: CourtsState;
  chosen: ChosenPlace | null;
  onChoose: (place: ChosenPlace | null) => void;
  typed: string;
  onType: (text: string) => void;
  /** Offers "Flexible": the town it is near, and where you are (rounded to a town-sized square before it is kept). */
  flexible?: { near?: string; hint: LatLng } | null;
  /** Plain rows on hairlines, the chosen one ticked (see above). */
  asRows?: boolean;
  /** Changed (counted up): the search box takes the keyboard, for a sheet whose button asks you to choose where. */
  focusSignal?: number;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const input = useRef<TextInput>(null);
  // Typing looks further afield than the courts around you: about 15 miles,
  // loaded as the form opens so the first letter already finds them.
  const [wide, setWide] = useState<Court[] | null>(null);
  const [wideState, setWideState] = useState<CourtsState>('loading');
  const query = typed.trim();
  useEffect(() => { if (focusSignal) input.current?.focus(); }, [focusSignal]);
  const homeLat = home?.lat;
  const homeLng = home?.lng;
  // Only the latest ask's answer counts (a new home, or a retry, leaves the one before behind).
  const ask = useRef(0);
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const loadWide = useCallback(() => {
    if (homeLat === undefined || homeLng === undefined) return;
    const mine = ++ask.current;
    clearTimeout(late.current);
    // A slow answer never holds the list up: after a few seconds it searches the courts already here, and
    // says it couldn't load the rest. The answer still counts whenever it comes.
    late.current = setTimeout(() => { if (ask.current === mine) setWideState('failed'); }, 8000);
    fetchCourts({ lat: homeLat, lng: homeLng }, 25000).then(
      (list) => { if (ask.current !== mine) return; clearTimeout(late.current); setWide(list); setWideState('ready'); },
      () => { if (ask.current !== mine) return; clearTimeout(late.current); setWideState('failed'); },
    );
  }, [homeLat, homeLng]);
  useEffect(() => {
    setWideState('loading');
    loadWide();
    return () => { ask.current += 1; clearTimeout(late.current); };
  }, [loadWide]);
  // Failed: the next letter asks again, quietly, so a connection that comes back is used at once.
  useEffect(() => { if (query && wideState === 'failed') loadWide(); }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const words = useMemo(() => plain(query).split(' ').filter(Boolean), [query]);
  // Every letter narrows this at once: a name with a word starting with each word typed, the name starting with it first, then nearest.
  // The courts around you couldn't load but the wider list did: the nearest of those, with no club or private court suggested.
  const around = useMemo(() => (nearbyState === 'failed' && !nearby.length ? (wide ?? []).filter((c) => !isClosedCourt(c)) : nearby), [nearbyState, nearby, wide]);
  const pool = useMemo(() => courtRows(query ? [...nearby, ...(wide ?? [])] : around, home), [query, wide, nearby, around, home]);
  const rows = useMemo(() => {
    const out: { c: Court; miles: number; rank: number }[] = [];
    for (const { c, miles } of pool) {
      const rank = query ? score(labelOf(c), words) : 0;
      // Typing, an unnamed "Public courts" never stands above a court actually called what you typed ("Pu" is Pullen Park first).
      if (rank !== null) out.push({ c, miles, rank: query && c.name === 'Tennis courts' ? rank + 2 : rank });
    }
    out.sort((a, b) => a.rank - b.rank || a.miles - b.miles);
    // Nearest first when nothing is typed; at most two unnamed ones, which say little.
    let unnamed = 0;
    return out.filter(({ c }) => (c.name === 'Tennis courts' ? ++unnamed <= 2 : true)).slice(0, query ? 8 : 4);
  }, [query, words, pool]);

  if (chosen?.flexible && !asRows) {
    return (
      <Animated.View entering={FadeIn.duration(160)} style={styles.chosen}>
        <View style={styles.tileOn}><Ionicons name="chatbubbles" size={17} color={colors.brandInk} /></View>
        <View style={styles.rowWords}>
          <Text style={styles.chosenName} numberOfLines={1}>{FLEXIBLE_TITLE}</Text>
          <Text style={styles.rowMeta}>{FLEXIBLE_LINE}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Change where" hitSlop={8} onPress={() => { onChoose(null); onType(''); setTimeout(() => input.current?.focus(), 50); }}>
          <Text style={styles.change}>Change</Text>
        </Pressable>
      </Animated.View>
    );
  }

  if (chosen && !asRows) {
    const court = chosen.lat !== undefined;
    return (
      <Animated.View entering={FadeIn.duration(160)} style={styles.chosen}>
        <View style={styles.tileOn}>{court ? <CourtGlyph size={15} color={colors.brandInk} /> : <Ionicons name="location" size={17} color={colors.brandInk} />}</View>
        <View style={styles.rowWords}>
          <Text style={styles.chosenName} numberOfLines={2}>{chosen.name}</Text>
          {court && home ? <Text style={styles.rowMeta}>{awayWords(milesBetween(home, { lat: chosen.lat!, lng: chosen.lng! }))}</Text> : <Text style={styles.rowMeta}>The place you typed</Text>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Change where" hitSlop={8} onPress={() => { onChoose(null); onType(''); setTimeout(() => input.current?.focus(), 50); }}>
          <Text style={styles.change}>Change</Text>
        </Pressable>
      </Animated.View>
    );
  }

  // With nothing to list, why: on their way, or couldn't load (never "no such court" when the courts never came).
  // Typing, "on their way" is the spinner in the box.
  const why = rows.length ? null
    : query ? wideState
      : nearbyState === 'ready' ? 'ready' : nearbyState === 'failed' || wideState === 'failed' ? wideState : 'loading';
  const retry = () => { setWideState('loading'); loadWide(); };
  const note = why === 'failed' ? (
    <View style={styles.noteRow}>
      <Text style={[styles.none, styles.noteWords]}>Couldn’t load courts. Type the place instead.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Try loading courts again" hitSlop={10} onPress={retry}><Text style={styles.change}>Try again</Text></Pressable>
    </View>
  ) : why === 'loading' && !query ? <Text style={styles.none}>Finding courts near you…</Text>
    : why === 'ready' && query ? <Text style={styles.none}>No courts called “{query}” nearby.</Text> : null;
  if (asRows) return <PlainCourts {...{ rows, note, query, words, flexible, chosen, home, input, typed, onType, onChoose, wideState }} />;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.search}>
        <Ionicons name="search" size={16} color={colors.textFaint} />
        {/* A place's name is kept to 120 characters (hit_requests_place_check): longer failed to post. */}
        <TextBox ref={input} value={typed} onChangeText={onType} maxLength={120} placeholder="Search courts" placeholderTextColor={colors.textFaint} style={styles.searchInput} accessibilityLabel="Where" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => { if (rows[0] && query) onChoose({ id: rows[0].c.id, name: labelOf(rows[0].c), lat: rows[0].c.lat, lng: rows[0].c.lng }); }} />
        {wideState === 'loading' && query ? <ActivityIndicator size="small" color={colors.textFaint} /> : typed ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear" hitSlop={8} onPress={() => onType('')}><Ionicons name="close-circle" size={17} color={colors.textFaint} /></Pressable>
        ) : null}
      </View>
      {/* Nothing in it (no courts around, no Flexible): no empty box. */}
      {rows.length || note || query || flexible ? <View style={styles.list}>
        {!query && rows.length ? <Text style={styles.listHead}>Near you</Text> : null}
        {rows.map(({ c, miles }, i) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${labelOf(c)}, ${formatMiles(miles)}`} onPress={() => onChoose({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng })} style={({ pressed }) => [styles.row, i > 0 && styles.rule, pressed && styles.pressed]}>
            <View style={styles.tile}><CourtGlyph size={14} color={colors.brand} /></View>
            <View style={styles.rowWords}>
              <Highlighted text={labelOf(c)} words={words} style={styles.rowName} strong={styles.rowNameMatch} wordStart />
              <Text style={styles.rowMeta} numberOfLines={1}>{[formatMiles(miles), c.count > 1 ? `${c.count} courts` : null, c.lit ? 'lights' : null].filter(Boolean).join(' · ')}</Text>
            </View>
          </Pressable>
        ))}
        {note}
        {/* No court yet: under the nearest courts, set apart by the same hairline. */}
        {!query && flexible ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${FLEXIBLE_TITLE}. ${FLEXIBLE_LINE}`} onPress={() => onChoose(flexiblePlace(flexible.near, flexible.hint))} style={({ pressed }) => [styles.row, (rows.length > 0 || !!note) && styles.rule, pressed && styles.pressed]}>
            <View style={styles.tile}><Ionicons name="chatbubbles-outline" size={16} color={colors.brand} /></View>
            <View style={styles.rowWords}>
              <Text style={[styles.rowName, styles.rowNameMatch]} numberOfLines={1}>{FLEXIBLE_TITLE}</Text>
              <Text style={styles.rowMeta} numberOfLines={2}>{FLEXIBLE_LINE}</Text>
            </View>
          </Pressable>
        ) : null}
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Use ${query}`} onPress={() => onChoose({ name: query.slice(0, 120) })} style={({ pressed }) => [styles.row, rows.length > 0 && styles.rule, pressed && styles.pressed]}>
            <View style={styles.tile}><Ionicons name="location-outline" size={16} color={colors.textMuted} /></View>
            <View style={styles.rowWords}>
              <Text style={styles.rowName} numberOfLines={2}>Use “<Text style={styles.rowNameMatch}>{query}</Text>”</Text>
              <Text style={styles.rowMeta}>Somewhere else: a club, a school, a friend’s court</Text>
            </View>
          </Pressable>
        ) : null}
      </View> : null}
    </View>
  );
}

/** Whether a listed court is the place already chosen (by its map id, else by name and spot). */
const isChosen = (c: Court, chosen: ChosenPlace | null) => !!chosen && !chosen.flexible
  && (chosen.id ? chosen.id === c.id : chosen.name === labelOf(c) && chosen.lat === c.lat && chosen.lng === c.lng);

/**
 * The plain rows (CourtSearch `asRows`): a flat search pill, then the courts, Flexible and "Use …" as rows on
 * hairlines, each a full-width tap. The chosen place is ticked; one that isn't among the rows (found further
 * afield, or typed) leads the list, ticked, so you always see what is picked.
 */
function PlainCourts({ rows, note, query, words, flexible, chosen, home, input, typed, onType, onChoose, wideState }: {
  rows: { c: Court; miles: number }[]; note: React.ReactNode; query: string; words: string[];
  flexible?: { near?: string; hint: LatLng } | null; chosen: ChosenPlace | null; home: LatLng | null;
  input: React.RefObject<TextInput | null>; typed: string; onType: (t: string) => void; onChoose: (p: ChosenPlace | null) => void; wideState: CourtsState;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const listed = rows.some(({ c }) => isChosen(c, chosen));
  const extra = chosen && !chosen.flexible && !listed && !query ? chosen : null;
  const tick = <Ionicons name="checkmark-circle" size={22} color={colors.brand} />;
  // Each row: a small plain glyph, the name over a quiet line, a tick when it is the one picked.
  const row = (key: string, a11y: string, on: boolean, glyph: React.ReactNode, name: React.ReactNode, meta: string, onPress: () => void, first: boolean) => (
    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={a11y} onPress={onPress}
      style={({ pressed }) => [styles.plainPress, pressed && styles.plainPressed]}>
      <View style={[styles.plainRow, !first && styles.rule]}>
        <View style={styles.plainGlyph}>{glyph}</View>
        <View style={styles.rowWords}>
          {name}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainMeta} numberOfLines={2}>{meta}</Text>
        </View>
        {on ? tick : null}
      </View>
    </Pressable>
  );
  const items: React.ReactNode[] = [];
  if (extra) {
    const court = extra.lat !== undefined;
    items.push(row('chosen', `${extra.name}, picked`, true, court ? <CourtGlyph size={14} color={colors.textMuted} /> : <Ionicons name="location-outline" size={18} color={colors.textMuted} />,
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.plainName, styles.plainNameOn]} numberOfLines={2}>{extra.name}</Text>,
      court && home ? awayWords(milesBetween(home, { lat: extra.lat!, lng: extra.lng! })) : 'The place you typed', () => onChoose(extra), true));
  }
  rows.forEach(({ c, miles }) => {
    const on = isChosen(c, chosen);
    items.push(row(c.id, `${labelOf(c)}, ${formatMiles(miles)}${on ? ', picked' : ''}`, on, <CourtGlyph size={14} color={on ? colors.brand : colors.textMuted} />,
      <Highlighted text={labelOf(c)} words={words} style={[styles.plainName, on && styles.plainNameOn]} strong={styles.rowNameMatch} wordStart />,
      [formatMiles(miles), c.count > 1 ? `${c.count} courts` : null, c.lit ? 'lights' : null].filter(Boolean).join(' · '),
      () => onChoose({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng }), items.length === 0));
  });
  // Why the list is empty (on their way, couldn't load), in its place among the rows.
  if (note) items.push(<View key="note" style={[styles.plainNote, items.length ? styles.rule : undefined]}>{note}</View>);
  if (!query && flexible) {
    const on = !!chosen?.flexible;
    items.push(row('flexible', `${FLEXIBLE_TITLE}. ${FLEXIBLE_LINE}${on ? ', picked' : ''}`, on, <Ionicons name="chatbubbles-outline" size={18} color={on ? colors.brand : colors.textMuted} />,
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.plainName, on && styles.plainNameOn]} numberOfLines={1}>{FLEXIBLE_TITLE}</Text>,
      FLEXIBLE_LINE, () => onChoose(flexiblePlace(flexible.near, flexible.hint)), items.length === 0));
  }
  if (query) {
    items.push(row('typed', `Use ${query}`, false, <Ionicons name="location-outline" size={18} color={colors.textMuted} />,
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainName} numberOfLines={2}>Use “<Text style={styles.rowNameMatch}>{query}</Text>”</Text>,
      'Somewhere else: a club, a school, a friend’s court', () => onChoose({ name: query.slice(0, 120) }), items.length === 0));
  }
  return (
    <View style={styles.plainWrap}>
      <View style={styles.plainSearch}>
        <Ionicons name="search" size={17} color={colors.textMuted} />
        {/* A place's name is kept to 120 characters (hit_requests_place_check): longer failed to post. */}
        <TextBox ref={input} value={typed} onChangeText={onType} maxLength={120} placeholder="Search courts" placeholderTextColor={colors.textMuted} style={styles.searchInput} accessibilityLabel="Where" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => { if (rows[0] && query) onChoose({ id: rows[0].c.id, name: labelOf(rows[0].c), lat: rows[0].c.lat, lng: rows[0].c.lng }); }} />
        {wideState === 'loading' && query ? <ActivityIndicator size="small" color={colors.textMuted} /> : typed ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear" hitSlop={12} onPress={() => onType('')}><Ionicons name="close-circle" size={18} color={colors.textMuted} /></Pressable>
        ) : null}
      </View>
      <View>{items}</View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The same lifted pill as the Coaching page's ask box.
  search: { ...lift, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, minHeight: 50, borderRadius: inputCorner(radius.pill), backgroundColor: colors.surface },
  // Sized by its padding, not a fixed height (that drew the words low and cut off on an iPhone).
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: colors.text, minHeight: 50, paddingVertical: 12, outlineStyle: 'none' } as object,
  list: { borderRadius: corner(16), backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, overflow: 'hidden' },
  listHead: { ...typography.caption, color: colors.textFaint, letterSpacing: 0.4, paddingTop: 10, paddingBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: PRESS_DIM },
  tile: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  tileOn: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  rowWords: { flex: 1, minWidth: 0, gap: 1 },
  rowName: { ...typography.body, color: colors.textMuted, lineHeight: 20 },
  rowNameMatch: { ...font('600'), color: colors.text },
  rowMeta: { ...typography.small, color: colors.textFaint },
  none: { ...typography.small, color: colors.textMuted, paddingVertical: 12 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  noteWords: { flex: 1, minWidth: 0 },
  chosen: { ...lift, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, paddingRight: spacing.lg, borderRadius: corner(18), backgroundColor: colors.surface },
  chosenName: { ...typography.bodyStrong, color: colors.text },
  change: { ...typography.smallStrong, color: colors.brand },
  // `asRows`: a flat pill (no shadow: on the hit sheet only its one button casts one), rows on hairlines, no box.
  plainWrap: { gap: spacing.sm },
  plainSearch: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, minHeight: 48, borderRadius: inputCorner(radius.pill), backgroundColor: colors.surfaceAlt },
  // A row reaches the sheet's edges (its press tint does too); its hairline stays in the column.
  plainPress: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  plainRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.md },
  plainPressed: { backgroundColor: colors.surfaceAlt },
  plainGlyph: { width: 24, alignItems: 'center' },
  plainNote: { minHeight: 56, justifyContent: 'center' },
  plainName: { fontSize: 16, lineHeight: 21, ...font('500'), letterSpacing: -0.2, color: colors.text },
  plainNameOn: { ...font('600') },
  plainMeta: { ...typography.small, lineHeight: 18, color: colors.textMuted },
});
