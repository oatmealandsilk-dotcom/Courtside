import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSharedValue } from 'react-native-reanimated';
import { Redirect, router } from 'expo-router';

import { Press } from '@/components/Press';
import { StillComing } from '@/components/StillComing';
import type { HitRequest, ID } from '@/data/types';
import { MEMORIES_ON, NEXT_HIT_FIRST, setFirstDaySays, type DayOneAnswer } from '@/features/dayOne/dayOne';
import { DayOnePage } from '@/features/dayOne/DayOnePage';
import { HitsPath, JoinedHit } from '@/features/dayOne/HitsPath';
import { MemoriesPath } from '@/features/dayOne/MemoriesPath';
import { NearPage, NextHitScene } from '@/features/dayOne/NextHit';
import { PeoplePath } from '@/features/dayOne/PeoplePath';
import { SlideOver, SlideUnder } from '@/features/dayOne/SlideOver';
import { TalkPath } from '@/features/dayOne/TalkPath';
import { START_HREF, goToStart } from '@/features/navigation/startTab';
import { forced } from '@/features/noBoxes/demoForce';
import * as haptics from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useIsFocused } from '@/lib/useIsFocused';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The four answers, each on one of Robert's own photos (Dec 29, owner's pick: "A: photos"). */
type Path = 'hits' | 'people' | 'talk' | 'memories';
type Tile<K> = { key: K; label: string; photo: number; /** The same two, for a tile across the whole row: both whole. */ wide?: number };
const ANSWERS: Tile<Path>[] = [
  { key: 'hits', label: 'Find someone to hit with', photo: require('../assets/day-one/hits.webp') },
  { key: 'people', label: 'Meet tennis people', photo: require('../assets/day-one/people.webp'), wide: require('../assets/day-one/people-wide.webp') },
  { key: 'talk', label: 'Get tips and talk tennis', photo: require('../assets/day-one/talk.webp') },
  { key: 'memories', label: 'Keep my tennis memories', photo: require('../assets/day-one/memories.webp') },
];

/** With no hit yet (NEXT_HIT_FIRST): asking and posting first, on the same photos. */
const NO_HIT: Tile<'ask' | 'post' | 'people' | 'memories'>[] = [
  { key: 'ask', label: 'Ask a question', photo: ANSWERS[2].photo },
  { key: 'post', label: 'Make my first post', photo: ANSWERS[3].photo },
  { key: 'people', label: 'Meet tennis people', photo: ANSWERS[1].photo, wide: ANSWERS[1].wide },
  { key: 'memories', label: 'Keep my tennis memories', photo: ANSWERS[0].photo },
];
const shown = <K extends string>(tiles: Tile<K>[]) => (MEMORIES_ON ? tiles : tiles.filter((t) => t.key !== 'memories'));

/**
 * "What brings you to CourtSide?": one question, once, right after the tutorial (features/dayOne). One tap answers it and
 * opens that answer's one thing to do; Back comes back here. "Just looking around" goes to the map.
 */
export default function DayOne() {
  const { currentUserId } = useApp();
  const loading = useStillLoading();
  if (loading) return <Waiting />;
  if (!currentUserId) return <Redirect href={START_HREF} />;
  return NEXT_HIT_FIRST ? <NextHitFirst me={currentUserId} /> : <Question />;
}

function Waiting() {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={styles.wait}><StillComing /></View>;
}

// This page closes first, onto the map; what was asked for then opens over it, so Back from there lands in the app.
const done = (go?: () => void) => { goToStart(); if (go) setTimeout(go, 60); };

/** A hit of theirs still to come, posted or joined, soonest first. */
const coming = (hits: HitRequest[], mine: (h: HitRequest) => boolean) => hits.filter((h) => !h.cancelled && Date.parse(h.startsAt) > Date.now() && mine(h)).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];

// (The demo's players have hits already; there the page starts as it does for someone new, unless asked not to.)
const ALREADY = isSupabaseConfigured || forced('day-one-in');

