import { Press } from '@/components/Press';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { CourtSpinner } from '@/components/CourtSpinner';
import { HitGlyph } from '@/components/HitGlyph';
import { Button } from '@/components/ui';
import { fetchPeekHits } from '@/data/api';
import type { PeekHit } from '@/data/types';
import { FORMAT_LABEL, hitShort, levelText } from '@/features/hits/format';
import { DIM_IN, DIM_OUT, SHEET_IN, SHEET_OUT } from '@/features/guest/JoinSheet';
import { forgetShareTarget, rememberReferrer, rememberShareTarget } from '@/features/invite/referral';
import { formatSpotMiles } from '@/features/players/geo';
import { getPosition } from '@/lib/geo';
import { useBrowserBack } from '@/lib/goBack';
import { useGateSpace } from '@/lib/useGateSpace';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, font, lift, radius, spacing, typography, wordmarkFont } from '@/theme';
import { corner } from '@/theme/look';
import { InkButton, PlainActions, PlainNote, TextAction, plainFoot, plainSheet, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { forced } from '@/features/noBoxes/demoForce';

/**
 * No boxes (features/noBoxes) on the open hits page: the join sheet, the hit cards' I'm in and the location words
 * (#10), the notes in place of the list (#11), the sign-up bar at the foot (#12).
 */
const PLAIN_ASK = noBoxes(10);
const PLAIN_NOTES = noBoxes(11);
const PLAIN_BAR = noBoxes(12);

/** Further than this, a hit is "further away", not "near you". */
const NEAR_KM = 40;
/** How long after the ask opens that a tap on its dim is let go (JoinPrompt): a double tap's second. */
const DIM_GUARD_MS = 400;

/** "today at 6pm", "tomorrow at 9am", "on Sat at 9am": for one sentence. */
function whenInWords(startsAt: string): string {
  const parts = hitShort(startsAt).split(' ');
  const time = parts.pop() ?? '';
  const day = parts.join(' ');
  return `${day === 'Today' ? 'today' : day === 'Tomorrow' ? 'tomorrow' : `on ${day}`}${time === 'anytime' ? '' : ' at'} ${time}`;
}

const spotsText = (n: number) => (n === 1 ? '1 spot left' : `${n} spots left`);

// Cards fade in and out as a town or "Use my location" changes the list, and
// everything under them glides to its new place (Oct 22 sweep, item 32).
const CARD_OUT = FadeOut.duration(160);
const GLIDE = LinearTransition.duration(260);
// On the web Reanimated plays a layout glide as a translate plus a scale, so a
// list whose height changes would stretch its cards; and a leaving list is
// copied with every card's fade-in restarting. There the lists change in place
// and each card fades and glides on its own (its size never changes).
const WEB = Platform.OS === 'web';
const LIST_GLIDE = WEB ? undefined : GLIDE;
const LIST_OUT = WEB ? undefined : CARD_OUT;

/**
 * The peek (owner, Oct 17: "for the Web version if people are gonna click
 * the link will they be able to find a hit immediately? ... would it be
 * better to have them be able to see all the hits available before they have
 * to make an account", then "Build the peek"): open hits coming up, for
 * someone with no account, straight from the website's "See open hits near
 * you". Soonest first; nearest first once they tap "Use my location" (asked
 * only then, never on arrival, and the spot is kept on this page only).
 *
 * Only what a stranger may see (peek_hits, migration 163): hits by public
 * adults, open to everyone, nobody but adults in them. Each card says when,
 * where, the level, the spots left and the host's first name, nothing more.
 * "I'm in" asks for a free account ("Make a free account to join Sam's hit
 * at 6pm"), and the app opens on that hit and joins it once they are in
 * (useShareLanding), or says honestly why it can't.
 */
export default function Peek() {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const insets = useSafeAreaInsets();
  const { currentUserId, authResolved } = useApp();
  const { ref } = useLocalSearchParams<{ ref?: string }>();

  // Already signed in: the app itself has the hits, and you can join from there.
  useEffect(() => { if (authResolved && currentUserId) router.replace('/'); }, [authResolved, currentUserId]);
  // A link that carried someone's handle or code (?ref=) still credits them when this visitor signs up.
  useEffect(() => { if (ref) void rememberReferrer(String(ref)); }, [ref]);

  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locNote, setLocNote] = useState<string | null>(null);
  // The hits with the spot they were found from: a new spot keeps the list
  // there until its own answer lands, rather than blanking it to a spinner,
  // and the near/further split always matches the hits on screen.
  const [got, setGot] = useState<{ hits: PeekHit[] | null; from: { lat: number; lng: number } | null } | undefined>(undefined);
  // ?force=peek-empty (demo website, for a picture): as if no hit were open anywhere.
  const hits = got === undefined ? undefined : forced('peek-empty') ? [] : got.hits;
  const from = got?.from ?? null;
  const [area, setArea] = useState<string | null>(null);
  const [asking, setAsking] = useState<PeekHit | null>(null);

  // "Try again" on the couldn't-load card shows it is working until the answer lands.
  const [retrying, setRetrying] = useState(false);
  const load = useCallback((point: { lat: number; lng: number } | null) => {
    let live = true;
    const land = (next: { hits: PeekHit[] | null; from: { lat: number; lng: number } | null }) => { if (!live) return; setGot(next); setRetrying(false); };
    fetchPeekHits(point, 30).then((found) => land({ hits: found, from: point })).catch(() => land({ hits: null, from: point }));
    return () => { live = false; };
  }, []);
  // The browser's Back puts the "I'm in" sheet away and stays on the page, and so does Escape, as with the guest Join sheet.
  useBrowserBack(() => { setAsking(null); void forgetShareTarget(); return true; }, !!asking);
  useEffect(() => {
    if (!asking || Platform.OS !== 'web') return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setAsking(null); void forgetShareTarget(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asking]);
  useEffect(() => load(near), [near, load]);

  const locate = async () => {
    if (locating) return;
    setLocating(true);
    setLocNote(null);
    const got = await getPosition({}).catch(() => ({ ok: false as const, reason: 'unavailable' as const }));
    setLocating(false);
    if (got.ok) { setArea(null); setNear({ lat: got.lat, lng: got.lng }); return; }
    setLocNote(got.reason === 'denied' ? 'Location is off for this site, so here are the soonest hits instead.' : 'Couldn’t find where you are. Here are the soonest hits instead.');
  };

  // Towns to pick from, built from the hits themselves (most hits first).
  const areas = useMemo(() => {
    const count = new Map<string, number>();
    (hits ?? []).forEach((h) => { if (h.court.area) count.set(h.court.area, (count.get(h.court.area) ?? 0) + 1); });
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([a]) => a).slice(0, 8);
  }, [hits]);
  const shown = useMemo(() => (hits ?? []).filter((h) => !area || h.court.area === area), [hits, area]);
  const nearHits = from ? shown.filter((h) => h.km !== undefined && h.km <= NEAR_KM) : shown;
  const farHits = from ? shown.filter((h) => h.km === undefined || h.km > NEAR_KM) : [];

  const signUp = async (hit: PeekHit | null, create: boolean) => {
    if (hit) {
      await rememberShareTarget(`/hit-request/${hit.id}`, hit.id, {
        label: hit.hostFirst ? `Make a free account to join ${hit.hostFirst}’s hit ${whenInWords(hit.startsAt)}` : `Make a free account to join this hit ${whenInWords(hit.startsAt)}`,
        host: hit.hostFirst,
      });
    } else {
      // Signing up without "I'm in" joins nothing: an earlier "I'm in" they
      // walked away from is dropped here (review, Oct 17).
      await forgetShareTarget();
    }
    router.push({ pathname: '/sign-in', params: { mode: create ? 'create' : 'sign-in' } });
  };

  const loading = hits === undefined;
  const nothing = !loading && hits !== null && hits.length === 0;
  const noneNear = !loading && !!from && nearHits.length === 0 && farHits.length > 0;

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: space.top - spacing.md, paddingBottom: 150 + insets.bottom }]}>
        <View style={styles.column}>
          <View style={styles.bar}>
            <View style={styles.brand}>
              <BrandMark size={26} />
              <Text style={styles.wordmark}>CourtSide</Text>
            </View>
            <Press accessibilityRole="button" hitSlop={10} onPress={() => { void signUp(null, false); }}>
              <Text style={styles.signIn}>Log in</Text>
            </Press>
          </View>

          <View style={styles.hero}>
            <Text style={styles.title}>Open hits near you</Text>
            <Text style={styles.lede}>Players looking for someone to hit with in the next 7 days. See one that fits? Tap I’m in.</Text>
          </View>

          <View style={styles.tools}>
            {near ? (
              <View style={[styles.pill, styles.pillOn]}>
                <Ionicons name="navigate" size={14} color={colors.brand} />
                <Text style={[styles.pillText, styles.pillOnText]}>Nearest first</Text>
                <Press accessibilityRole="button" accessibilityLabel="Stop using my location" hitSlop={10} onPress={() => setNear(null)}>
                  <Ionicons name="close" size={15} color={colors.brand} />
                </Press>
              </View>
            ) : PLAIN_ASK ? (
              // No boxes: words with their arrow, in ink, not a green pill.
              <Pressable accessibilityRole="button" onPress={() => { void locate(); }} disabled={locating} hitSlop={8} style={({ pressed }) => [styles.plainLocate, pressed && styles.pressed]}>
                <Ionicons name="navigate-outline" size={15} color={colors.text} />
                <Text style={styles.plainLocateText}>{locating ? 'Finding you…' : 'Use my location'}</Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => { void locate(); }} disabled={locating} style={({ pressed }) => [styles.pill, styles.locate, pressed && styles.pressed]}>
                <Ionicons name="navigate-outline" size={15} color={colors.brandInk} />
                <Text style={[styles.pillText, styles.locateText]}>{locating ? 'Finding you…' : 'Use my location'}</Text>
              </Pressable>
            )}
            {!near && areas.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.areasBleed} contentContainerStyle={styles.areas}>
                {[null, ...areas].map((a) => (
                  <Press key={a ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: area === a }} onPress={() => setArea(a)} style={[styles.pill, area === a && styles.pillOn]}>
                    <Text style={[styles.pillText, area === a && styles.pillOnText]}>{a ?? 'Everywhere'}</Text>
                  </Press>
                ))}
              </ScrollView>
            ) : null}
          </View>
          {locNote ? <Animated.Text entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} style={styles.note}>{locNote}</Animated.Text> : null}

          {loading ? (
            <View style={styles.loading}><CourtSpinner size={32} /></View>
          ) : PLAIN_NOTES && hits === null ? (
            <Animated.View entering={FadeIn.duration(260)} exiting={CARD_OUT}>
              <PlainNote style={styles.plainNote} title="Couldn’t load the hits" body="Check your connection and try again." action={{ label: 'Try again', loading: retrying, onPress: () => { if (retrying) return; setRetrying(true); load(near); } }} />
            </Animated.View>
          ) : PLAIN_NOTES && (nothing || noneNear) ? (
            <Animated.View entering={FadeIn.duration(260)} exiting={CARD_OUT} layout={LIST_GLIDE}>
              <PlainNote style={styles.plainNote} title="No open hits near you yet" body="Be the first to schedule one. Players near you see it straight away." action={{ label: 'Schedule the first hit', onPress: () => { void signUp(null, true); } }} />
            </Animated.View>
          ) : hits === null ? (
            <Animated.View entering={FadeIn.duration(260)} exiting={CARD_OUT} style={[styles.card, styles.empty]}>
              <Ionicons name="cloud-offline-outline" size={26} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>Couldn’t load the hits</Text>
              <Text style={styles.emptyBody}>Check your connection and try again.</Text>
              <Button label="Try again" variant="secondary" size="sm" loading={retrying} onPress={() => { if (retrying) return; setRetrying(true); load(near); }} />
            </Animated.View>
          ) : nothing || noneNear ? (
            <Animated.View entering={FadeIn.duration(260)} exiting={CARD_OUT} layout={LIST_GLIDE} style={[styles.card, styles.empty]}>
              <View style={styles.emptyIcon}><HitGlyph size={24} color={colors.brand} /></View>
              <Text style={styles.emptyTitle}>No open hits near you yet</Text>
              <Text style={styles.emptyBody}>Be the first to schedule one. Players near you see it straight away.</Text>
              {/* Posting needs an account: this opens sign-up (the bar below says the same in words). */}
              <Button label="Schedule the first hit" onPress={() => { void signUp(null, true); }} />
            </Animated.View>
          ) : null}

          {!loading && nearHits.length ? (
            <Animated.View key="near" exiting={LIST_OUT} layout={LIST_GLIDE} style={styles.list}>
              {nearHits.map((h, i) => <HitCard key={h.id} hit={h} index={i} onJoin={() => setAsking(h)} />)}
            </Animated.View>
          ) : null}

          {!loading && farHits.length ? (
            <Animated.View key="far" entering={FadeIn.duration(260)} exiting={LIST_OUT} layout={LIST_GLIDE} style={styles.list}>
              <Text style={styles.section}>{noneNear ? 'Nearest open hits' : 'Further away'}</Text>
              {farHits.map((h, i) => <HitCard key={h.id} hit={h} index={i} onJoin={() => setAsking(h)} />)}
            </Animated.View>
          ) : null}
        </View>
      </ScrollView>

      {/* Always in reach: a free account, whatever they are looking at. */}
      <View style={[styles.sticky, { paddingBottom: PLAIN_BAR ? plainFoot(insets.bottom) : insets.bottom + spacing.md }]}>
        {PLAIN_BAR ? (
          <View style={styles.stickyInner}>
            <PlainActions style={styles.plainBar}>
              <TextAction label="Log in" onPress={() => { void signUp(null, false); }} />
              <InkButton label="Create a free account" onPress={() => { void signUp(null, true); }} />
            </PlainActions>
          </View>
        ) : (
        <View style={styles.stickyInner}>
          <Button label="Create a free account" full onPress={() => { void signUp(null, true); }} />
          <Press accessibilityRole="button" hitSlop={8} onPress={() => { void signUp(null, false); }} style={styles.already}>
            <Text style={styles.alreadyText}>Already on CourtSide? <Text style={styles.alreadyLink}>Log in</Text></Text>
          </Press>
        </View>
        )}
      </View>

      {/* Always there, so the sheet can drop away when it closes rather than vanish (item 32). */}
      <JoinPrompt hit={asking} onClose={() => { setAsking(null); void forgetShareTarget(); }} onGo={(create) => { if (asking) void signUp(asking, create); }} />
    </View>
  );
}

