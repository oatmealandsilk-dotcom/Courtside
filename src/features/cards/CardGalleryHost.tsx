import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { themeList, themes, type ThemeName } from '@/theme/ThemeProvider';
import { cardArt, demoAsked } from './cardArt';
import { CardGallery } from './CardGallery';

/**
 * The cards' gallery over the demo website (no Supabase) when its address asks for it, for pictures of the cards'
 * art; never anywhere else (a phone, the live website), so nothing here reaches a player:
 *   ?cards=all                 every card in Clean (light) and Night
 *   &courts=all                every court instead (Clean, CourtSide, Night, Melbourne, Paris, London, New York),
 *   &courts=clean,paris        or the ones listed (an id or the Theme page's name)
 *   &cardart=A                 the art drawn (today, A, B, C, D; cardArt.ts), kept for the visit
 *   &still=1                   every movement held on its resting frame (the capture script's)
 * Read as the website opens: the app may move to its sign-in page and drop the address's words before it draws.
 */
const ASKED = demoAsked('cards') === 'all';
const COURTS = courtsAsked(demoAsked('courts'));
const STILL = demoAsked('still') === '1';

function courtsAsked(raw: string | null): ThemeName[] {
  if (!raw) return ['clean', 'night'];
  if (raw.trim().toLowerCase() === 'all') return themeList.map((t) => t.name);
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  const out: ThemeName[] = [];
  for (const word of raw.split(',')) {
    const w = squash(word);
    const hit = themeList.find((t) => squash(t.name) === w || squash(t.label) === w)?.name ?? (w === 'light' ? 'clean' : null);
    if (hit && hit in themes && !out.includes(hit)) out.push(hit);
  }
  return out.length ? out : ['clean', 'night'];
}

export function CardGalleryHost() {
  if (!ASKED) return null;
  return (
    <Modal visible transparent animationType="none">
      <View style={styles.fill}>
        <CardGallery courts={COURTS} art={cardArt()} still={STILL} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
