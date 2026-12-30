import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { PickBox } from '@/components/PickEase';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';

import { Press } from '@/components/Press';
import { DragSheet } from '@/components/DragSheet';
import { MediaPlaceholder } from '@/components/MediaPlaceholder';
import { Chips, Fine, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { EmptyState } from '@/components/ui';
import type { MerchItem } from '@/data/types';
import { MERCH_NOTE, openMerchBuy, refreshMerch, useMerch } from '@/features/merch/merch';
import { coloursOf, merchPrice } from '@/features/merch/parse';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { colors, spacing } from '@/theme';
import { corner } from '@/theme/look';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The picture's shape before it has loaded, and the narrowest and widest it is ever drawn (a tall pair of trousers, a cap). */
const FIRST_ASPECT = 4 / 5;
const TALLEST = 3 / 4;
const WIDEST = 5 / 4;

/**
 * A piece in the Shop, as a sheet over the Shop page (see features/merch/merch.ts): its name and price, the picture
 * pictures as large as the sheet allows (under half the screen, so Buy and the fine print stay in view), swiped through, its colours when it comes in more than one (Cream / Green, the same piece's items on
 * the server's list), and Buy, which opens the print partner's checkout for exactly that colour over the app. A
 * piece coming soon has a quiet "Coming soon" where Buy would be. A piece no longer on the list (an old link) says so,
 * with the way to the Shop; a list that didn't load says that, with Try again. With no Shop at all, it closes.
 */
export default function MerchItemSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { items, failed, asking } = useMerch();
  const [chosen, setChosen] = useState(id);
  const [closeSignal, setCloseSignal] = useState(0);
  const [contentH, setContentH] = useState(0);
  // The picture last on show, so a new color comes in over it instead of over an empty box.
  const last = useRef<Seen>({});
  const close = () => setCloseSignal((n) => n + 1);
  const item = items?.find((x) => x.id === chosen) ?? items?.find((x) => x.id === id);
  const colours = items && item ? coloursOf(items, item) : [];
  const noShop = !!items && !items.length;
  useEffect(() => { if (noShop) close(); }, [noShop]);

  const forSale = !!item && !item.soon && item.price !== undefined && !!item.buyUrl;
  const price = forSale ? merchPrice(item.price!) : undefined;
  // One colour only: said in the line under the name, as there is no choice to make. A piece coming soon says so once,
  // on its button, not again under its name.
  const line = !item ? undefined : forSale ? (colours.length > 1 ? price : `${item.colour} · ${price}`) : colours.length > 1 ? undefined : item.colour;

  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack()} peekFraction={0.92} waitForFit contentHeight={contentH || undefined}
      header={<SheetTitle title={item?.name ?? 'Shop'} line={line} onClose={close} />}>
      <ScrollView contentContainerStyle={formBody} onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {item ? (
          <>
            <Picture key={item.id} item={item} last={last} />
            {colours.length > 1 ? (
              <Section title="Color">
                <Chips soft fill label="Color" value={item.id} onChange={(v) => { if (v) setChosen(v); }} options={colours.map((c) => ({ value: c.id, label: c.colour }))} />
              </Section>
            ) : null}
            <Submit label="Buy" disabled={!forSale} waiting="Coming soon" onPress={() => { if (item.buyUrl) openMerchBuy(item.buyUrl); }} />
            <Fine>{MERCH_NOTE}</Fine>
          </>
        ) : items?.length ? (
          <EmptyState icon="pricetag-outline" title="This piece isn’t in the Shop anymore" action={wayOn.seeShop} />
        ) : !items && failed && !asking ? (
          <EmptyState icon="cloud-offline-outline" title="The Shop didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: refreshMerch }} />
        ) : (
          <View style={styles.waiting}><ActivityIndicator color={colors.textMuted} /></View>
        )}
      </ScrollView>
    </DragSheet>
  );
}

interface Seen { uri?: string; aspect?: number }

