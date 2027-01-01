import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Field } from '@/components/ui';
import { AskInput } from '@/features/onboarding/ask/AskBits';
import { PLACES, searchPlaces } from '@/data/locations';
import { finishTown, searchCitiesRemote, type CityHit } from '@/features/places/search';
import { plain } from '@/features/search/words';
import { useApp } from '@/store/AppContext';
import { currentKeyboardHeight, useRevealOnFocus } from '@/lib/keyboardScroll';
import { colors, radius, spacing, typography, font } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * A city box that offers places as you type — the built-in list at once,
 * then any town in the world a beat later — and, when Location is on in
 * Settings, a one-tap "use where I am". Picking a place hands back where
 * it is too (the town's centre, never the phone's own spot), so the map can
 * put this person in their own town.
 */
/** How many leading letters of a place the typed text already covers. */
const matchLength = (name: string, typed: string) => {
  const t = plain(typed);
  return t && plain(name).startsWith(t) ? t.length : 0;
};

type At = { lat: number; lng: number };
/** The most places offered at once. */
const MOST = 6;

/**
 * The places under the box. On a phone, no taller than `cap` (the room between
 * the box and the keyboard): any that do not fit scroll inside it, so the page
 * never has to push the box out of sight to show them all. The website draws
 * them as before.
 */
