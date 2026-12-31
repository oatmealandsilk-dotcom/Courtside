import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Press } from '@/components/Press';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { Button } from '@/components/ui';
import { fetchPeekHits } from '@/data/api';
import type { PeekHit } from '@/data/types';
import { FORMAT_LABEL, hitShort, levelText } from '@/features/hits/format';
import { useHitsClock } from '@/features/hits/useHitsClock';
import { useTabActive } from '@/features/navigation/tabFocus';
import { courtRows, fetchCourts, isClosedCourt, type CourtRow } from '@/features/players/courts';
import { formatSpotMiles } from '@/features/players/geo';
import { getPosition } from '@/lib/geo';
import { colors, radius, spacing, typography } from '@/theme';
import { GUEST_PEEK_LIMIT, GuestCourtsMap } from './GuestCourtsMap';
import { openJoinSheet } from './joinAsk';
import { TextScale } from '@/theme/textScale';
import { InkButton, PlainActions, TextAction } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** No boxes (features/noBoxes): the way in as one ink button sized to its words, the other way in as words. */
const PLAIN = noBoxes(16);

const spotsText = (n: number) => (n === 1 ? '1 spot left' : `${n} spots left`);
const NO_HITS: PeekHit[] = [];
const DENIED_NOTE = 'Location is off for this site, so here are the soonest hits.';
/** Set just before the page reloads after a second "no" in a row, so the reloaded page keeps the how-to up. */
const RELOADED_KEY = 'cs-guest-loc-reloaded';

/**
 * The page as it last stood, for the copy of it that a swipe from the Feed slides in (app/(tabs)/_layout.web): the same
 * hits, courts and words from its first moment, with nothing looked up again. In memory only, and gone with the page.
 */
interface Shown { near: { lat: number; lng: number } | null; note: string | null; hits: PeekHit[] | null | undefined; courts: CourtRow[] | null; locFail: 'denied' | 'unavailable' | null }
let shown: Shown | null = null;
/** Whether the page itself is there (not only the copy): then what it shows is its own to keep. */
let open = false;

/** The open hits, asked for while a guest is still on the Feed, so their first swipe to Community brings them in too. */
export function warmGuestHits() {
  if (open) return;
  void fetchPeekHits(null, GUEST_PEEK_LIMIT).then((hits) => {
    if (hits && !open) shown = { near: null, note: null, hits, courts: null, locFail: null };
  }).catch(() => undefined);
}

/**
 * Community → Find Players for a guest (guest mode, Oct 17): the open hits a
 * stranger may see (the peek's own list, peek_hits, migration 163: public
 * adults' hits at listed courts, no names) and, once they tap "Use my
 * location", the courts near them. Never the players map, never people,
 * nobody's spot. Over them (Oct 29), a map of courts and the open hits at
 * them only (GuestCourtsMap), which asks for their location on a tap of its
 * own button; the two share the one spot. "I'm in" asks them to join, and joins the hit once they are
 * in (useShareLanding), the same as the peek.
 */
