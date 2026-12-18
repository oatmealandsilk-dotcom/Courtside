import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';

import { DragSheet } from '@/components/DragSheet';
import { MediaPlaceholder } from '@/components/MediaPlaceholder';
import { Chips, Fine, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import type { MerchItem } from '@/data/types';
import { MERCH_NOTE, openMerchBuy, useMerch } from '@/features/merch/merch';
import { coloursOf, merchPrice } from '@/features/merch/parse';
import { goBack } from '@/lib/goBack';
import { colors, spacing } from '@/theme';
import { corner } from '@/theme/look';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The picture's shape before it has loaded, and the narrowest and widest it is ever drawn (a tall pair of trousers, a cap). */
const FIRST_ASPECT = 4 / 5;
const TALLEST = 3 / 4;
const WIDEST = 5 / 4;

/**
 * A piece in the Shop, as a sheet over the Shop page (see features/merch/merch.ts): its name and price, the picture
 * as large as the sheet allows (under half the screen, so Buy and the fine print stay in view), its colours when it comes in more than one (Cream / Green, the same piece's items on
 * the server's list), and Buy, which opens the print partner's checkout for exactly that colour over the app. A
 * piece coming soon has a quiet "Coming soon" where Buy would be. Opened with nothing to show (an old address, a
 * piece taken off the list), it closes.
 */
export default function MerchItemSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { items } = useMerch();
  const [chosen, setChosen] = useState(id);
  const [closeSignal, setCloseSignal] = useState(0);
  const [contentH, setContentH] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const item = items?.find((x) => x.id === chosen) ?? items?.find((x) => x.id === id);
  const colours = items && item ? coloursOf(items, item) : [];
  const gone = !!items && !item;
  useEffect(() => { if (gone) close(); }, [gone]);

  const forSale = !!item && !item.soon && item.price !== undefined && !!item.buyUrl;
  const price = forSale ? merchPrice(item.price!) : undefined;
  // One colour only: said in the line under the name, as there is no choice to make. A piece coming soon says so once,
  // on its button, not again under its name.
  const line = !item ? undefined : forSale ? (colours.length > 1 ? price : `${item.colour} · ${price}`) : colours.length > 1 ? undefined : item.colour;

  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack()} peekFraction={0.92} contentHeight={contentH || undefined}
      header={<SheetTitle title={item?.name ?? 'Shop'} line={line} onClose={close} />}>
      <ScrollView contentContainerStyle={formBody} onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {item ? (
          <>
            <Picture item={item} />
            {colours.length > 1 ? (
              <Section title="Colour">
                <Chips soft fill label="Colour" value={item.id} onChange={(v) => { if (v) setChosen(v); }} options={colours.map((c) => ({ value: c.id, label: c.colour }))} />
              </Section>
            ) : null}
            <Submit label="Buy" disabled={!forSale} waiting="Coming soon" onPress={() => { if (item.buyUrl) openMerchBuy(item.buyUrl); }} />
            <Fine>{MERCH_NOTE}</Fine>
          </>
        ) : (
          <View style={styles.waiting}><ActivityIndicator color={colors.textMuted} /></View>
        )}
      </ScrollView>
    </DragSheet>
  );
}

/**
 * The piece's picture at its own shape (held between a tall pair of trousers and a cap, so nothing is cropped
 * much), as wide as the sheet and never taller than 44% of the screen. A new colour's picture crossfades in.
 */
function Picture({ item }: { item: MerchItem }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [aspects, setAspects] = useState<Record<string, number>>({});
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const [room, setRoom] = useState(Math.min(screenW, 560) - spacing.lg * 2);
  const aspect = Math.min(WIDEST, Math.max(TALLEST, aspects[item.id] ?? FIRST_ASPECT));
  const height = Math.min(room / aspect, screenH * 0.44);
  const width = Math.round(height * aspect);
  const show = !!item.imageUrl && !broken[item.id];
  return (
    <View onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w && w !== room) setRoom(w); }}>
      <View style={[styles.picture, { width, height: Math.round(height) }]}>
        {show
          ? <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityIgnoresInvertColors
              accessible accessibilityLabel={`${item.name} in ${item.colour}`}
              onLoad={(e) => { const { width: w, height: h } = e.source; if (w && h && aspects[item.id] !== w / h) setAspects((was) => ({ ...was, [item.id]: w / h })); }}
              onError={() => setBroken((was) => ({ ...was, [item.id]: true }))} />
          : <MediaPlaceholder label={`${item.name} · ${item.colour}`} seed={item.id} fill />}
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // White behind the picture on every court, as in the Shop's grid (app/shop.tsx).
  picture: { alignSelf: 'center', borderRadius: corner(16), overflow: 'hidden', backgroundColor: colors.onMedia },
  waiting: { paddingVertical: spacing.xxxl, alignItems: 'center' },
});
