import { useThemedStyles } from '@/theme/ThemeProvider';
import { Image as ExpoImage } from 'expo-image';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useMyId, useUsers } from '@/store/AppContext';
import { SELF_AVATAR_COLOR } from '@/theme/look';
import { initials } from '@/lib/format';
import { SMALL_FACE_UP_TO, smallFaceOf } from '@/lib/smallCover';
import { colors, inkOn, radius, font } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * An accent as a face's fill: a shade deeper where white letters fall just short on it (Clean's clay), so a row of
 * faces keeps one ink. A colour too bright for that (New York's yellow) stays as it is, with dark letters.
 */
function faceTint(accent: string): string {
  if (inkOn(accent) === '#FFFFFF' || !/^#[0-9a-f]{6}$/i.test(accent)) return accent;
  for (const k of [0.95, 0.9, 0.85, 0.8]) {
    const deeper = `#${[1, 3, 5].map((i) => Math.round(parseInt(accent.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
    if (inkOn(deeper) === '#FFFFFF') return deeper;
  }
  return accent;
}

/**
 * A default picture takes one of the theme's own accents, chosen by the
 * person's seed so it never changes between visits. The loud version: a face
 * wears quietTintFor below unless it asks for this one (`quiet={false}`).
 */
export function tintFor(seed: string): string {
  const palette = [colors.brand, colors.court, colors.hard, colors.clay, colors.grass, colors.borderStrong];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  return faceTint(palette[hash % palette.length]);
}

/**
 * Your own picture's colour with no photo (SELF_AVATAR_COLOR, Nov 3: "One
 * color"): brand green, or the colour your seed gives you, which is what
 * everyone else sees. For a page that sets the disc itself (Profile, the
 * Tennis profile card); every other Avatar of you picks it up on its own.
 */
export function selfTint(seed: string): string {
  // 'today' keeps these pages' brand disc, as before the switch.
  return (SELF_AVATAR_COLOR as string) === 'own' ? tintFor(seed) : colors.brand;
}

/**
 * A face's colour with no photo: one of the court's six quiet tones
 * (avatarTint1-6), by the same seed, so a grid of initials reads as different
 * people without any loud accent. Every face but your own wears it (Dec 26, owner:
 * "Don't make our app look like kid like. Make it clean and aesthetic").
 */
export function quietTintFor(seed: string): string {
  const palette = quietTints();
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  return palette[hash % palette.length];
}

/** The six quiet tones a face with no photo picks from (quietTintFor), in order: for a row of faces that must each differ from the next. */
export function quietTints(): string[] {
  return [colors.avatarTint1, colors.avatarTint2, colors.avatarTint3, colors.avatarTint4, colors.avatarTint5, colors.avatarTint6];
}

/** Small copies of faces found missing this session (taken down since): never asked for twice. */
const noSmallCopy = new Set<string>();

/** Smaller than this, a face says one letter: two were specks, and the next face in a row sliced the second. */
const SMALL_FACE = 30;

interface Props {
  uri?: string;
  name: string;
  seed: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
  /** Marks a coach with a small badge on the picture's corner. */
  ring?: boolean;
  /** No initials: just the tint (the face behind another in a group's picture, where letters would be cut off). */
  plain?: boolean;
  /**
   * A face with no photo takes a quiet tone (quietTintFor) with its initials
   * in the page's ink at a regular weight, the way Instagram's are. Left out:
   * everyone but you (your own face keeps its one colour, SELF_AVATAR_COLOR).
   */
  quiet?: boolean;
  /** With no photo, plain grey rather than a tone of its own: Schedule a hit's faces (Dec 28, owner, of the tones there: they "look like toys"). */
  grey?: boolean;
}

/**
 * Coaches get a badge at the bottom-right rather than a coloured ring: a ring
 * fights with whatever is in the photo, and a green one on top of a green
 * avatar was invisible. The badge is the same green in every theme.
 */
const COACH_GREEN = '#4C9A5A';

export const Avatar = React.memo(function Avatar({ uri, name, seed, size = 40, style, ring = false, plain = false, quiet: quietAsked, grey = false }: Props) {
  const styles = useThemedStyles(styleDefinitions);
  // Only the people list, not the whole app: a like or a message elsewhere does not redraw every face on screen.
  const users = useUsers();
  const photo = uri ?? users.find(user => user.avatarSeed === seed || user.id === seed)?.avatarUrl;
  // Your own face: the one colour SELF_AVATAR_COLOR says, wherever it is drawn.
  const myId = useMyId();
  const mySeed = myId ? users.find((user) => user.id === myId)?.avatarSeed : undefined;
  // 'today' leaves every other picture of you as it was: the colour of whatever seed the page passed.
  const mine = (SELF_AVATAR_COLOR as string) !== 'today' && !!myId && (seed === myId || seed === mySeed);
  const quiet = grey || (quietAsked ?? !mine);
  // Always by your avatarSeed, whichever of your id or seed the caller passed, so you are one colour.
  const tint = grey ? colors.surfaceAlt : quiet ? quietTintFor(seed) : mine ? selfTint(mySeed ?? seed) : tintFor(seed);
  // The fill the initials actually sit on: a caller's own background (the profile's brand disc,
  // the player card's deeper shade) wins over the seed's tint, so the ink is chosen against that.
  const drawn = StyleSheet.flatten(style)?.backgroundColor;
  const fill = typeof drawn === 'string' ? drawn : tint;
  // A quiet face keeps its quiet ink on another of the quiet tones (a row of faces, each its own tone).
  const quietInk = quiet && (typeof drawn !== 'string' || quietTints().includes(drawn));
  const badge = Math.max(14, Math.round(size * 0.36));
  // A small circle takes the picture's small copy, where it has one (lib/smallCover); a large one shows it until the full one is in.
  const small = smallFaceOf(photo);
  const [, setMissed] = useState(0);
  const hasSmall = !!small && !noSmallCopy.has(small);
  const fromSmall = hasSmall && size <= SMALL_FACE_UP_TO;
  return (
    <View
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: radius.pill,
          backgroundColor: tint,
        },
        style,
      ]}
    >
      {/* White initials where white reads on the fill, else black: white alone fell to 1.5:1 on New York's yellow. */}
      {plain ? null : <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.label, quietInk ? { fontSize: size * (size < SMALL_FACE ? 0.44 : 0.36), color: colors.text, ...font('500') } : { fontSize: size * 0.38, color: inkOn(fill) }]}>{size < SMALL_FACE ? Array.from(initials(name))[0] ?? '' : initials(name)}</Text>}
      {/* Kept in memory too ("memory-disk"; the iPhone's own default is the disk alone): a face already seen is drawn at
          once, not read again from the disk with the initials showing meanwhile. A changed photo has a new address. */}
      {photo && <ExpoImage key={fromSmall ? 'small' : 'full'} source={{uri:fromSmall ? small : photo}} placeholder={hasSmall && !fromSmall ? {uri:small} : undefined} placeholderContentFit="cover" onError={fromSmall ? () => { noSmallCopy.add(small); setMissed((n) => n + 1); } : undefined} accessibilityLabel={`${name} profile photo`} contentFit="cover" cachePolicy="memory-disk" recyclingKey={photo} style={{position:"absolute",width:size,height:size,borderRadius:size/2}}/>}
      {ring ? (
        <View
          accessibilityLabel="Coach"
          style={[styles.badge, { width: badge, height: badge, borderRadius: badge / 2, right: -badge * 0.12, bottom: -badge * 0.12 }]}
        >
          <Ionicons name="shield-checkmark" size={badge * 0.62} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
});

const styleDefinitions = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', backgroundColor: COACH_GREEN, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#FFFFFF', ...font('700') },
});
