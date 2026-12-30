import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';

import { RisingSheet, SheetGrabber } from '@/components/RisingSheet';
import { SearchField } from '@/components/SearchField';
import { EmptyState } from '@/components/ui';
import * as haptics from '@/lib/haptics';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { colors, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { findGifs, gifPicked, type Gif } from './klipy';

const GAP = 6;
/** Typing stops for this long before the words are searched. */
const SETTLE_MS = 350;
/** Less than this left under the finger, and the next page is asked for. */
const NEAR_END = 600;

type Found = { words: string; gifs: Gif[]; page: number; more: boolean };

/**
 * Picking a GIF: what is popular now, or a search, in two columns; a tap picks one and the sheet closes. KLIPY's rules:
 * their name in the search box, their order kept.
 */
export function GifSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; /** The GIF's address, as it is kept (gifLink). */ onPick: (address: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const bottom = useModalSheetBottom(visible, spacing.md);
  const { height } = useWindowDimensions();
  const [words, setWords] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [wide, setWide] = useState(0);
  const [keyboard, setKeyboard] = useState(0);
  // Which ask is the newest: an answer to an older one (words typed over since, the sheet closed) is dropped.
  const asked = useRef(0);
  const loadingMore = useRef(false);
  const list = useRef<ScrollView>(null);
  // One a time: a quick second tap as the sheet leaves would send two.
  const picked = useRef(false);

  // Opened again, it starts from what is popular.
  useEffect(() => {
    if (visible) { picked.current = false; setWords(''); setFound(null); setFailed(false); } else asked.current += 1;
  }, [visible]);
  const query = words.trim();
  useEffect(() => {
    if (!visible) return undefined;
    asked.current += 1;
    const mine = asked.current;
    loadingMore.current = false;
    const timer = setTimeout(() => {
      setFailed(false);
      findGifs(query, 1).then((got) => {
        if (asked.current !== mine) return;
        list.current?.scrollTo({ y: 0, animated: false });
        setFound({ words: query, gifs: got.gifs, page: 1, more: got.more });
      }, () => { if (asked.current === mine) { setFound(null); setFailed(true); } });
    }, query ? SETTLE_MS : 0);
    return () => clearTimeout(timer);
  }, [visible, query, tries]);

  const more = () => {
    if (!found?.more || loadingMore.current || found.words !== query) return;
    loadingMore.current = true;
    const mine = asked.current;
    findGifs(found.words, found.page + 1).then((got) => {
      if (asked.current !== mine) return;
      setFound((now) => {
        if (!now) return now;
        const have = new Set(now.gifs.map((g) => g.id));
        return { ...now, gifs: [...now.gifs, ...got.gifs.filter((g) => !have.has(g.id))], page: now.page + 1, more: got.more };
      });
      loadingMore.current = false;
    }, () => { if (asked.current === mine) loadingMore.current = false; });
  };

  // An iPhone's keyboard lies over the foot of the sheet: the list gets that much more room to scroll.
  useEffect(() => {
    if (Platform.OS !== 'ios' || !visible) return undefined;
    const up = Keyboard.addListener('keyboardWillShow', (e) => setKeyboard(e.endCoordinates.height));
    const down = Keyboard.addListener('keyboardWillHide', () => setKeyboard(0));
    return () => { up.remove(); down.remove(); setKeyboard(0); };
  }, [visible]);

  // Two columns, each GIF at its own shape, the next one always under the shorter column.
  const column = Math.max(0, Math.floor((wide - GAP) / 2));
  const columns = useMemo(() => {
    const out: { gifs: { gif: Gif; height: number }[]; tall: number }[] = [{ gifs: [], tall: 0 }, { gifs: [], tall: 0 }];
    if (column > 0) for (const gif of found?.gifs ?? []) {
      const h = Math.round(column / Math.min(2.4, Math.max(0.6, gif.ratio)));
      const to = out[0].tall <= out[1].tall ? out[0] : out[1];
      to.gifs.push({ gif, height: h });
      to.tall += h + GAP;
    }
    return out;
  }, [found?.gifs, column]);

  const pick = (gif: Gif) => {
    if (picked.current) return;
    picked.current = true;
    haptics.tap();
    gifPicked(gif, found?.words ?? '');
    Keyboard.dismiss();
    onPick(gif.address);
    onClose();
  };

  return (
    <RisingSheet visible={visible} onClose={onClose} closeLabel="Close GIFs" sheetStyle={[styles.sheet, { height: Math.round(height * 0.78), paddingBottom: bottom }]}>
      <View style={{ height: Math.round(height * 0.78) - spacing.sm - bottom }}>
        <SheetGrabber style={styles.grabber} />
        <SearchField value={words} onChangeText={setWords} onSubmit={() => Keyboard.dismiss()} placeholder="Search KLIPY" accessibilityLabel="Search GIFs" />
        <ScrollView
          ref={list}
          style={styles.list}
          contentContainerStyle={{ paddingBottom: spacing.md + keyboard }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          scrollEventThrottle={64}
          onLayout={(e) => setWide(e.nativeEvent.layout.width)}
          onScroll={({ nativeEvent: n }) => { if (n.contentOffset.y + n.layoutMeasurement.height > n.contentSize.height - NEAR_END) more(); }}
        >
          {failed ? <EmptyState icon="cloud-offline-outline" title="GIFs didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => setTries((n) => n + 1) }} />
            : !found ? <ActivityIndicator color={colors.textFaint} style={styles.wait} />
              : !found.gifs.length ? <Text accessibilityLiveRegion="polite" style={styles.none}>No GIFs for “{found.words}”.</Text>
                : (
                  <View style={styles.columns}>
                    {columns.map((c, i) => (
                      <View key={i} style={{ width: column, gap: GAP }}>
                        {c.gifs.map(({ gif, height: h }) => (
                          <Pressable key={gif.id} accessibilityRole="button" accessibilityLabel={`GIF: ${gif.title}`} onPress={() => pick(gif)} style={({ pressed }) => [styles.tile, { height: h }, pressed && { opacity: PRESS_DIM }]}>
                            <ExpoImage accessibilityIgnoresInvertColors source={{ uri: gif.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory" recyclingKey={gif.id} />
                          </Pressable>
                        ))}
                      </View>
                    ))}
                  </View>
                )}
        </ScrollView>
        <Text style={styles.credit}>Powered by KLIPY</Text>
      </View>
    </RisingSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.md },
  list: { flex: 1, marginTop: spacing.md },
  columns: { flexDirection: 'row', gap: GAP },
  tile: { width: '100%', borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  wait: { marginTop: spacing.xxl },
  none: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xxl },
  credit: { ...typography.small, fontSize: 12, color: colors.textFaint, textAlign: 'center', paddingTop: spacing.sm },
});