/**
 * The next hit first (NEXT_HIT_FIRST): the +, then who it is with, then it is planned; or "No hit yet?" with four other
 * things to start with. Someone who came by a friend's hit link is in that hit already, and is only shown it.
 */
function NextHitFirst({ me }: { me: ID }) {
  const { hitRequests, questions, posts, actions } = useApp();
  const focused = useIsFocused();
  const styles = useThemedStyles(styleDefinitions);
  // How far off the page over the court is, and the one over that: 1 is out of sight.
  const first = useSharedValue(1);
  const next = useSharedValue(1);
  const [stage, setStage] = useState<'plus' | 'who' | 'near' | 'planned' | 'none'>('plus');
  const [linked, setLinked] = useState(false);
  const [path, setPath] = useState<'people' | 'memories' | null>(null);
  // Read as they come in, until something is tapped: a join from a friend's link, or the hits themselves, may land after this page.
  const [touched, setTouched] = useState(false);
  const watching = ALREADY && !touched;
  const joinedFirst = watching ? coming(hitRequests, (h) => h.joinedIds.includes(me)) : undefined;
  const postedFirst = watching ? coming(hitRequests, (h) => h.authorId === me) : undefined;
  const [mineId, setMineId] = useState<ID | null>(null);
  const mine = hitRequests.find((h) => h.id === mineId && !h.cancelled);
  // This page says itself that the hit is up: the note that says so elsewhere would lie over its title.
  useEffect(() => { setFirstDaySays(true); return () => setFirstDaySays(false); }, []);
  // What was already there when the + was tapped: whatever is new once this page is back is what they did.
  const before = useRef<Set<ID> | null>(null);
  const covered = useRef(false);
  const own = () => [...hitRequests, ...questions, ...posts].filter((x) => x.authorId === me).map((x) => x.id);
  useEffect(() => {
    if (!before.current) return;
    if (!focused) { covered.current = true; return; }
    if (!covered.current) return;
    const had = before.current;
    const hit = hitRequests.find((h) => h.authorId === me && !h.cancelled && !had.has(h.id));
    if (hit) {
      before.current = null;
      setMineId(hit.id);
      setStage(hit.invitedIds?.length || hit.forGroup ? 'planned' : 'who');
    } else if (own().some((id) => !had.has(id))) {
      // A post or a question instead: their first day has its thing done.
      before.current = null;
      done();
    } else setStage('none');
  }, [focused, hitRequests, questions, posts]); // eslint-disable-line react-hooks/exhaustive-deps

  const plus = (straight: boolean, ask?: ID[]) => {
    actions.noteDayOne('hits');
    setTouched(true);
    before.current = new Set(own());
    covered.current = false;
    router.push(ask?.length ? { pathname: '/hit-request/new', params: { ask: ask.join(','), audience: 'save_spot' } } : straight ? '/hit-request/new' : { pathname: '/compose', params: { first: 'hit' } });
  };
  const go = (to: typeof stage) => { before.current = null; setTouched(true); setStage(to); };
  if (joinedFirst) return <JoinedHit hit={joinedFirst} onDone={done} />;
  // One court for all of it, so whoever is asked lands on the same one: only the words under it change. The rest slides over it.
  const hit = postedFirst ?? mine;
  const second = !postedFirst && (stage === 'none' || stage === 'near');
  return (
    <View style={styles.all}>
      <SlideUnder x={first} away={second}>
        <NextHitScene
          stage={postedFirst ? 'planned' : hit && (stage === 'who' || stage === 'planned' || stage === 'near') ? (stage === 'near' ? 'who' : stage) : 'plus'} hit={hit} linked={linked} covered={!focused} away={second}
          onPlus={plus} onAdding={() => setTouched(true)} onNear={() => { actions.noteDayOne('hits'); go('near'); }} onNotYet={() => go('none')}
          onSent={(by) => { if (by === 'link') setLinked(true); go('planned'); }} onNobody={() => go('near')} onLater={() => go('planned')}
          onMore={() => { if (hit) setMineId(hit.id); go('who'); }} onDone={done}
        />
      </SlideUnder>
      <SlideOver open={second} x={first}>
        {stage === 'near' ? <NearPage mine={mine} onBack={() => go(mine ? 'who' : 'plus')} onDone={done} onNext={() => go(mine ? 'planned' : 'none')} /> : (
          <SlideUnder x={next} away={!!path}>
            <Tiles
              step="no-hit" title="No hit yet? Start here" lead="Tap one to start. Your next hit can wait." tiles={shown(NO_HIT)} onBack={path ? undefined : () => go('plus')}
              onPick={(key) => {
                before.current = null;
                actions.noteDayOne(key);
                if (key === 'ask') done(() => router.push('/ask'));
                else if (key === 'post') done(() => router.push('/compose'));
                else setPath(key);
              }}
            />
          </SlideUnder>
        )}
      </SlideOver>
      <SlideOver open={second && !!path} x={next}>
        {path === 'memories' ? <MemoriesPath onBack={() => setPath(null)} onDone={done} /> : <PeoplePath onBack={() => setPath(null)} onDone={done} />}
      </SlideOver>
    </View>
  );
}

