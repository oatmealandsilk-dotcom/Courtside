import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Press } from '@/components/Press';
import { TextBox } from '@/components/ui/TextBox';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtGlyph } from '@/components/map/CourtGlyph';
import { CourtSpinner } from '@/components/CourtSpinner';
import { DragSheet } from '@/components/DragSheet';
import { SheetTitle } from '@/components/sheet/SheetForm';
import { EmptyState } from '@/components/ui';
import { labelOf, score } from '@/features/places/courtName';
import { useCourtSearch } from '@/features/places/useCourtSearch';
import { groupName, isGroupChat, othersIn } from '@/features/messages/groups';
import { courtRows, fetchCourts, type Court } from '@/features/players/courts';
import { formatMiles } from '@/features/players/geo';
import { plain } from '@/features/search/words';
import { homeFor, homeIsStandIn, nearCityWords } from '@/features/players/positions';
import { useNoHomeLine } from '@/features/players/useNoHomeLine';
import { useMyCity } from '@/features/players/useMyCity';
import { goBack } from '@/lib/goBack';
import { useDragDismiss } from '@/lib/dragDismiss';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { inputCorner } from '@/theme/look';

/** Dec 22 polish: the 17-point clear mark reaches the full 44 points up and down (and out to the pill's edge), less into the words. */
const CLEAR_REACH = { top: 14, bottom: 14, left: 8, right: 14 } as const;

/**
 * Send a court in a chat: a sheet that rises over the chat (the chat stays
 * where it was underneath, so nothing in it moves), with the public courts
 * near you, nearest first (one row per park), and a search box that also
 * finds parks further away by name. Tap one and it goes into the chat as a
 * card with a little map, which opens the court's page, so everyone knows
 * where to meet; the sheet slides away as it lands. Opened with no chat (its
 * address), the court tapped goes on to Send to, which asks who gets it.
 */
