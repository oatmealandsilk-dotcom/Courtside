import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Image } from 'expo-image';

import { DottedRule, EmptyState, Screen } from '@/components/ui';
import { MediaPlaceholder } from '@/components/MediaPlaceholder';
import type { MerchItem } from '@/data/types';
import { merchPrice } from '@/features/merch/parse';
import { MERCH_NOTE, refreshMerch, useMerch } from '@/features/merch/merch';
import { HOME, goBack } from '@/lib/goBack';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** Between the pieces, both ways. */
const GAP = spacing.md;
/** The page's side margin (Screen's), for the first frame before the grid has measured itself. */
const SIDE = spacing.lg;
/** A piece's picture: a little taller than wide, the way clothes are shown. */
const TILE_ASPECT = 4 / 5;

/**
 * The Shop (Dec 17, owner: "Can we make a merch section in our store" … "Do A for now"; Dec 18: "Put the shop in the
 * app"; see features/merch/merch.ts):
 * the pieces two to a row (three on a computer's wider column), each its picture, then its name, colour and price on
 * the page, with no box around them. A tap opens the piece's page (app/shop-item.tsx), where Buy opens the print
 * partner's checkout over the app. The fine print closes the page under a dotted rule. With no pieces for this
 * account (none on the server, or the Shop not theirs yet), there is no page: an address to it goes Home.
 */
export default function Shop() {
  const styles = useThemedStyles(styleDefinitions);
  const { items, failed } = useMerch(true);
  const { width: screen } = useWindowDimensions();
  const [width, setWidth] = useState(Math.max(0, screen - SIDE * 2));
  const columns = width >= 560 ? 3 : 2;
  const tile = Math.floor((width - GAP * (columns - 1)) / columns);

  if (items && !items.length) return <Redirect href={HOME} />;

  return (
    <Screen title="Shop" compactTitle onBack={() => goBack()}>
      {items ? (
        <>
          <View style={styles.grid} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w && w !== width) setWidth(w); }}>
            {items.map((item) => <Piece key={item.id} item={item} width={tile} />)}
          </View>
          <DottedRule />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{MERCH_NOTE}</Text>
        </>
      ) : failed ? (
        <EmptyState icon="cloud-offline-outline" title="The Shop didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: refreshMerch }} />
      ) : (
        <View style={styles.grid} accessibilityLabel="Loading the Shop" accessibilityState={{ busy: true }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ width: tile, gap: spacing.sm }}>
              <View style={[styles.picture, styles.waiting, { width: tile }]} />
              <View style={[styles.blank, { width: tile * 0.55 }]} />
              <View style={[styles.blank, { width: tile * 0.3 }]} />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

/** One piece in the grid: its picture, then three lines on the page. */
function Piece({ item, width }: { item: MerchItem; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const [broken, setBroken] = useState(false);
  const price = item.soon || item.price === undefined ? 'Coming soon' : merchPrice(item.price);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${item.colour}, ${price}`}
      accessibilityHint="Opens its page"
      onPress={() => router.push({ pathname: '/shop-item', params: { id: item.id } })}
      style={({ pressed }) => [{ width }, pressed && { opacity: PRESS_DIM }]}>
      <View style={[styles.picture, { width }, (!item.imageUrl || broken) && styles.waiting]}>
        {item.imageUrl && !broken
          ? <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={160} accessibilityIgnoresInvertColors onError={() => setBroken(true)} />
          : <MediaPlaceholder label={item.name} seed={item.id} fill />}
      </View>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.name}>{item.name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.colour}>{item.colour}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={item.soon || item.price === undefined ? styles.soon : styles.price}>{price}</Text>
      </View>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: spacing.xl, paddingTop: spacing.sm },
  // White behind every picture, on every court: the print partner's photos come on white or on nothing at all, so
  // each piece sits on the same ground (a grey tile showed round the see-through ones only).
  picture: { aspectRatio: TILE_ASPECT, borderRadius: corner(12), overflow: 'hidden', backgroundColor: colors.onMedia },
  waiting: { backgroundColor: colors.surfaceAlt },
  blank: { height: 12, borderRadius: 6, backgroundColor: colors.surfaceAlt },
  words: { paddingTop: 10, gap: 2 },
  name: { ...typography.body, ...font('500'), color: colors.text },
  colour: { ...typography.small, color: colors.textMuted },
  price: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'], marginTop: 2 },
  soon: { ...typography.small, color: colors.textMuted, marginTop: 2 },
  note: { ...typography.small, lineHeight: 19, color: colors.textMuted, paddingBottom: spacing.xl },
});
