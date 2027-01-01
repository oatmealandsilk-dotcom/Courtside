import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { HitStage, STAGE_INK, StageButton, youSeat } from '@/components/hits/HitStage';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { StillComing } from '@/components/StillComing';
import { audienceLine, hitPlayed, spotsFor } from '@/features/hits/audience';
import { clocksDiffer } from '@/features/hits/courtClock';
import { isAnytime } from '@/features/hits/anytime';
import { CLOCK, FORMAT_LABEL, hitWhen, levelText } from '@/features/hits/format';
import { groupBars, groupLine, groupWayIn } from '@/features/hits/groupHit';
import { isFlexibleHit, placeLabel } from '@/features/hits/flexible';
import { useHitFilter, withinWords } from '@/features/hits/hitFilter';
import type { ListedHit } from '@/features/hits/listed';
import { repeatWords } from '@/features/hits/repeat';
import { courtKind, needWords, seatsOf } from '@/features/hits/seats';
import { useFoundHits } from '@/features/hits/useFindHit';
import { useJoinHere } from '@/features/hits/useJoinHere';
import { notKnownAdult } from '@/features/players/age';
import { useLoadedSurface } from '@/features/players/courts';
import { formatMiles, formatSpotMiles } from '@/features/players/geo';
import { goBack, isChatOf, openOrReturn } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/** The panel's rounded top, over the court's foot. */
const LIP = 28;

/**
 * The hits near you, one court at a time (Dec 31, owner: "make ppl want to, don't make stuff look like a spreadsheet"): who is
 * on it, your spot open, when and where, and one button. Swipe, or the arrow, for the next. After the last, or with none:
 * say when you're free. The same hits, by the same rules, as Community's Open hits (useFoundHits).
 */