export default function PickCourt() {
  // A finger's drag on the list puts the keyboard away (in a browser, not the list's own jump back to the top as you type).
  const dragDismiss = useDragDismiss();
  const styles = useThemedStyles(styleDefinitions);
  // `reply`: the message being answered in the chat when the court was picked; the court goes as its answer.
  const { conversation, reply } = useLocalSearchParams<{ conversation?: string; reply?: string }>();
  const { currentUser, currentUserId, conversations, users, detectedCoords, actions } = useApp();
  // A typed town ("Cary, NC") is looked up first, as the map does, so the courts are never another city's in the same state.
  const { town, pending: townPending } = useMyCity(currentUser);
  const home = useMemo(() => (currentUser && !(townPending && !detectedCoords) ? homeFor(currentUser, detectedCoords, town) : null), [currentUser, detectedCoords, town, townPending]);
  // Where the courts are listed and measured from: never a stand-in for a town that isn't known (homeIsStandIn). The sheet says
  // so instead, and a search finds courts by name anywhere.
  const standIn = !!currentUser && homeIsStandIn(currentUser, detectedCoords, town);
  const from = standIn ? null : home;
  const lost = useNoHomeLine(currentUser, !!home && standIn);
  const [courts, setCourts] = useState<Court[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [query, setQuery] = useState('');
  const [closeSignal, setCloseSignal] = useState(0);
  // (The sheet takes the keyboard down with it as it goes, so the chat it uncovers is already at rest.)
  const close = () => setCloseSignal((n) => n + 1);
  const sent = useRef(false);
  // Where the sheet makes way for, with no chat to send to.
  const sendTo = useRef<Href | null>(null);
  useEffect(() => {
    if (!from) return;
    let on = true;
    fetchCourts(from).then((list) => { if (on) { setFailed(false); setCourts(list); } }).catch(() => { if (on) { setFailed(true); setCourts([]); } });
    return () => { on = false; };
  }, [from, tries]);
  // The search by name got no answer: said, never "No courts by that name" (sweep Dec 30).
  const [searchFailed, setSearchFailed] = useState(false);
  const again = () => { setFailed(false); setSearchFailed(false); setWaited(''); setCourts(null); setTries((n) => n + 1); };
  const term = plain(query);
  const nearby = useMemo(() => courtRows(lost ? [] : courts ?? [], home), [courts, home, lost]);
  // Two letters on, the courts loaded here and, a beat later, matching parks further away.
  const searched = useCourtSearch(query, home, lost ? undefined : courts ?? undefined, 40, { anywhere: !!lost, tries, onFailed: setSearchFailed });
  // By name anywhere, with nothing on the phone to go by: the spinner while the answer is on its way (a second and a half at most), never "No courts" first.
  const [waited, setWaited] = useState('');
  useEffect(() => { if (!lost) return undefined; const t = setTimeout(() => setWaited(term), 1500); return () => clearTimeout(t); }, [lost, term, tries]);
  const list = !term ? nearby
    : term.replace(/\s/g, '').length < 2 ? nearby.filter(({ c }) => score(labelOf(c), [term]) !== null)
      : searched;
  // Who it is going to, under the title: the group's name, or the person's first name.
  const chat = conversations.find((c) => c.id === conversation);
  const to = !chat ? undefined
    : isGroupChat(chat) ? groupName(chat, users, currentUserId)
      : othersIn(chat, users, currentUserId)[0]?.name.split(' ')[0];
  const send = (c: Court) => {
    if (sent.current) return;
    sent.current = true;
    if (!conversation) {
      sendTo.current = { pathname: '/share', params: { kind: 'court', id: c.id, name: labelOf(c), lat: String(c.lat), lng: String(c.lng) } };
      close();
      return;
    }
    // The name as the map knows it, its id (so the card opens this court's
    // page) and how many courts stand there; the distance would be from
    // here, which means nothing to whoever reads it.
    actions.sendCourt(conversation, { id: c.id, name: labelOf(c), lat: c.lat, lng: c.lng, count: c.count > 0 ? c.count : undefined }, reply || undefined);
    close();
  };
  return (
    <DragSheet
      fitContent
      closeSignal={closeSignal}
      peekFraction={0.7}
      onDismissed={() => { if (sendTo.current) router.replace(sendTo.current); else goBack(conversation ? `/messages/${conversation}` : '/messages'); }}
      header={<SheetTitle title="Send a court" line={to ? `To ${to}` : 'Where to meet'} onClose={close} />}
    >
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={colors.textFaint} />
          <TextBox
            value={query}
            onChangeText={setQuery}
            placeholder="Search courts and parks"
            placeholderTextColor={colors.textFaint}
            style={styles.searchInput}
            accessibilityLabel="Search courts"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query ? (
            <Press accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={CLEAR_REACH} onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={17} color={colors.textFaint} />
            </Press>
          ) : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" {...dragDismiss}>
        {lost && term.replace(/\s/g, '').length < 2 ? (
          <EmptyState icon="location-outline" title="Where do you play?" body={lost} />
        ) : (lost ? !list.length && waited !== term && !searchFailed : courts === null) ? (
          <View style={styles.loading}><CourtSpinner size={28} /></View>
        ) : (failed || (searchFailed && !!term)) && !list.length ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn’t find courts" body="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />
        ) : list.length === 0 ? (
          <EmptyState icon="location-outline" title={term ? 'No courts by that name' : 'No courts found nearby'} body={term ? 'Try another word.' : 'Turn on Location in Settings for courts right where you are.'} />
        ) : (
          <>
            <Text style={styles.section}>{term ? 'Courts' : 'Nearby'}</Text>
            {list.slice(0, 40).map(({ c, miles }) => {
              const meta = [from ? formatMiles(miles) : nearCityWords(c), c.count > 1 ? `${c.count} courts` : null, c.lit ? 'Lights' : null].filter(Boolean).join(' · ');
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Send ${labelOf(c)}${meta ? `, ${meta}` : ''}`}
                  onPress={() => send(c)}
                  style={(state) => [styles.row, ((state as { hovered?: boolean }).hovered || state.pressed) && styles.rowOn]}
                >
                  <View style={styles.badge}><CourtGlyph size={14} color={colors.text} /></View>
                  <View style={styles.words}>
                    <Text style={styles.name} numberOfLines={1}>{labelOf(c)}</Text>
                    {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
                  </View>
                  <View style={styles.sendPill}>
                    <Text style={styles.sendText}>Send</Text>
                  </View>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  searchRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 42, paddingHorizontal: 14,
    borderRadius: inputCorner(radius.pill), backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  // Sized by its padding inside a row with no fixed height (a fixed one drew the words low and cut off on an iPhone).
  searchInput: { flex: 1, minWidth: 0, ...typography.body, fontSize: 16, color: colors.text, minHeight: 40, paddingVertical: 8, outlineStyle: 'none' } as object,
  body: { paddingHorizontal: spacing.sm, paddingBottom: spacing.xxl },
  loading: { paddingVertical: 48, alignItems: 'center' },
  section: { ...typography.smallStrong, color: colors.textMuted, paddingHorizontal: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  // Rows like New message's list: a mark, two lines, a soft highlight under a finger or the mouse.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  rowOn: { backgroundColor: colors.surface },
  // The court's mark, quiet: a green disc down every row outshouted the names (Dec 29 sweep).
  badge: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...typography.body, ...font('600'), color: colors.text },
  meta: { ...typography.small, color: colors.textMuted },
  sendPill: { minHeight: buttonShape.smallHeight, justifyContent: 'center', paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt },
  sendText: { ...typography.smallStrong, color: colors.text },
});