function PlacesList({ cap, children }: { cap?: number; children: React.ReactNode }) {
  const [tall, setTall] = useState(0);
  if (Platform.OS === 'web') return <>{children}</>;
  const scrolls = cap != null && tall > cap + 0.5;
  return (
    <ScrollView
      style={cap != null ? { maxHeight: cap } : undefined}
      scrollEnabled={scrolls}
      showsVerticalScrollIndicator={scrolls}
      alwaysBounceVertical={false}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={(_w, h) => setTall(h)}
    >
      {children}
    </ScrollView>
  );
}
export function LocationField({ value, onChange, onSettle, onOpen, row: inRow = false, big = false, openAtOnce = false }: {
  value: string;
  onChange: (next: string, at: At | null) => void;
  /** The town is settled: the box was left, or "Use my location" was tapped (sign-up's live card shows a town only then). */
  onSettle?: () => void;
  /** The box was tapped: the keyboard is on its way up. */
  onOpen?: () => void;
  /**
   * Drawn as one row of an inset list (sign-up's Name and Town, ONBOARDING_V2): "Town" beside the box, the places
   * and "Use my location" as further rows of the same list under it, each on a hairline.
   */
  row?: boolean;
  /** The whole answer of its own page (sign-up, ASK_PAGES): large type on a line, the places as plain rows under it. */
  big?: boolean;
  /** Opened to type in (sign-up's "Search for a town"): the keyboard comes with it. */
  openAtOnce?: boolean;
}) {
  const row = inRow || big;
  const styles = useThemedStyles(styleDefinitions);
  const { locationEnabled, detectedLocation, detectedCoords } = useApp();
  const [focused, setFocused] = useState(false);
  // A box that comes in with its page can miss its own autoFocus (a browser gives the tap that opened it the focus back).
  const field = useRef<TextInput>(null);
  useEffect(() => {
    if (!openAtOnce) return undefined;
    const t = setTimeout(() => { if (!field.current?.isFocused()) field.current?.focus(); }, 120);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A finger on one of the places takes the focus from the box: the list stays until that tap is through, however slow
  // the phone or the finger. Closed on a timer alone, it could go from under the tap, leaving half a town's name.
  const pressing = useRef(false);
  const lift = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pressIn = () => { clearTimeout(lift.current); pressing.current = true; };
  const pressOut = () => { lift.current = setTimeout(() => { pressing.current = false; }, 400); };
  const leave = () => { setTimeout(() => { if (pressing.current) { leave(); return; } inBox.current = false; setFocused(false); if (onSettle) takeWhole(); onSettle?.(); if (row && !wholeNow.current) finish(); }, 150); };
  // Sign-up: left with half a town's name (the tap on a place missed, or nobody tapped one), the name is finished for
  // them. Also when the page has moved on by then: the answer still goes to the page's own state.
  const inBox = useRef(false);
  const wholeNow = useRef<CityHit | undefined>(undefined);
  const now = useRef({ value, onChange });
  now.current = { value, onChange };
  const finish = () => {
    const typed = now.current.value;
    void finishTown(typed, detectedCoords).then((hit) => { if (hit && !inBox.current && now.current.value === typed) now.current.onChange(hit.name, { lat: hit.lat, lng: hit.lng }); });
  };
  const [remote, setRemote] = useState<CityHit[]>([]);
  // What was typed here, letter by letter (null once a place is picked): a town typed in full stays on the list to tap.
  const [typed, setTyped] = useState<string | null>(null);
  const type = (next: string) => { setFocused(true); setTyped(next); onChange(next, null); };
  const pick = (place: CityHit) => { setTyped(null); onChange(place.name, { lat: place.lat, lng: place.lng }); setFocused(false); };
  // The world's towns arrive a beat after typing stops; a newer search cancels an older one.
  useEffect(() => {
    const typed = value.trim();
    if (!focused || typed.length < 2) { setRemote([]); return; }
    const control = new AbortController();
    const t = setTimeout(() => {
      searchCitiesRemote(typed, detectedCoords, control.signal).then(setRemote).catch(() => {});
    }, 300);
    return () => { clearTimeout(t); control.abort(); };
  }, [value, focused, detectedCoords]);
  const options = useMemo<CityHit[]>(() => {
    const local = searchPlaces(value).map((p) => ({ name: p.name, lat: p.lat, lng: p.lng }));
    const names = new Set(local.map((p) => p.name.toLowerCase()));
    return [...local, ...remote.filter((r) => !names.has(r.name.toLowerCase()))].filter((p) => p.name !== value || typed === value).slice(0, MOST);
  }, [value, remote, typed]);
  // Typed in full, the same as one on the list: it is that town, with its spot, whether or not it is then tapped.
  const whole = typed === value ? options.find((p) => plain(p.name) === plain(value)) : undefined;
  // Sign-up (onSettle) takes it as the box is left: a town with its spot puts its keys away, which would cut the typing short.
  wholeNow.current = whole;
  const takeWhole = () => { if (wholeNow.current) now.current.onChange(now.current.value, { lat: wholeNow.current.lat, lng: wholeNow.current.lng }); };
  useEffect(() => { if (!onSettle) takeWhole(); }, [whole?.name, whole?.lat, whole?.lng, value]); // eslint-disable-line react-hooks/exhaustive-deps
  const showDetected = locationEnabled && detectedLocation && detectedLocation !== value;
  // As the places open under the box (sweep, Nov 30: they were left behind the keys), the page lifts the box
  // far enough for all of them under it, but never past the page's top: the box being typed in stays in sight
  // (Nov 29, owner: "When I tap the box I should be able to see what I'm typing"). The places then fit
  // themselves into the room left above the keys and scroll inside it. Once as they open, never as their count
  // changes while typing (the world's towns arriving moved the page each time), and again only if the keys
  // change height. A phone only: a browser scrolls its own page.
  const reveal = useRevealOnFocus();
  const head = useRef<View>(null);
  const rowTall = useRef(0);
  const [room, setRoom] = useState<number | undefined>(undefined);
  const open = focused && options.length > 0;
  const openNow = useRef(open);
  openNow.current = open;
  useEffect(() => {
    if (!open || Platform.OS === 'web') return undefined;
    const ask = () => reveal(head.current, {
      want: () => MOST * (rowTall.current || (row ? 44 : 46)),
      got: (r) => { if (openNow.current) setRoom(Math.round(r)); },
    });
    ask();
    // The keys' own first rise is the ask's to wait for; after that, only keys that change height ask again.
    let rising = currentKeyboardHeight() <= 0;
    const keys = Keyboard.addListener('keyboardDidShow', () => { if (rising) rising = false; else ask(); });
    return () => keys.remove();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!focused) setRoom(undefined); }, [focused]);
  // At least one whole place shows, however little room there is.
  const cap = open && room != null ? Math.max(room, rowTall.current || 44) : undefined;
  const measureRow = (index: number) => (index === 0 ? (e: { nativeEvent: { layout: { height: number } } }) => { rowTall.current = e.nativeEvent.layout.height; } : undefined);
  const useDetected = () => { if (!detectedLocation) return; const bank = PLACES.find((p) => p.name === detectedLocation); onChange(detectedLocation, bank ? { lat: bank.lat, lng: bank.lng } : null); setFocused(false); onSettle?.(); };

  if (row) {
    return (
      <View>
        <View ref={head} collapsable={false}>
          {big ? (
            <AskInput
              inputRef={field}
              autoFocus={openAtOnce}
              accessibilityLabel="Town"
              placeholder="Search your town"
              value={value}
              onChangeText={type}
              onFocus={() => { inBox.current = true; setFocused(true); onOpen?.(); }}
              onBlur={leave}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={80}
            />
          ) : (
          <View style={styles.rowLine}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>Town</Text>
          <View style={styles.rowBox}>
            <Field
              row
              accessibilityLabel="Town"
              placeholder="Search your town"
              value={value}
              onChangeText={type}
              onFocus={() => { inBox.current = true; setFocused(true); onOpen?.(); }}
              onBlur={leave}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={80}
            />
          </View>
          </View>
          )}
        </View>
        {open ? (
          <PlacesList cap={cap}>
            {options.map((place, index) => (
              <Pressable
                key={place.name}
                accessibilityRole="button"
                accessibilityLabel={`Use ${place.name}`}
                onPress={() => pick(place)}
                onPressIn={pressIn}
                onPressOut={pressOut}
                onLayout={measureRow(index)}
                style={({ pressed }) => [styles.rowOption, big && styles.bigOption, pressed && { backgroundColor: colors.surfaceAlt }]}
              >
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.optionText} numberOfLines={1}>
                  <Text style={styles.match}>{place.name.slice(0, matchLength(place.name, value))}</Text>
                  {place.name.slice(matchLength(place.name, value))}
                </Text>
              </Pressable>
            ))}
          </PlacesList>
        ) : null}
        {showDetected ? (
          <Pressable accessibilityRole="button" onPress={useDetected} style={({ pressed }) => [styles.rowOption, big && styles.bigOption, pressed && { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="navigate" size={15} color={colors.brand} />
            <Text style={styles.detectedText} numberOfLines={1}>Use my location · {detectedLocation}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={[styles.box, open && styles.boxOpen]}>
        <View ref={head} collapsable={false}>
        <Field
          label="Location"
          value={value}
          onChangeText={type}
          onFocus={() => setFocused(true)}
          onBlur={leave}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={80}
          flush={open}
        />
        </View>
        {open ? (
          <View style={styles.list}>
            <PlacesList cap={cap}>
              {options.map((place, index) => (
                <Pressable
                  key={place.name}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${place.name}`}
                  onPress={() => pick(place)}
                  onPressIn={pressIn}
                  onPressOut={pressOut}
                  onLayout={measureRow(index)}
                  style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.surfaceAlt }]}
                >
                  <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.optionText}>
                    <Text style={styles.match}>{place.name.slice(0, matchLength(place.name, value))}</Text>
                    {place.name.slice(matchLength(place.name, value))}
                  </Text>
                </Pressable>
              ))}
            </PlacesList>
          </View>
        ) : null}
      </View>
      {showDetected ? (
        // The town's own centre, never where the phone is (Oct 27 audit #1): a profile keeps a town,
        // not someone's home. detectedLocation is always a town from the built-in list, and only one near you (knownCityNear).
        <Press accessibilityRole="button" onPress={useDetected} style={styles.detected}>
          <Ionicons name="navigate" size={16} color={colors.brand} />
          <Text style={styles.detectedText}>Use my location · {detectedLocation}</Text>
        </Press>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm },
  detected: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 2 },
  detectedText: { ...typography.smallStrong, color: colors.brand },
  box: {},
  boxOpen: {},
  // Continues the input's own frame downward, so the list reads as part of
  // the box rather than a second panel.
  list: {
    marginTop: -1,
    borderWidth: 1,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderBottomLeftRadius: radius.md,
    borderBottomRightRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: 11 },
  optionText: { ...typography.body, color: colors.text },
  match: { ...font('700'), color: colors.text },
  // The inset-list row (row).
  rowLine: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: spacing.lg },
  rowLabel: { ...typography.body, color: colors.textMuted, width: 88 },
  rowBox: { flex: 1, minWidth: 0 },
  rowOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingLeft: spacing.lg + 88, paddingRight: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  bigOption: { minHeight: 48, paddingLeft: 0, paddingRight: 0 },
});