/**
 * The piece's pictures (Dec 19, owner: "Should be able to see front of sweatshirt design": the hoodie's main picture is
 * its back print), in the print partner's order (front, back, then the sides) and starting on the front: swiped
 * through one at a time, with a dot for each under them that says where you are and is tapped to go there (how a
 * mouse gets there on a computer). Only one picture, and there are no dots. Drawn at the first picture's own shape
 * (held between a tall pair of trousers and a cap, so nothing is cropped much), as wide as the sheet and never taller
 * than 44% of the screen. A new colour starts again on its front.
 */
function Picture({ item, last }: { item: MerchItem; last: React.RefObject<Seen> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [aspect0, setAspect0] = useState<number | undefined>(last.current.aspect);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const [room, setRoom] = useState(Math.min(screenW, 560) - spacing.lg * 2);
  const [at, setAt] = useState(0);
  const strip = useRef<ScrollView>(null);
  const pictures = item.images?.length ? item.images : item.imageUrl ? [item.imageUrl] : [];
  const count = Math.max(1, pictures.length);
  // The last color's picture stays underneath until this one's has loaded and faded in over it.
  const [under, setUnder] = useState(last.current.uri);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!loaded) return undefined;
    const t = setTimeout(() => setUnder(undefined), 260);
    return () => clearTimeout(t);
  }, [loaded]);
  const now = pictures[at];
  useEffect(() => { if (loaded) last.current = { uri: now, aspect: aspect0 }; }, [loaded, now, aspect0, last]);
  const aspect = Math.min(WIDEST, Math.max(TALLEST, aspect0 ?? FIRST_ASPECT));
  const height = Math.round(Math.min(room / aspect, screenH * 0.44));
  const width = Math.round(height * aspect);
  const go = (i: number) => { setAt(i); strip.current?.scrollTo({ x: i * width, animated: true }); };
  // The sheet's width changing (a computer's window) keeps the same picture in view.
  useEffect(() => { strip.current?.scrollTo({ x: at * width, animated: false }); }, [width]); // eslint-disable-line react-hooks/exhaustive-deps

  const one = (uri: string | undefined, i: number) => {
    const label = count > 1 ? `${item.name} in ${item.colour}, picture ${i + 1} of ${count}` : `${item.name} in ${item.colour}`;
    return (
      <View key={uri ?? i} style={[{ width, height }, (!uri || broken[uri]) && { backgroundColor: colors.surfaceAlt }]}>
        {uri && !broken[uri]
          ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityIgnoresInvertColors
              accessible accessibilityLabel={label}
              onLoad={i === 0 ? (e) => { setLoaded(true); const { width: w, height: h } = e.source; if (w && h && aspect0 !== w / h) setAspect0(w / h); } : undefined}
              onError={() => { if (i === 0) setUnder(undefined); setBroken((was) => ({ ...was, [uri]: true })); }} />
          : <MediaPlaceholder label={`${item.name} · ${item.colour}`} seed={item.id} fill />}
      </View>
    );
  };

  return (
    <View onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w && w !== room) setRoom(w); }}>
      <View style={[styles.picture, { width, height }]}>
        {under ? <Image source={{ uri: under }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} aria-hidden /> : null}
        {count > 1 ? (
          <ScrollView ref={strip} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
            nestedScrollEnabled directionalLockEnabled
            onScroll={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)); if (i !== at && i >= 0 && i < count) setAt(i); }}>
            {pictures.map(one)}
          </ScrollView>
        ) : one(pictures[0], 0)}
      </View>
      {count > 1 ? (
        <View style={styles.dots} accessibilityRole="tablist">
          {pictures.map((uri, i) => (
            <Press reach={false} key={uri} accessibilityRole="tab" accessibilityLabel={`Picture ${i + 1} of ${count}`} accessibilityState={{ selected: i === at }} aria-selected={i === at}
              hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }} onPress={() => go(i)} style={styles.dotHit}>
              <PickBox style={[styles.dot, i === at && styles.dotOn]} />
            </Press>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // White behind the picture on every court, as in the Shop's grid (app/shop.tsx).
  picture: { alignSelf: 'center', borderRadius: corner(16), overflow: 'hidden', backgroundColor: colors.onMedia },
  waiting: { paddingVertical: spacing.xxxl, alignItems: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', paddingTop: spacing.sm },
  dotHit: { paddingHorizontal: 4, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.borderStrong },
  dotOn: { backgroundColor: colors.text },
});
