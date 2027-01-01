import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeIn, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Highlighted } from '@/components/CourtSearch';
import { HoldFace } from '@/components/HoldFace';
import { LevelPill } from '@/components/LevelPill';
import { OfficialCheck } from '@/components/OfficialCheck';
import { PaneFade } from '@/components/PickEase';
import { StillComing } from '@/components/StillComing';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { SurfaceLine, surfaceSaid } from '@/components/place/SurfaceTag';
import { Avatar, Button } from '@/components/ui';
import type { User } from '@/data/types';
import { useTyped, type SearchText } from '@/features/community/searchText';
import { useFindable } from '@/features/people/findable';
import { useSuggestedPlayers } from '@/features/people/suggestions';
import { labelOf } from '@/features/places/courtName';
import { handPlace, type FoundPlace } from '@/features/places/geocode';
import { useCourtSearch } from '@/features/places/useCourtSearch';
import { usePlaceSearch } from '@/features/places/usePlaceSearch';
import { openCourt } from '@/features/players/courtLink';
import type { Court } from '@/features/players/courts';
import { formatMiles } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { AppPageRows } from '@/features/search/AppPageRows';
import { useAppPages } from '@/features/search/appPages';
import { fuzzyMatch } from '@/features/search/fuzzy';
import { matchPeople, parseQuery, strongPerson } from '@/features/search/match';
import { readRecents, withRecent, writeRecents, type Recent } from '@/features/search/recents';
import { tidyPlaces } from '@/features/search/tidyPlaces';
import { plain } from '@/features/search/words';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** Players listed before "Show all": more than these and the courts under them are never seen. */
const PLAYERS_SHOWN = 5;
const COURTS_SHOWN = 4;
const PLACES_SHOWN = 3;
/** Before you type: who and where you looked up last, then people to find while there are few of those. */
const RECENTS_SHOWN = 5;
const SUGGESTED_SHOWN = 4;
const FEW_RECENTS = 3;
/** From how many letters typed a player is found by letters inside their @handle: "ra" is no reason to list @miraplays over Raleigh. */
const INSIDE_HANDLE = 4;
/** How long a row takes to come in. */
const ROW_MS = 140;

/**
 * A row that was not there for the last letter comes in softly; the ones that stay never move. `still`: simply there (the
 * whole list is coming in). Its own fade, not an `entering`: a browser plays those again in the copy it fades out as the
 * search closes, so the rows blinked away first.
 */