function Question() {
  const { actions } = useApp();
  const [answer, setAnswer] = useState<Path | null>(null);
  const back = () => setAnswer(null);
  if (answer === 'hits') return <HitsPath onBack={back} onDone={done} />;
  if (answer === 'people') return <PeoplePath onBack={back} onDone={done} />;
  if (answer === 'talk') return <TalkPath onBack={back} onDone={done} />;
  if (answer === 'memories') return <MemoriesPath onBack={back} onDone={done} />;
  return <Tiles step="question" title="What brings you to CourtSide?" lead="Pick one. You can do the rest any time." tiles={shown(ANSWERS)} onPick={(key) => { actions.noteDayOne(key); setAnswer(key); }} />;
}

/** One question, four answers on photos, and a quiet way past. */
function Tiles<K extends DayOneAnswer>({ step, title, lead, tiles, onPick, onBack }: { step: string; title: string; lead: string; tiles: Tile<K>[]; onPick: (key: K) => void; onBack?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const tile = ({ key, label, photo, wide }: Tile<K>, i: number, row: Tile<K>[]) => (
    <Press key={key} dip accessibilityRole="button" accessibilityLabel={label} onPress={() => { haptics.tap(); onPick(key); }} style={styles.tile}>
      <Image source={row.length === 1 ? wide ?? photo : photo} style={[styles.photo, row.length === 1 && styles.wide]} contentFit="cover" />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{label}</Text>
    </Press>
  );
  return (
    <DayOnePage step={step} title={title} lead={lead} onBack={onBack} quiet={{ label: 'Just looking around', onPress: () => { actions.noteDayOne('look'); done(); } }}>
      <View style={styles.grid}>
        <View style={styles.pair}>{tiles.slice(0, 2).map(tile)}</View>
        <View style={styles.pair}>{tiles.slice(2).map(tile)}</View>
      </View>
    </DayOnePage>
  );
}

const styleDefinitions = StyleSheet.create({
  all: { flex: 1, overflow: 'hidden', backgroundColor: colors.bg },
  wait: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' },
  grid: { gap: spacing.xl },
  pair: { flexDirection: 'row', gap: 14 },
  tile: { flex: 1, minWidth: 0, gap: 9 },
  photo: { width: '100%', aspectRatio: 0.922, borderRadius: corner(14), backgroundColor: colors.surfaceAlt },
  /** The last of three, across the whole row, in its photo's own shape so nobody in it is cut (owner, Dec 31). */
  wide: { aspectRatio: 2 },
  label: { ...typography.bodyStrong, color: colors.text },
});