function HitCard({ hit, index, onJoin }: { hit: PeekHit; index: number; onJoin: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const where = [hit.court.area, hit.km !== undefined ? formatSpotMiles(hit.km / 1.609, true) : ''].filter(Boolean).join(' · ');
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 50).duration(320)} exiting={CARD_OUT} layout={GLIDE} style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.when}>{hitShort(hit.startsAt)}</Text>
        <View style={styles.spots}><Text style={styles.spotsText}>{spotsText(hit.spotsLeft)}</Text></View>
      </View>
      <View style={styles.placeRow}>
        <Ionicons name="location-outline" size={16} color={colors.textMuted} />
        <Text style={styles.place} numberOfLines={2}>{hit.court.name}</Text>
      </View>
      {where ? <Text style={styles.where}>{where}</Text> : null}
      <View style={styles.chips}>
        <View style={styles.chip}><Text style={styles.chipText}>{FORMAT_LABEL[hit.format]}</Text></View>
        <View style={styles.chip}><Text style={styles.chipText}>{levelText(hit, hit.skillSystem)}</Text></View>
      </View>
      <View style={styles.divider} />
      <View style={styles.cardFoot}>
        {/* Signed out there is no name (Oct 17 privacy pass): "A player is looking for a hit". */}
        <Text style={styles.host} numberOfLines={1}><Text style={styles.hostName}>{hit.hostFirst || 'A player'}</Text> is looking for a hit</Text>
        {PLAIN_ASK ? <InkButton small label="I’m in" onPress={onJoin} /> : <Button label="I’m in" size="sm" onPress={onJoin} />}
      </View>
    </Animated.View>
  );
}

