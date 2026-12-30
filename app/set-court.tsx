import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { CourtSearch, type ChosenPlace, type CourtsState } from '@/components/CourtSearch';
import { DragSheet } from '@/components/DragSheet';
import { Fine, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { isFlexibleHit } from '@/features/hits/flexible';
import { hitWhenHere } from '@/features/hits/courtClock';
import { FORMAT_LABEL } from '@/features/hits/format';
import { popUp } from '@/features/notifications/whereTo';
import { fetchCourts, isClosedCourt, type Court } from '@/features/players/courts';
import { homeFor, homeIsStandIn } from '@/features/players/positions';
import { useNoHomeLine } from '@/features/players/useNoHomeLine';
import { useMyCity } from '@/features/players/useMyCity';
import { goBack } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { StillComing } from '@/components/StillComing';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';

/**
 * "Set court" on your own flexible hit (Oct 25, the owner: "Flexible is good
 * add set court button"). The same court picker as Looking for a hit (its
 * Where, CourtSearch), without Flexible: pick a court, press Set court, and
 * the hit is a normal hit at that court, on the map and the court's page like
 * any other. Its chat, still called "Hit · Court flexible …", is called after
 * the court (actions.setHitCourt, migration 188).
 *
 * Only for the hit's poster, while it is flexible and on: opened for any
 * other hit (an old link), it closes again.
 */
export default function SetCourt() {
  const styles = useThemedStyles(styleDefinitions);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { currentUser, detectedCoords, hitRequests, actions } = useApp();
  const hit = hitRequests.find((h) => h.id === id);
  const yours = !!hit && !!currentUser && hit.authorId === currentUser.id && !hit.cancelled && isFlexibleHit(hit);
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  // The courts around you, as the hit sheet finds them: your town looked up first, members-only and private courts left out.
  const { town, pending: townPending } = useMyCity(currentUser);
  const home = useMemo(() => (currentUser && !(townPending && !detectedCoords) ? homeFor(currentUser, detectedCoords, town) : null), [currentUser, detectedCoords, town, townPending]);
  // Where the courts are listed from: never a stand-in for a town that isn't known (homeIsStandIn). The picker says so instead.
  const standIn = !!currentUser && homeIsStandIn(currentUser, detectedCoords, town);
  const from = standIn ? null : home;
  const lost = useNoHomeLine(currentUser, !!home && standIn);
  const [courts, setCourts] = useState<Court[]>([]);
  // So an empty Where says why: still on their way, or couldn't load.
  const [courtsState, setCourtsState] = useState<CourtsState>('loading');
  useEffect(() => {
    if (!from) { setCourts((had) => (had.length ? [] : had)); setCourtsState('loading'); return undefined; }
    let on = true;
    fetchCourts(from).then((list) => { if (on) { setCourts(list.filter((c) => !isClosedCourt(c))); setCourtsState('ready'); } }).catch(() => { if (on) { setCourts([]); setCourtsState('failed'); } });
    return () => { on = false; };
  }, [from]);
  const [place, setPlace] = useState<ChosenPlace | null>(null);
  const [typed, setTyped] = useState('');
  // Set: the note once the sheet has gone, and the server has said yes.
  const set = useRef<ChosenPlace | null>(null);
  const saved = useRef<Promise<boolean> | null>(null);
  // Not yours, or no longer flexible (set elsewhere, called off): nothing to do here. Opened from a
  // link before the hits have come in (a reload), it waits for them rather than closing at once.
  const listed = hitRequests.length > 0;
  const coming = useStillLoading();
  useEffect(() => { if (!coming && (hit || listed) && !yours && !set.current) close(); }, [yours, listed, coming]); // eslint-disable-line react-hooks/exhaustive-deps

  // The hit shows its court at once, so the sheet goes at once too; one that didn't go through is flexible again, and
  // the action's own note says so (setHitCourt).
  const save = () => {
    if (!hit || !place || set.current) return;
    // The picker stays as it is while the sheet goes (the hit is no longer flexible underneath it).
    set.current = place;
    saved.current = actions.setHitCourt(hit.id, place).catch(() => false);
    close();
  };
  const done = () => {
    // Back to the page under it; opened first (a reload, a link), to the Players page.
    goBack('/discuss');
    const at = set.current;
    if (!at) return;
    void saved.current?.then((ok) => {
      if (ok) showToast({
        title: 'Court set',
        body: at.lat !== undefined ? 'Your hit is on the map now.' : `Your hit is at ${at.name}.`,
        icon: 'checkmark-circle-outline',
        href: hit ? popUp.hitUp(hit.id) : undefined,
      });
    });
  };
  const open = yours || !!set.current;
  const summary = hit ? `${FORMAT_LABEL[hit.format]} · ${hitWhenHere(hit)}` : undefined;
  const fine = !place ? 'Pick one, and it’s a hit at that court.'
    : place.lat === undefined ? 'A place you typed has no pin on the map.'
      : hit?.conversationId ? 'It goes on the map, and the chat is named after it.' : 'It goes on the map and the court’s page.';

  return (
    <DragSheet closeSignal={closeSignal} onDismissed={done} peekFraction={0.86} slideOpen
      header={<SheetTitle title="Set the court" line={summary} onClose={close} />}>
      <View style={styles.body}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Section strong title="Where">
            {open ? <CourtSearch home={home} lost={lost} nearby={courts} nearbyState={courtsState} chosen={place} onChoose={setPlace} typed={typed} onType={(t) => { setTyped(t); setPlace(null); }} /> : hit ? <Text style={styles.gone}>This hit already has a court.</Text> : coming ? <StillComing /> : <Text style={styles.gone}>This hit is over.</Text>}
          </Section>
        </ScrollView>
        <View style={styles.footer}>
          <Submit label="Set court" onPress={save} disabled={!open || !place} waiting="Choose a court" />
          <Fine>{fine}</Fine>
        </View>
      </View>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  form: { ...formBody, gap: spacing.xl, paddingBottom: spacing.xl },
  gone: { ...typography.body, color: colors.textMuted },
  // As Looking for a hit's: the button stays in reach at the foot, with what it will do said under it.
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
});