export function GuestFindPlayers() {
  const styles = useThemedStyles(styleDefinitions);
  // The copy of this page that a swipe slides in: it shows the page as it last stood, and asks for nothing.
  const copy = !useTabActive();
  const [start] = useState(shown);
  const [near, setNear] = useState(start?.near ?? null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState(start?.note ?? null);
  const [hits, setHits] = useState(start?.hits);
  const [courts, setCourts] = useState(start?.courts ?? null);
  // Why the last ask for their location came back empty, for the map's how-to.
  const [locFail, setLocFail] = useState(start?.locFail ?? null);
  useEffect(() => { if (!copy) shown = { near, note, hits, courts, locFail }; }, [copy, near, note, hits, courts, locFail]);
  useEffect(() => {
    if (copy) return undefined;
    open = true;
    return () => { open = false; shown = null; };
  }, [copy]);
  // How many asks in a row came back "no". iPhone browsers (Safari, and the ones inside Messenger and
  // Instagram) can keep saying no without asking again until the page reloads, even once the setting is
  // fixed, so a second "no" in a row reloads the page: if it is allowed now, the quiet check finds them.
  const deniedRun = useRef(0);

  const load = useCallback((point: { lat: number; lng: number } | null, /** Hits already here stay up while they are asked for again. */ keep = false) => {
    let live = true;
    if (!keep) setHits(undefined);
    const took = (got: PeekHit[] | null) => { if (live) setHits((was) => got ?? was ?? null); };
    fetchPeekHits(point, GUEST_PEEK_LIMIT).then(took).catch(() => took(null));
    if (point) fetchCourts(point).then((got) => { if (live) setCourts(courtRows(got.filter((c) => !isClosedCourt(c)), point).slice(0, 6)); }).catch(() => { if (live) setCourts([]); });
    return () => { live = false; };
  }, []);
  const opening = useRef(true);
  useEffect(() => {
    if (copy) return undefined;
    const keep = opening.current;
    opening.current = false;
    return load(near, keep);
  }, [copy, near, load]);
  // Left open, the hits are asked for again as one of them is over, and at midnight ("Today" is another day then).
  const clock = useHitsClock(hits ?? NO_HITS);
  const askedAt = useRef(clock);
  useEffect(() => {
    if (copy || askedAt.current === clock) return undefined;
    askedAt.current = clock;
    return load(near, true);
  }, [copy, clock, near, load]);
  // A browser that already lets this site know where it is (said yes before) is simply found, with no
  // question: the map shows their courts straight away. Anything else waits for a tap (owner: "ask on tap").
  useEffect(() => {
    if (copy) return undefined;
    let live = true;
    let reloaded = false;
    try {
      reloaded = Platform.OS === 'web' && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(RELOADED_KEY) === '1';
      if (reloaded) sessionStorage.removeItem(RELOADED_KEY);
    } catch { /* no storage: nothing to carry over */ }
    getPosition({ quiet: true }).then((got) => {
      if (!live) return;
      if (got.ok) { setNear((was) => was ?? { lat: got.lat, lng: got.lng }); return; }
      // Reloaded after a "no" and still not allowed: the how-to stays up, as it was before the reload.
      if (reloaded) { setLocFail('denied'); setNote(DENIED_NOTE); }
    }).catch(() => undefined);
    return () => { live = false; };
  }, [copy]);

  const locate = async () => {
    if (locating) return;
    setLocating(true);
    setNote(null);
    const got = await getPosition({}).catch(() => ({ ok: false as const, reason: 'unavailable' as const }));
    setLocating(false);
    if (got.ok) { deniedRun.current = 0; setLocFail(null); setNear({ lat: got.lat, lng: got.lng }); return; }
    deniedRun.current = got.reason === 'denied' ? deniedRun.current + 1 : 0;
    if (deniedRun.current >= 2 && Platform.OS === 'web' && typeof window !== 'undefined') {
      try { sessionStorage.setItem(RELOADED_KEY, '1'); } catch { /* the reloaded page just opens on the button */ }
      window.location.reload();
      return;
    }
    setLocFail(got.reason === 'denied' ? 'denied' : 'unavailable');
    setNote(got.reason === 'denied' ? DENIED_NOTE : 'Couldn’t find where you are. Here are the soonest hits.');
  };

  const join = (hit: PeekHit) => openJoinSheet(hit.hostFirst ? `join ${hit.hostFirst}’s hit` : 'join this hit', {
    target: { href: `/hit-request/${hit.id}`, joinHit: hit.id, host: hit.hostFirst || undefined },
  });

  return (
    <View style={styles.wrap}>
      <GuestCourtsMap near={near} hits={hits} locating={locating} failed={locFail} onLocate={() => { void locate(); }} />
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.title}>Open hits</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.body}>Players looking for someone to hit with in the next 7 days.</Text>
      </View>
      {near ? (
        <View style={[styles.pill, styles.pillOn]}>
          <Ionicons name="navigate" size={14} color={colors.brand} />
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, styles.pillOnText]}>Nearest first</Text>
          <Press accessibilityRole="button" accessibilityLabel="Stop using my location" hitSlop={10} onPress={() => { setNear(null); setCourts(null); }}>
            <Ionicons name="close" size={15} color={colors.brand} />
          </Press>
        </View>
      ) : null}
      {note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{note}</Text> : null}

      {hits === undefined ? (
        <View style={styles.loading}><CourtSpinner size={28} /></View>
      ) : !hits?.length ? (
        // Option C (Nov 27): plain type, no box and no icon bubble; "near you" only once the site knows where that is.
        <View style={styles.plainEmpty}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{hits === null ? 'Couldn’t load the hits' : near ? 'No open hits near you yet' : 'No open hits this week'}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.body}>{hits === null ? 'Check your connection and try again.' : near ? 'Be the first to schedule one. Players near you see it straight away.' : 'Be the first to schedule one.'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={hits === null ? 'Try again' : 'Schedule the first hit'} hitSlop={8} onPress={() => (hits === null ? load(near) : openJoinSheet('post a hit'))} style={({ pressed }) => [styles.plainEmptyLink, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainLinkText}>{hits === null ? 'Try again' : 'Schedule the first hit'}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {hits.map((h) => {
            const where = [h.court.area, h.km !== undefined ? formatSpotMiles(h.km / 1.609, true) : ''].filter(Boolean).join(' · ');
            return (
              <View key={h.id} style={[styles.card, styles.flat]}>
                <View style={styles.cardTop}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>{hitShort(h.startsAt)}</Text>
                  <View style={styles.spots}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.spotsText}>{spotsText(h.spotsLeft)}</Text></View>
                </View>
                <View style={styles.placeRow}>
                  <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.place} numberOfLines={2}>{h.court.name}</Text>
                </View>
                {where ? <Text style={styles.where}>{where}</Text> : null}
                <View style={styles.cardFoot}>
                  <View style={styles.chips}>
                    <View style={styles.chip}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.chipText}>{FORMAT_LABEL[h.format]}</Text></View>
                    <View style={styles.chip}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.chipText}>{levelText(h, h.skillSystem)}</Text></View>
                  </View>
                  {PLAIN ? <InkButton small label="I’m in" onPress={() => join(h)} /> : <Button label="I’m in" size="sm" onPress={() => join(h)} />}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {courts?.length ? (
        <View style={styles.list}>
          <View style={styles.head}>
            <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.title}>Courts near you</Text>
          </View>
          {courts.map(({ c, miles }) => (
            <Press key={c.id} accessibilityRole="link" onPress={() => router.push({ pathname: '/court/[id]', params: { id: c.id, name: c.name, lat: String(c.lat), lng: String(c.lng) } })} style={styles.court}>
              <View style={styles.courtTile}><CourtGlyph size={22} color={colors.brand} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.courtName} numberOfLines={1}>{c.name || 'Tennis courts'}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.courtMeta} numberOfLines={1}>{[c.count > 1 ? `${c.count} courts` : '1 court', formatSpotMiles(miles, false), c.lit ? 'Lights' : null].filter(Boolean).join(' · ')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Press>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const toCreate = () => router.push({ pathname: '/sign-in', params: { mode: 'create' } });
const toSignIn = () => router.push({ pathname: '/sign-in', params: { mode: 'sign-in' } });

/**
 * The way in for a guest (Nov 12, owner: the old card "looks crazy ai", then "A is the best"): no box and no icon
 * bubble. On Profile (`profile`) it is the page you will have, still empty: a blank photo and name, the words, one
 * button (Log in stays at the top of the page), then the page's own tabs and tiles, drawn faintly and hidden from
 * screen readers. On Coaching, when nobody is listed for guests yet: the words, the button, and the other way in as
 * words: "Log in" beside the ink button on one row in the no-boxes look (spot 16), today's "I already have an
 * account" link under the green button otherwise.
 */
export function GuestJoinCard({ title, body, profile = false, green = false }: { /** Left out where the page's own heading already says it (Coaching's "Ask a coach"). */ title?: string; body: string; profile?: boolean; /** The button in the app's green (the new Coaching tab). */ green?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  if (profile) {
    return (
      <View style={styles.ghost}>
        <View style={styles.ghostTop} aria-hidden>
          <View style={styles.ghostAvatar}><Ionicons name="person" size={36} color={colors.textFaint} /></View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ghostName}>Your name</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ghostMeta}>Your level · your courts</Text>
          </View>
        </View>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainBody}>{body}</Text>
        {PLAIN ? (
          <PlainActions align="start" style={styles.plainRow}><InkButton label="Create a free account" onPress={toCreate} /></PlainActions>
        ) : <Button label="Create a free account" full onPress={toCreate} />}
        <View aria-hidden>
          <View style={styles.ghostTabs}>
            {['Posts', 'Activity', 'Clips', 'Tagged'].map((t, i) => (
              <Text key={t} maxFontSizeMultiplier={TextScale.CHROME} style={[styles.ghostTab, i === 0 && styles.ghostTabOn]}>{t}</Text>
            ))}
          </View>
          <View style={styles.ghostGrid}>
            {Array.from({ length: 6 }, (_, i) => <View key={i} style={styles.ghostTile} />)}
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.plain}>
      {title ? <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.plainTitle}>{title}</Text> : null}
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainBody}>{body}</Text>
      {PLAIN ? (
        // A note on the page: the way in first at the left, the other way in as words after it.
        <PlainActions align="start" style={styles.plainRow}>
          <InkButton label="Create a free account" onPress={toCreate} tone={green ? 'brand' : 'ink'} />
          <TextAction label="Log in" onPress={toSignIn} />
        </PlainActions>
      ) : <>
      <Button label="Create a free account" full onPress={toCreate} />
      <Pressable accessibilityRole="link" accessibilityLabel="I already have an account" onPress={toSignIn} hitSlop={8} style={({ pressed }) => [styles.plainLink, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainLinkText}>I already have an account</Text>
      </Pressable>
      </>}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.md },
  head: { gap: 3, paddingTop: spacing.sm },
  title: { ...typography.heading, color: colors.text },
  // The hit cards: the hairline alone, no lift (DESIGN's One Shadow Rule).
  flat: { boxShadow: 'none' },
  plainEmpty: { gap: 4, paddingVertical: spacing.sm },
  plainEmptyLink: { alignSelf: 'flex-start', paddingVertical: spacing.sm },
  body: { ...typography.small, color: colors.textMuted },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  pillText: { ...typography.smallStrong, color: colors.textMuted },
  pillOn: { backgroundColor: colors.brandDim, borderColor: colors.brandDim },
  pillOnText: { color: colors.brand },
  pressed: { opacity: PRESS_DIM },
  note: { ...typography.small, color: colors.textMuted },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center' },
  list: { gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: spacing.lg, gap: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  when: { ...typography.title, color: colors.text, flexShrink: 1 },
  // Tags, not buttons: a fully round shape is something to press (DESIGN.md's Pill Rule), so these keep a small corner.
  spots: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: colors.brandDim },
  spotsText: { ...typography.smallStrong, color: colors.brand },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  place: { ...typography.heading, color: colors.text, flexShrink: 1 },
  where: { ...typography.small, color: colors.textMuted, marginTop: -4, marginLeft: 22 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, flex: 1 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: colors.bgElevated, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  chipText: { ...typography.smallStrong, color: colors.textMuted },
  plain: { gap: spacing.md, paddingTop: spacing.lg },
  plainRow: { marginTop: 0 },
  plainTitle: { ...typography.title, color: colors.text },
  plainBody: { ...typography.body, color: colors.textMuted },
  plainLink: { alignSelf: 'center', paddingVertical: spacing.sm },
  plainLinkText: { ...typography.bodyStrong, color: colors.brand },
  ghost: { gap: spacing.lg },
  ghostTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  ghostAvatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  ghostName: { ...typography.title, color: colors.textFaint },
  ghostMeta: { ...typography.small, color: colors.textFaint },
  ghostTabs: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginTop: spacing.sm },
  ghostTab: { ...typography.smallStrong, color: colors.textFaint, paddingBottom: spacing.sm, flex: 1, textAlign: 'center' },
  ghostTabOn: { color: colors.textMuted, borderBottomWidth: 2, borderColor: colors.textMuted },
  ghostGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginTop: 3 },
  ghostTile: { width: '32.6%', aspectRatio: 0.8, backgroundColor: colors.surfaceAlt, borderRadius: 4 },
  court: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  courtTile: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  courtName: { ...typography.bodyStrong, color: colors.text },
  courtMeta: { ...typography.small, color: colors.textMuted },
});