export default function HitsNear() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { currentUserId, users } = useApp();
  const { filter, read } = useHitFilter(currentUserId);
  const { hits, further, pending } = useFoundHits(filter);
  const arriving = useStillLoading();
  const loading = !read || pending || (arriving && (!currentUserId || !users.length));

  // Each keeps its place while you look through them: one you join would go to the front of the list and take the page with it.
  const kept = useRef<{ filter: typeof filter; ids: string[] }>({ filter, ids: [] });
  const pages = useMemo(() => {
    if (kept.current.filter !== filter) kept.current = { filter, ids: [] };
    const now = new Map(hits.map((x) => [x.hit.id, x]));
    const was = kept.current.ids.filter((id) => now.has(id));
    const ids = [...was, ...hits.map((x) => x.hit.id).filter((id) => !was.includes(id))];
    if (!loading) kept.current.ids = ids;
    return ids.map((id) => now.get(id)!);
  }, [hits, filter, loading]);

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [at, setAt] = useState(0);
  const row = useRef<ScrollView>(null);
  const count = pages.length + 1;
  const here = Math.min(at, count - 1);
  const go = (to: number, animated = true) => { row.current?.scrollTo({ x: to * size.w, animated }); };
  // Another filter: from the first again.
  useEffect(() => { setAt(0); row.current?.scrollTo({ x: 0, animated: false }); }, [filter]);
  // The page turned or was resized: the same hit stays in view.
  const place = useRef(0);
  place.current = here;
  // A hit that leaves the list (called off, over) takes its page with it: the one you were on stays in view. When it was that
  // one, the next slides in under your finger, so "I'm in" waits a moment (steady) and never joins one you didn't see.
  const inView = useRef<{ filter: typeof filter; id?: string }>({ filter });
  const moved = useRef(0);
  const steady = useRef(() => Date.now() - moved.current > 700).current;
  useLayoutEffect(() => {
    const was = inView.current.filter === filter ? inView.current.id : undefined;
    const to = was ? pages.findIndex((x) => x.hit.id === was) : -1;
    // On the last page, with a new one come in its place: the same wait.
    if (!was && inView.current.filter === filter && pages[place.current]) moved.current = Date.now();
    if (!was || to === place.current) return;
    moved.current = Date.now();
    if (to >= 0) { setAt(to); row.current?.scrollTo({ x: to * size.w, animated: false }); }
  }, [pages, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { inView.current = { filter, id: pages[here]?.hit.id }; }, [pages, filter, here]);
  useEffect(() => { if (size.w) row.current?.scrollTo({ x: place.current * size.w, animated: false }); }, [size.w]);

  const top = insets.top + 12;
  const [panelH, setPanelH] = useState(0);
  const foot = Math.max(180, size.h - (panelH || 242));
  // As tall as the tallest one seen, and they all are: the court doesn't change size from one hit to the next.
  const grow = (h: number) => setPanelH((was) => (Math.abs(was - h) > 1 && h > was ? h : was));

  return (
    <View style={styles.page}>
      <View {...(Platform.OS === 'web' ? ({ dataSet: { swipeIgnore: 'true' } } as object) : {})} style={styles.column} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); const h = Math.round(e.nativeEvent.layout.height); setSize((s) => (s.w === w && s.h === h ? s : { w, h })); }}>
        {loading || !size.w ? <View style={styles.loading}>{arriving ? <StillComing /> : <CourtSpinner size={32} />}</View> : (
          <ScrollView ref={row} horizontal pagingEnabled bounces={count > 1} showsHorizontalScrollIndicator={false} scrollEventThrottle={16} accessibilityLabel={`Hits near you, ${here + 1} of ${count}`}
            // On the first hit a swipe right has no hit to go to, so it leaves (owner, Dec 31: "swiping right should take you out").
            onScrollEndDrag={(e) => { if (Platform.OS === 'ios' && e.nativeEvent.contentOffset.x < -48) goBack('/find-hit'); }}
            onScroll={(e) => { const i = Math.max(0, Math.min(count - 1, Math.round(e.nativeEvent.contentOffset.x / size.w))); if (i !== at) { setAt(i); haptics.tick(); } }} style={StyleSheet.absoluteFill}>
            {pages.map((x, i) => (
              <View key={x.hit.id} aria-hidden={i !== here} accessibilityElementsHidden={i !== here} importantForAccessibility={i === here ? 'auto' : 'no-hide-descendants'} style={{ width: size.w, height: size.h, overflow: 'hidden' }}>
                {Math.abs(i - here) <= 1 ? <HitPage listed={x} width={size.w} height={size.h} top={top + 52} foot={foot} panelH={panelH} onPanel={grow} live={i === here} steady={steady} /> : null}
              </View>
            ))}
            <View aria-hidden={here !== pages.length} accessibilityElementsHidden={here !== pages.length} importantForAccessibility={here === pages.length ? 'auto' : 'no-hide-descendants'} style={{ width: size.w, height: size.h, overflow: 'hidden' }}>
              {here >= pages.length - 1 ? <LastPage none={!pages.length} miles={filter.miles} further={further.length} width={size.w} height={size.h} top={top + 52} foot={foot} panelH={panelH} onPanel={grow} /> : null}
            </View>
          </ScrollView>
        )}
        <View pointerEvents="box-none" style={[styles.top, { top }]}>
          <StageButton icon="chevron-back" label="Go back" onPress={() => goBack('/find-hit')} />
          <Pressable accessibilityRole="button" accessibilityLabel={`${withinWords(filter.miles)}. Filter hits`} hitSlop={6} onPress={() => router.push('/hit-filter')} style={({ pressed }) => [onPhoto.pill, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={onPhoto.pillText}>{`Within ${filter.miles} mi`}</Text>
            <Ionicons name="options-outline" size={16} color={STAGE_INK} />
          </Pressable>
        </View>
        {!loading && size.w && pages.length ? (
          <>
            {here > 0 ? <StageButton icon="chevron-back" label="The hit before" onPress={() => go(here - 1)} style={[styles.arrow, { left: 14, top: (top + 52 + foot) / 2 - 21 }]} /> : null}
            {here < count - 1 ? <StageButton icon="chevron-forward" label={here === pages.length - 1 ? 'None of these' : 'Next hit'} onPress={() => go(here + 1)} style={[styles.arrow, { right: 14, top: (top + 52 + foot) / 2 - 21 }]} /> : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

/** The white panel under a court. It says how tall it is, so every court ends where the tallest one's words begin. */
function Panel({ children, panelH, onPanel }: { children: React.ReactNode; panelH: number; onPanel: (h: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  return <View onLayout={(e) => onPanel(Math.round(e.nativeEvent.layout.height))} style={[styles.panel, { minHeight: panelH || undefined, paddingBottom: Math.max(insets.bottom, spacing.md) + 6 }]}>{children}</View>;
}

function HitPage({ listed: { hit, miles }, width, height, top, foot, panelH, onPanel, live, steady }: { listed: ListedHit; width: number; height: number; top: number; foot: number; panelH: number; onPanel: (h: number) => void; live: boolean; steady: () => boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId, currentUser, blockedIds, blockedMeIds, feedGroups, feedGroupsAsked, feedGroupsOn, freeTimesReady } = useApp();
  const { busy, join } = useJoinHere(hit);
  const people = byId(users);
  const author = people.get(hit.authorId);
  const surface = courtKind(useLoadedSurface(hit.place.flexible ? undefined : hit.place.id));
  const { far, near } = seatsOf(hit, people, currentUserId, [...blockedIds, ...blockedMeIds]);
  const inIt = !!currentUserId && hit.joinedIds.includes(currentUserId);
  const barred = groupBars(hit, currentUserId, feedGroups);
  const wayIn = barred ? groupWayIn(hit, feedGroupsOn ? feedGroupsAsked : null) : null;
  const closed = spotsFor(hit, currentUserId) === 0 || hitPlayed(hit);
  const scale = author?.profile.skillSystem;
  const away = miles === undefined ? null : `${isFlexibleHit(hit) ? formatSpotMiles(miles, true) : formatMiles(miles)} away`;
  const facts = [hit.title || hit.format === 'hit' ? FORMAT_LABEL[hit.format] : null, levelText(hit, scale === 'NTRP' ? undefined : scale).replace('–', ' to '), hit.repeats ? repeatWords(hit.repeats) : null].filter(Boolean).join(' · ');
  const limits = [groupLine(hit), audienceLine(hit, currentUserId, !!currentUser && notKnownAdult(currentUser))].filter((w): w is string => !!w);
  const when = `${hitWhen(hit.startsAt).replace(CLOCK, ' at $1')}${!isAnytime(hit.startsAt) && clocksDiffer(hit) ? ' your time' : ''}`;
  const chat = hit.conversationId;
  const open = () => router.push(`/hit-request/${hit.id}`);
  return (
    <>
      <HitStage surface={surface} width={width} height={foot + LIP} top={top} foot={foot} far={far} near={near} still={!live} />
      <Panel panelH={panelH} onPanel={onPanel}>
        <Pressable accessibilityRole="link" accessibilityHint="Opens the hit" onPress={open} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title} numberOfLines={2}>{needWords(hit, author?.name.split(' ')[0], currentUserId)}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when}>{when}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line} numberOfLines={2}>{[placeLabel(hit.place), away].filter(Boolean).join(', ')}</Text>
          <View style={styles.factsRow}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, styles.facts]} numberOfLines={2}>{facts}</Text><Ionicons name="chevron-forward" size={15} color={colors.textFaint} /></View>
          {limits.map((w) => <Text key={w} maxFontSizeMultiplier={TextScale.CARD} style={styles.limit}>{w}</Text>)}
        </Pressable>
        <View style={styles.button}>
          {inIt ? <InkButton tone="brand" label={chat ? 'Open the chat' : 'See the hit'} onPress={() => { if (chat) openOrReturn(`/messages/${chat}`, isChatOf(chat)); else open(); }} />
            : barred ? <InkButton tone="brand" label={wayIn ? wayIn.label : 'See the hit'} onPress={() => { if (wayIn) router.push(wayIn.href); else open(); }} />
              : closed ? <InkButton label="See the hit" tone="quiet" onPress={open} />
                : <InkButton tone="brand" label="I’m in" loading={busy} onPress={() => { if (!steady()) return; haptics.commit(); void join(); }} />}
        </View>
        {/* In: the same place under the button, so it doesn't move as you join. */}
        {inIt ? (chat ? <TextAction small tone="brand" label="See the hit" onPress={open} style={styles.second} /> : null)
          : freeTimesReady ? <TextAction small tone="brand" label="Not free then?" accessibilityLabel="Not free then? Say when you’re free" onPress={() => router.push('/free-times')} style={styles.second} /> : null}
      </Panel>
    </>
  );
}

/** After the last one, or with none up: you on a court of your own, and the ways on. */
function LastPage({ none, miles, further, width, height, top, foot, panelH, onPanel }: { none: boolean; miles: HitMiles; further: number; width: number; height: number; top: number; foot: number; panelH: number; onPanel: (h: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, freeTimesReady } = useApp();
  const free = { label: 'Say when I’m free', go: () => router.push('/free-times') };
  const schedule = { label: 'Schedule a hit', go: () => router.push('/hit-request/new') };
  const [first, second] = freeTimesReady ? [free, schedule] : [schedule, null];
  return (
    <>
      <HitStage surface="grass" width={width} height={foot + LIP} top={top} foot={foot} far={[{ kind: 'open' }]} near={[youSeat(currentUser)]} still />
      <Panel panelH={panelH} onPanel={onPanel}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{none ? 'No hits near you yet' : 'None of those?'}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{further ? `${further} more ${further === 1 ? 'is' : 'are'} farther than ${miles} miles. ` : none ? '' : 'That’s everyone for now. '}{freeTimesReady ? 'Say when you like to play and let the hits come to you.' : 'Put one up and players near you can join.'}</Text>
        <View style={styles.button}><InkButton tone="brand" label={first.label} onPress={first.go} /></View>
        {second ? <TextAction small tone="brand" label={second.label} onPress={second.go} style={styles.second} /> : null}
      </Panel>
    </>
  );
}
type HitMiles = ReturnType<typeof useHitFilter>['filter']['miles'];

// On the photo, the same in every theme: never recoloured with the page.
const onPhoto = StyleSheet.create({
  pill: { height: 42, borderRadius: 21, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#FFFFFF' },
  pillText: { ...font('600'), fontSize: 14, letterSpacing: -0.1, color: STAGE_INK },
});
const styleDefinitions = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 520, overflow: 'hidden' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  arrow: { position: 'absolute' },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: corner(LIP), borderTopRightRadius: corner(LIP), backgroundColor: colors.bg, paddingHorizontal: 22, paddingTop: 22 },
  title: { ...font('600'), fontSize: 26, lineHeight: 31, letterSpacing: -0.8, color: colors.text },
  when: { ...typography.bodyStrong, ...font('600'), fontSize: 16, lineHeight: 22, color: colors.text, marginTop: 6 },
  line: { ...typography.body, fontSize: 15, lineHeight: 21, color: colors.textMuted, marginTop: 1 },
  factsRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  facts: { flexShrink: 1 },
  limit: { ...typography.small, ...font('500'), color: colors.text, marginTop: 4 },
  button: { marginTop: 'auto', paddingTop: spacing.lg },
  second: { alignSelf: 'center', marginTop: 4 },
});