/** "Make a free account to join Sam's hit at 6pm": the one ask, over the list. */
function JoinPrompt({ hit, onClose, onGo }: { hit: PeekHit | null; onClose: () => void; onGo: (create: boolean) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  // A tap on the dim closes the ask only once it has been up a moment (sweep Dec 15): the second tap of a quick double
  // tap on "I'm in" landed on the dim and closed it again at once. The × and "Not now" close it at once, as does Escape.
  const openedAt = useRef(0);
  const dimTouch = useRef(0);
  const open = !!hit;
  useLayoutEffect(() => { if (open) openedAt.current = Date.now(); }, [open]);
  const dimTap = () => {
    const began = dimTouch.current >= openedAt.current ? dimTouch.current : Date.now();
    if (began - openedAt.current < DIM_GUARD_MS) return;
    onClose();
  };
  // The guest Join sheet's own rise and fall, the dim following it.
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {hit ? (
      <Animated.View key="dim" entering={DIM_IN} exiting={DIM_OUT} style={[StyleSheet.absoluteFill, styles.dim]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" style={StyleSheet.absoluteFill} onPressIn={() => { dimTouch.current = Date.now(); }} onPress={dimTap} />
      </Animated.View>
      ) : null}
      {hit ? (
      <Animated.View key="sheet" entering={SHEET_IN} exiting={SHEET_OUT} style={[styles.sheet, PLAIN_ASK && styles.plainSheet, { paddingBottom: PLAIN_ASK ? plainFoot(insets.bottom) : insets.bottom + spacing.lg }]} accessibilityViewIsModal>
        {PLAIN_ASK ? (
          <View style={[styles.sheetInner, styles.plainSheetInner]}>
            {/* Today's words, in the plain sheet: the ask, the hit's facts, the small print, the answers at the right
                (Log in as words beside the ink button, one row at 390 wide as on his board 10). */}
            <Text accessibilityRole="header" style={styles.plainTitle}>{hit.hostFirst ? `Make a free account to join ${hit.hostFirst}’s hit ${whenInWords(hit.startsAt)}` : `Make a free account to join this hit ${whenInWords(hit.startsAt)}`}</Text>
            <Text style={styles.plainBody}>{hit.court.name} · {FORMAT_LABEL[hit.format]} · {spotsText(hit.spotsLeft)}</Text>
            <Text style={[styles.sheetNote, styles.plainNoteFirst]}>It takes a minute. Once you’re in, the app opens on this hit and joins it for you. Add your birthday when you sign up: hits with players you don’t follow yet are for players 18 and over.</Text>
            <PlainActions style={styles.plainSheetActions}>
              <TextAction label="Log in" onPress={() => onGo(false)} />
              <InkButton label="Create a free account" onPress={() => onGo(true)} />
            </PlainActions>
            <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={8} onPress={onClose} style={({ pressed }) => [styles.plainClose, pressed && styles.pressed]}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : (
        <View style={styles.sheetInner}>
          <View style={styles.sheetIcon}><HitGlyph size={22} color={colors.brand} /></View>
          <Text style={styles.sheetTitle}>{hit.hostFirst ? `Make a free account to join ${hit.hostFirst}’s hit ${whenInWords(hit.startsAt)}` : `Make a free account to join this hit ${whenInWords(hit.startsAt)}`}</Text>
          <Text style={styles.sheetBody}>{hit.court.name} · {FORMAT_LABEL[hit.format]} · {spotsText(hit.spotsLeft)}</Text>
          <Text style={styles.sheetNote}>It takes a minute. Once you’re in, the app opens on this hit and joins it for you. Add your birthday when you sign up: hits with players you don’t follow yet are for players 18 and over.</Text>
          <Button label="Create a free account" full onPress={() => onGo(true)} />
          <Button label="I already have an account" variant="secondary" full onPress={() => onGo(false)} />
          <Press accessibilityRole="button" hitSlop={8} onPress={onClose} style={styles.already}>
            <Text style={styles.alreadyText}>Not now</Text>
          </Press>
        </View>
        )}
      </Animated.View>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.lg },
  column: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: spacing.lg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wordmark: { fontSize: 20, ...wordmarkFont('700'), color: colors.brand, letterSpacing: -0.6 },
  signIn: { ...typography.bodyStrong, color: colors.brand },
  hero: { gap: spacing.sm, paddingTop: spacing.sm },
  title: { ...typography.display, fontSize: 34, letterSpacing: -0.7, color: colors.text },
  lede: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  tools: { gap: spacing.sm },
  // The towns run on to the screen's own edges, not cut short of them at the page's margin.
  areasBleed: { marginHorizontal: -spacing.lg },
  areas: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  pillText: { ...typography.smallStrong, color: colors.textMuted },
  pillOn: { backgroundColor: colors.brandDim, borderColor: colors.brandDim },
  pillOnText: { color: colors.brand },
  locate: { backgroundColor: colors.brand, borderColor: colors.brand, paddingHorizontal: 16 },
  locateText: { color: colors.brandInk },
  pressed: { opacity: PRESS_DIM },
  note: { ...typography.small, color: colors.textMuted, marginTop: -spacing.sm },
  loading: { paddingVertical: spacing.xxxl, alignItems: 'center' },
  list: { gap: spacing.md },
  // A list's label in sentence case, as Groups' "Invites" and Settings' groups read: no all-caps kicker (DESIGN.md No-Kicker).
  section: { ...typography.smallStrong, color: colors.textMuted, marginTop: spacing.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: spacing.lg, gap: spacing.sm, ...lift },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  when: { ...typography.title, color: colors.text, flexShrink: 1 },
  // Tags, not buttons, so no pills: the corner the app's own hit cards give theirs.
  spots: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: corner(6), backgroundColor: colors.brandDim },
  spotsText: { ...typography.smallStrong, color: colors.brand },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  place: { ...typography.heading, color: colors.text, flexShrink: 1 },
  where: { ...typography.small, color: colors.textMuted, marginTop: -4, marginLeft: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
  chip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: corner(6), backgroundColor: colors.bgElevated, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  chipText: { ...typography.smallStrong, color: colors.textMuted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 2 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  host: { ...typography.small, color: colors.textMuted, flex: 1 },
  hostName: { ...typography.smallStrong, color: colors.text },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.md },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { ...typography.title, color: colors.text, textAlign: 'center' },
  emptyBody: { ...typography.body, color: colors.textMuted, textAlign: 'center', maxWidth: 300 },
  sticky: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: spacing.md, paddingHorizontal: spacing.lg, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  stickyInner: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: spacing.xs },
  already: { alignSelf: 'center', paddingVertical: spacing.xs },
  alreadyText: { ...typography.small, color: colors.textMuted },
  alreadyLink: { ...typography.smallStrong, color: colors.brand },
  dim: { backgroundColor: colors.overlay },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: spacing.xl, paddingHorizontal: spacing.lg, ...lift },
  sheetInner: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.md },
  sheetIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { ...typography.title, color: colors.text },
  sheetBody: { ...typography.bodyStrong, color: colors.text },
  sheetNote: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  plainNote: { paddingHorizontal: 0, paddingVertical: spacing.xl },
  plainBar: { marginTop: 0 },
  plainNoteFirst: { marginTop: spacing.md },
  // One sheet rhythm: headline to its line 8, the line to the small print 12, the last words to the answers 24.
  plainSheetInner: { gap: 0 },
  plainLocate: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, minHeight: buttonShape.smallHeight },
  plainLocateText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.text },
  plainSheet: { ...plainSheet, paddingHorizontal: spacing.xl },
  plainTitle: { ...plainText.titleLg, paddingRight: spacing.xxl },
  plainBody: { ...typography.body, color: colors.text, marginTop: spacing.sm },
  plainSheetActions: { marginTop: spacing.xl },
  plainClose: { position: 'absolute', top: -spacing.sm, right: -spacing.md, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
