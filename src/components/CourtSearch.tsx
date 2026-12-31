import { PRESS_DIM } from '@/theme/press';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Press } from '@/components/Press';
import { Fold, useFoldTogether } from '@/components/ui/Fold';
import { TextBox } from '@/components/ui/TextBox';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtGlyph } from '@/components/map/CourtGlyph';
import type { HitRequest } from '@/data/types';
import { FLEXIBLE_LINE, FLEXIBLE_TITLE, flexiblePlace } from '@/features/hits/flexible';
import { courtRows, fetchCourts, isClosedCourt, searchCourtsByName, type Court } from '@/features/players/courts';
import { awayWords, formatMiles, milesBetween } from '@/features/players/geo';
import { nearCityWords, type LatLng } from '@/features/players/positions';
import { plain, straight, unaccented } from '@/features/search/words';
import { labelOf, nameWords, score } from '@/features/places/courtName';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner, inputCorner } from '@/theme/look';
import { cutWords } from '@/lib/cutWords';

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
  const lower = Array.from(straight(text), (ch) => { const p = unaccented(ch); return p.length === ch.length ? p : ch.toLowerCase(); }).join('');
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
 * With `lost` (where you are isn't known at all), nothing is listed before
 * you type but what to do about it, and what you type finds courts anywhere.
 */
export function CourtSearch({ home, lost = null, nearby, nearbyState = 'ready', chosen, onChoose, typed, onType, flexible, pillOnly = false, pillOnSurface = false, focusSignal = 0 }: {
  home: LatLng | null;
  /** `home` only stands in for where you are (positions homeIsStandIn): the page's words for that (noHomeLine). No court is near it: `home` then only says which of the courts found by name comes first. */
  lost?: string | null;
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
  /**
   * The nearest courts (and Flexible) are shown by the page itself (the hit form's look E, as small maps): only the
   * search box until something is typed, then what it finds as plain rows on hairlines, no box and no green tiles.
   */
  pillOnly?: boolean;
  /** With pillOnly: the box in the page's white rather than its grey (the hit form's look 1, inside an open line's soft ground). */
  pillOnSurface?: boolean;
  /** Counted up: the search box takes the keyboard (the hit form's look E, when Schedule asks you to choose where). */
  focusSignal?: number;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // Dec 22 polish: on Clean the open line's ground (bgElevated) and this white box (surface) are all but the same white,
  // so the box lost its edge. There only, it takes the thin outline the choices under it take (HitForm1's useEdged).
  const edged = useTheme().theme === 'clean' && pillOnly && pillOnSurface;
  const input = useRef<TextInput>(null);
  // Typing looks further afield than the courts around you: about 15 miles,
  // loaded as the form opens so the first letter already finds them.
  const [wide, setWide] = useState<Court[] | null>(null);
  const [wideState, setWideState] = useState<CourtsState>('loading');
  const query = typed.trim();
  useEffect(() => { if (focusSignal) input.current?.focus(); }, [focusSignal]);
  const homeLat = home?.lat;
  const homeLng = home?.lng;
  // Where you are isn't known: no courts to load round you, so what is typed is looked for by name, anywhere (from two letters).
  const byName = !!lost;
  const words = useMemo(() => nameWords(query), [query]);
  const wanted = byName ? words.join(' ') : '';
  const tooShort = byName && words.join('').length < 2;
  // Only the latest ask's answer counts (a new home, or a retry, leaves the one before behind).
  const ask = useRef(0);
  // (By name, one that comes after the next letter still counts, as the letters only narrow it; never an older one over a newer.)
  const heard = useRef(0);
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const loadWide = useCallback(() => {
    if (homeLat === undefined || homeLng === undefined || tooShort) return;
    const mine = ++ask.current;
    clearTimeout(late.current);
    // A slow answer never holds the list up: after a few seconds it searches the courts already here, and
    // says it couldn't load the rest. The answer still counts whenever it comes.
    late.current = setTimeout(() => { if (ask.current === mine) setWideState('failed'); }, 8000);
    const at = { lat: homeLat, lng: homeLng };
    (byName ? searchCourtsByName(wanted, at, true).then((x) => x.courts) : fetchCourts(at, 25000)).then(
      (list) => {
        if (ask.current !== mine && (!byName || mine < heard.current)) return;
        heard.current = mine;
        setWide(list);
        if (ask.current === mine) { clearTimeout(late.current); setWideState('ready'); }
      },
      () => { if (ask.current !== mine) return; clearTimeout(late.current); setWideState('failed'); },
    );
  }, [homeLat, homeLng, byName, wanted, tooShort]);
  useEffect(() => {
    setWideState('loading');
    // By name it waits a beat after the last letter, as the app's other court searches do.
    const beat = byName ? setTimeout(loadWide, 200) : undefined;
    if (!byName) loadWide();
    return () => { clearTimeout(beat); ask.current += 1; clearTimeout(late.current); };
  }, [loadWide, byName]);
  // Failed: the next letter asks again, quietly, so a connection that comes back is used at once.
  useEffect(() => { if (query && wideState === 'failed') loadWide(); }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every letter narrows this at once: a name with a word starting with each word typed, the name starting with it first, then nearest.
  // The courts around you couldn't load but the wider list did: the nearest of those, with no club or private court suggested.
  const around = useMemo(() => (byName ? [] : nearbyState === 'failed' && !nearby.length ? (wide ?? []).filter((c) => !isClosedCourt(c)) : nearby), [byName, nearbyState, nearby, wide]);
  const pool = useMemo(() => courtRows(query ? [...nearby, ...(wide ?? [])] : around, home), [query, wide, nearby, around, home]);
  const rows = useMemo(() => {
    const out: { c: Court; miles: number; rank: number }[] = [];
    for (const { c, miles } of pool) {
      const rank = query ? score(labelOf(c), words) : 0;
      // Typing, an unnamed "Public courts" never stands above a court actually called what you typed ("Pu" is Pullen Park first).
      if (rank !== null) out.push({ c, miles, rank: query && c.name === 'Tennis courts' ? Math.max(0, rank) + 2 : rank });
    }
    out.sort((a, b) => a.rank - b.rank || a.miles - b.miles);
    // Nearest first when nothing is typed; at most two unnamed ones, which say little.
    let unnamed = 0;
    return out.filter(({ c }) => (c.name === 'Tennis courts' ? ++unnamed <= 2 : true)).slice(0, query ? 8 : 4);
  }, [query, words, pool]);

  // Picked, the court opens as the list folds shut, and Change opens the list again (one stood in for the other from one
  // frame to the next). The last one picked is kept for its card while that folds away.
  const together = useFoldTogether();
  const last = useRef(chosen);
  if (chosen) last.current = chosen;

  const card = (at: ChosenPlace) => {
    const court = at.lat !== undefined;
    const spot = court ? { lat: at.lat!, lng: at.lng! } : null;
    const where = !spot ? 'The place you typed' : lost ? nearCityWords(spot) : home ? awayWords(milesBetween(home, spot)) : null;
    return at.flexible ? (
      <View style={styles.chosen}>
        <View style={styles.tileOn}><Ionicons name="chatbubbles" size={17} color={colors.brandInk} /></View>
        <View style={styles.rowWords}>
          <Text style={styles.chosenName} numberOfLines={1}>{FLEXIBLE_TITLE}</Text>
          <Text style={styles.rowMeta}>{FLEXIBLE_LINE}</Text>
        </View>
        <Press accessibilityRole="button" accessibilityLabel="Change where" hitSlop={8} onPress={() => { onChoose(null); onType(''); setTimeout(() => input.current?.focus(), 50); }}>
          <Text style={styles.change}>Change</Text>
        </Press>
      </View>
    ) : (
      <View style={styles.chosen}>
        <View style={styles.tileOn}>{court ? <CourtGlyph size={15} color={colors.brandInk} /> : <Ionicons name="location" size={17} color={colors.brandInk} />}</View>
        <View style={styles.rowWords}>
          <Text style={styles.chosenName} numberOfLines={2}>{at.name}</Text>
          {where ? <Text style={styles.rowMeta}>{where}</Text> : null}
        </View>
        <Press accessibilityRole="button" accessibilityLabel="Change where" hitSlop={8} onPress={() => { onChoose(null); onType(''); setTimeout(() => input.current?.focus(), 50); }}>
          <Text style={styles.change}>Change</Text>
        </Press>
      </View>
    );
  };

  // With nothing to list, why: on their way, or couldn't load (never "no such court" when the courts never came).
  // Typing, "on their way" is the spinner in the box.
  const why = rows.length || tooShort ? null
    : query ? wideState
      : nearbyState === 'ready' ? 'ready' : nearbyState === 'failed' || wideState === 'failed' ? wideState : 'loading';
  const retry = () => { setWideState('loading'); loadWide(); };
  const note = why === 'failed' ? (
    <View style={styles.noteRow}>
      <Text style={[styles.none, styles.noteWords]}>Couldn’t load courts. Type the place instead.</Text>
      <Press accessibilityRole="button" accessibilityLabel="Try loading courts again" hitSlop={10} onPress={retry}><Text style={styles.change}>Try again</Text></Press>
    </View>
  ) : why === 'loading' && !query ? <Text style={styles.none}>Finding courts near you…</Text>
    : why === 'ready' && query ? <Text style={styles.none}>{lost ? `Couldn’t find a court called “${query}”.` : `No courts called “${query}” nearby.`}</Text>
      // Nothing near you to list, as where you are isn't known: what to do about it, until there is enough typed to look for.
      // (With pillOnly the page says it itself.)
      : lost && tooShort && !pillOnly ? <Text style={styles.none}>{lost}</Text> : null;
  const list = (
    <View style={{ gap: spacing.sm }}>
      <View style={[styles.search, pillOnly && styles.searchFlat, pillOnly && pillOnSurface && styles.searchOnSurface, edged && styles.searchEdge]}>
        <Ionicons name="search" size={16} color={colors.textFaint} />
        {/* A place's name is kept to 120 characters (hit_requests_place_check): longer failed to post. */}
        <TextBox ref={input} value={typed} onChangeText={onType} maxLength={120} placeholder="Search courts" placeholderTextColor={colors.textFaint} style={styles.searchInput} accessibilityLabel="Where" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => { if (rows[0] && query) onChoose({ id: rows[0].c.id, name: labelOf(rows[0].c), lat: rows[0].c.lat, lng: rows[0].c.lng }); }} />
        {wideState === 'loading' && query && !tooShort ? <ActivityIndicator size="small" color={colors.textFaint} /> : typed ? (
          <Press accessibilityRole="button" accessibilityLabel="Clear" hitSlop={8} onPress={() => onType('')}><Ionicons name="close-circle" size={17} color={colors.textFaint} /></Press>
        ) : null}
      </View>
      {/* Nothing in it (no courts around, no Flexible): no empty box. With pillOnly, nothing until something is typed. */}
      {pillOnly && !query ? null : rows.length || note || query || flexible ? <View style={[styles.list, pillOnly && styles.listPlain]}>
        {!query && rows.length ? <Text style={styles.listHead}>Near you</Text> : null}
        {rows.map(({ c, miles }, i) => {
          const away = lost ? nearCityWords(c) : formatMiles(miles);
          const meta = [away, c.count > 1 ? `${c.count} courts` : null, c.lit ? 'lights' : null].filter(Boolean).join(' · ');
          return (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${labelOf(c)}${away ? `, ${away}` : ''}`} onPress={() => onChoose({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng })} style={({ pressed }) => [styles.row, i > 0 && styles.rule, pressed && styles.pressed]}>
            <View style={[styles.tile, pillOnly && styles.tilePlain]}><CourtGlyph size={14} color={pillOnly ? colors.textMuted : colors.brand} /></View>
            <View style={styles.rowWords}>
              <Highlighted text={labelOf(c)} words={words} style={styles.rowName} strong={styles.rowNameMatch} wordStart />
              {meta ? <Text style={styles.rowMeta} numberOfLines={1}>{meta}</Text> : null}
            </View>
          </Pressable>
          );
        })}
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
          <Pressable accessibilityRole="button" accessibilityLabel={`Use ${query}`} onPress={() => onChoose({ name: cutWords(query, 120) })} style={({ pressed }) => [styles.row, rows.length > 0 && styles.rule, pressed && styles.pressed]}>
            <View style={[styles.tile, pillOnly && styles.tilePlain]}><Ionicons name="location-outline" size={16} color={colors.textMuted} /></View>
            <View style={styles.rowWords}>
              <Text style={styles.rowName} numberOfLines={2}>Use “<Text style={styles.rowNameMatch}>{query}</Text>”</Text>
              <Text style={styles.rowMeta}>Somewhere else: a club, a school, a friend’s court</Text>
            </View>
          </Pressable>
        ) : null}
      </View> : null}
    </View>
  );
  // Schedule a hit's own Where says what is picked itself (pillOnly): always the box and what it finds.
  if (pillOnly) return list;
  return (
    <View>
      <Fold open={!!chosen} together={together}>{last.current ? card(last.current) : null}</Fold>
      <Fold open={!chosen} together={together}>{list}</Fold>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The same lifted pill as the Coaching page's ask box.
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, minHeight: 50, borderRadius: inputCorner(radius.pill), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  // Sized by its padding, not a fixed height (that drew the words low and cut off on an iPhone).
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: colors.text, minHeight: 50, paddingVertical: 12, outlineStyle: 'none' } as object,
  list: { borderRadius: corner(16), backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, overflow: 'hidden' },
  listHead: { ...typography.caption, color: colors.textFaint, letterSpacing: 0.4, paddingTop: 10, paddingBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: PRESS_DIM },
  tile: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  // pillOnly: the found courts as rows on the page itself, the glyph bare.
  searchFlat: { boxShadow: 'none', backgroundColor: colors.surfaceAlt, minHeight: 46 },
  searchOnSurface: { backgroundColor: colors.surface },
  searchEdge: { borderWidth: 1, borderColor: colors.border },
  listPlain: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, paddingHorizontal: 0 },
  tilePlain: { width: 24, backgroundColor: 'transparent' },
  tileOn: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  rowWords: { flex: 1, minWidth: 0, gap: 1 },
  rowName: { ...typography.body, color: colors.textMuted, lineHeight: 20 },
  rowNameMatch: { ...font('600'), color: colors.text },
  rowMeta: { ...typography.small, color: colors.textFaint },
  none: { ...typography.small, color: colors.textMuted, paddingVertical: 12 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  noteWords: { flex: 1, minWidth: 0 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, paddingRight: spacing.lg, borderRadius: corner(18), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  chosenName: { ...typography.bodyStrong, color: colors.text },
  change: { ...typography.smallStrong, color: colors.brand },
});