function Arrive({ still, style, children }: { still: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const shown = useSharedValue(still ? 1 : 0);
  // Landed: said plainly as well, for an iPhone that drops a settled animation's values on a later draw (Fold).
  const [rested, setRested] = useState(still);
  useEffect(() => {
    if (!still) shown.value = withTiming(1, { duration: ROW_MS, easing: EASE_OUT }, (done) => { 'worklet'; if (done) runOnJS(setRested)(true); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Reanimated.View style={[style, look, rested && WHOLE]}>{children}</Reanimated.View>;
}
const WHOLE = { opacity: 1 } as const;

/** The last list read for each account, so the box opens on it at once rather than filling in a beat later. */
const lastRead = new Map<string, Recent[]>();
/** Reads an account's recent searches ahead of the first tap on the box. */
export function useRecentsAhead(account: string | null) {
  useEffect(() => { if (account && !lastRead.has(account)) void readRecents(account).then((list) => { lastRead.set(account, list); }); }, [account]);
}

/**
 * Community's search (Jan 1, owner, of a search for "Jjk": "Has to be better", "And smoother"). One list on the page
 * itself, in one order (players, courts, places, CourtSide's own pages), each kind under a small label and only when it
 * has something: no boxes that change size with every letter, and no "No players named…" over what was found. Tapping the
 * box opens it on who and where you looked up last. Drawn only while the search is open.
 */
export function CommunitySearch({ text, near, courts }: {
  text: SearchText;
  /** Where distances are counted from (Community's own spot). */
  near: LatLng | null;
  /** The courts already loaded around you. */
  courts: Court[];
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, coaches, currentUserId, followingIds, followEdges, restComing } = useApp();
  const { findable, hidden } = useFindable();
  // The box keeps up with the finger; the list follows as soon as it can.
  const typed = useDeferredValue(useTyped(text));
  const search = typed.trim() ? typed : '';
  const handle = search.trim().startsWith('@');

  const [recents, setRecents] = useState<Recent[]>(() => (currentUserId ? lastRead.get(currentUserId) ?? [] : []));
  useEffect(() => {
    if (!currentUserId) return undefined;
    let on = true;
    // Search keeps the same list: read again each time the box opens.
    void readRecents(currentUserId).then((list) => { lastRead.set(currentUserId, list); if (on) setRecents(list); });
    return () => { on = false; };
  }, [currentUserId]);
  const save = useCallback((entry: Omit<Recent, 'at'>) => {
    if (!currentUserId) return;
    const next = withRecent(lastRead.get(currentUserId) ?? [], entry);
    lastRead.set(currentUserId, next);
    void writeRecents(currentUserId, next);
    // The rows keep their places under the finger that tapped one; the new order shows the next time it opens.
  }, [currentUserId]);

  const openPerson = (user: User) => { save({ kind: 'user', key: user.id, text: user.name }); router.push(`/user/${user.id}`); };
  const openFoundCourt = (c: { id: string; name: string; lat: number; lng: number }) => { save({ kind: 'court', key: c.id, text: c.name, lat: c.lat, lng: c.lng }); openCourt(c); };
  const openPlace = (p: FoundPlace) => { handPlace(p); router.push({ pathname: '/map', params: { place: '1' } }); };

  /* Players: by name or @handle only, never by where they live, and nothing here says where anyone is. */
  const findableUsers = useMemo(() => users.filter(findable), [users, findable]);
  const people = useMemo(() => {
    if (!search) return [];
    const found = matchPeople(parseQuery(search), { users: findableUsers, coaches, me: currentUserId, followingIds, followEdges, blocked: hidden }).filter((hit) => strongPerson(hit) && (hit.match > 2 || handle || plain(search).length >= INSIDE_HANDLE)).map((hit) => hit.user);
    // Nobody spelled that way: a slip allowed ("Micheal" finds Michael).
    if (found.length || plain(search).length < 4) return found;
    return findableUsers.filter((u) => fuzzyMatch(search.replace('@', ''), `${u.name} ${u.handle}`) !== null);
  }, [search, handle, findableUsers, coaches, currentUserId, followingIds, followEdges, hidden]);
  const [allPeople, setAllPeople] = useState(false);
  useEffect(() => { setAllPeople(false); }, [search]);
  const shownPeople = allPeople ? people : people.slice(0, PLAYERS_SHOWN);

  const pages = useAppPages(search);
  const foundCourts = useCourtSearch(handle ? '' : search, near, courts, COURTS_SHOWN, { typos: true });
  const placeSearch = usePlaceSearch(search, near, 8, { hold: true });
  const places = useMemo(() => {
    // A place that is one of the courts listed is already there, as the court.
    const names = new Set(foundCourts.map(({ c }) => plain(labelOf(c))));
    return tidyPlaces(search, placeSearch.places, near).filter((p) => !names.has(plain(p.title))).slice(0, PLACES_SHOWN);
  }, [search, placeSearch.places, foundCourts, near]);

  const words = useMemo(() => plain(search.replace(/^\s*@/, '')).split(' ').filter(Boolean), [search]);
  const nothing = !!search && !people.length && !pages.length && !foundCourts.length && !places.length;
  // Said only once the world has answered, and then kept for the next letter too, so it never blinks as you type on.
  const saidNothing = useRef(false);
  const empty = nothing && (!placeSearch.searching || saidNothing.current);
  useEffect(() => { saidNothing.current = empty; });

  const userById = byId(users);
  const shownRecents = recents.filter((r) => (r.kind === 'user' ? findable(userById.get(r.key)) : r.kind === 'court' && r.lat !== undefined && r.lng !== undefined)).slice(0, RECENTS_SHOWN);
  const few = shownRecents.length < FEW_RECENTS;
  const suggested = useSuggestedPlayers({ off: !few || !!search });
  const recentIds = new Set(shownRecents.map((r) => r.key));
  const shownSuggested = few ? suggested.filter((s) => !recentIds.has(s.user.id)).slice(0, SUGGESTED_SHOWN) : [];

  // Which list is up: what it has as it first shows comes in with it (PaneFade), and only later rows by themselves.
  const pane = search ? 'found' : 'before';
  const drawn = useRef('');
  const still = drawn.current !== pane;
  useEffect(() => { drawn.current = pane; });

  const label = (title: string) => <Arrive still={still}><Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.label}>{title}</Text></Arrive>;
  const row = (key: string, said: string, onPress: () => void, lead: React.ReactNode, body: React.ReactNode, first: boolean) => (
    <Arrive key={key} still={still}>
      <Pressable accessibilityRole="link" accessibilityLabel={said} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={styles.lead}>{lead}</View>
        <View style={[styles.body, !first && styles.line]}>
          <View style={styles.words}>{body}</View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </View>
      </Pressable>
    </Arrive>
  );
  const personRow = (user: User, first: boolean) => row(user.id, `${user.name}, @${user.handle}`, () => openPerson(user),
    <HoldFace nested onPress={() => openPerson(user)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={LEAD} ring={user.isCoach} /></HoldFace>,
    <>
      <View style={styles.top}>
        <View style={styles.shrink}><Highlighted text={user.name} words={words} style={styles.name} strong={styles.match} lines={1} wordStart /></View>
        <OfficialCheck userId={user.id} size={14} style={styles.check} />
        <LevelPill profile={user.profile} userId={user.id} small />
      </View>
      <Highlighted text={`@${user.handle}${user.isCoach ? ' · Coach' : ''}`} words={words} style={styles.meta} strong={styles.metaMatch} lines={1} wordStart={!handle && words.join('').length < INSIDE_HANDLE} />
    </>, first);
  const courtIcon = <CourtGlyph size={20} color={colors.textMuted} />;

  const before = (
    <>
      {shownRecents.length ? <View>{label('Recent')}{shownRecents.map((r, i) => {
        const user = r.kind === 'user' ? userById.get(r.key) : undefined;
        if (user) return personRow(user, i === 0);
        return row(r.key, `${r.text}, open the court`, () => openFoundCourt({ id: r.key, name: r.text, lat: r.lat!, lng: r.lng! }), courtIcon,
          <><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{r.text}</Text><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>Court</Text></>, i === 0);
      })}</View> : null}
      {shownSuggested.length ? <View>{label('Players to find')}{shownSuggested.map((s, i) => personRow(s.user, i === 0))}</View> : null}
    </>
  );
  const results = (
    <>
      {shownPeople.length ? (
        <View>
          {label('Players')}
          {shownPeople.map((user, i) => personRow(user, i === 0))}
          {people.length > shownPeople.length ? (
            <Pressable accessibilityRole="button" onPress={() => setAllPeople(true)} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.moreText}>{`Show all ${people.length} players`}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {foundCourts.length ? (
        <View>
          {label('Courts')}
          {foundCourts.map(({ c, miles }, i) => {
            const meta = [near ? formatMiles(miles) : null, c.count > 1 ? `${c.count} courts` : null, c.lit ? 'lights' : null].filter(Boolean).join(' · ');
            const surface = surfaceSaid(c.surface, c.count);
            return row(c.id, `${labelOf(c)}${meta ? `, ${meta}` : ''}${surface ? `, ${surface}` : ''}, open the court`, () => openFoundCourt({ id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng }), courtIcon,
              <>
                <Highlighted text={labelOf(c)} words={words} style={styles.name} strong={styles.match} lines={2} wordStart />
                <SurfaceLine surface={c.surface} rest={meta} style={styles.meta} />
              </>, i === 0);
          })}
        </View>
      ) : null}
      {places.length ? (
        <View>
          {label('Places')}
          {places.map((p, i) => row(p.id, `${p.title}${p.sub ? `, ${p.sub}` : ''}, see its courts on the map`, () => openPlace(p),
            <Ionicons name={p.kind === 'area' ? 'map-outline' : 'location-outline'} size={20} color={colors.textMuted} />,
            <>
              <Highlighted text={p.title} words={words} style={styles.name} strong={styles.match} lines={1} wordStart />
              {p.sub ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{p.sub}</Text> : null}
            </>, i === 0))}
        </View>
      ) : null}
      {/* Last, so a page that answers one letter and not the next ("par", then "park") never moves the courts. Nobody and nowhere found: it is first. */}
      {pages.length ? <View>{label('In the app')}<AppPageRows pages={pages} /></View> : null}
      {empty ? (restComing ? <StillComing /> : (
        <Arrive still={still} style={styles.empty}>
          <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.emptyTitle} numberOfLines={2}>{`Nothing for “${search.trim()}”`}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.emptyBody}>{placeSearch.failed ? 'Places can’t be searched right now. Players and courts still can.' : 'Looking for a friend? They may not be on CourtSide yet.'}</Text>
          {placeSearch.failed ? null : <Button label="Invite a friend" onPress={() => router.push('/share-app')} style={styles.emptyButton} />}
        </Arrive>
      )) : null}
    </>
  );

  return (
    <Reanimated.View entering={FadeIn.duration(200).easing(EASE_OUT)} exiting={FadeOut.duration(140)}>
      <PaneFade of={pane} style={styles.list}>{search ? results : before}</PaneFade>
    </Reanimated.View>
  );
}

/** A face, or the icon standing where one would: every row's words start on the same line. */
const LEAD = 44;

const styleDefinitions = StyleSheet.create({
  list: { gap: spacing.lg, paddingBottom: spacing.xl },
  label: { ...typography.smallStrong, color: colors.textMuted, paddingTop: spacing.xs, paddingBottom: 2 },
  // Edge to edge in the page's side room, so a press lights the whole row.
  row: { flexDirection: 'row', alignItems: 'stretch', marginHorizontal: -spacing.lg, paddingLeft: spacing.lg },
  pressed: { backgroundColor: colors.surfaceAlt },
  lead: { width: LEAD, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  body: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 64, paddingVertical: 10, paddingRight: spacing.lg },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
  check: { marginLeft: -4 },
  name: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text },
  match: { ...font('700'), color: colors.text },
  meta: { ...typography.small, color: colors.textMuted },
  metaMatch: { ...font('700') },
  more: { minHeight: 44, justifyContent: 'center', marginHorizontal: -spacing.lg, paddingLeft: spacing.lg + LEAD + spacing.md },
  moreText: { ...typography.smallStrong, color: colors.textMuted },
  empty: { alignItems: 'center', paddingTop: spacing.xl, gap: 6 },
  emptyTitle: { ...typography.heading, color: colors.text, textAlign: 'center' },
  emptyBody: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  emptyButton: { marginTop: spacing.md },
});
