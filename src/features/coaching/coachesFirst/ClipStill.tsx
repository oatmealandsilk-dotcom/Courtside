import React, { useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import { colors, font } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { Clip } from './model';

/** Pictures that turned out not to be there this visit: left out from then on, never a stand-in. */
const missing = new Set<string>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const count = () => missing.size;

/** Whether a question's clip has a picture to show. */
export function useStill(clip: Clip | undefined): Clip | undefined {
  useSyncExternalStore(subscribe, count, count);
  return clip?.still && !missing.has(clip.still) ? clip : undefined;
}

/** A picture out of a question's clip, with how long it runs. The row it sits in opens the question, where it plays. */
export function ClipStill({ clip }: { clip: Clip }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View aria-hidden style={styles.frame}>
      <ExpoImage
        source={{ uri: clip.still }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={clip.still}
        onError={() => { if (clip.still) { missing.add(clip.still); listeners.forEach((fn) => fn()); } }}
        style={StyleSheet.absoluteFill}
      />
      {clip.length ? (
        <View style={styles.length}>
          <Ionicons name="play" size={10} color={colors.onMedia} style={styles.play} />
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.time}>{clip.length}</Text>
        </View>
      ) : null}
    </View>
  );
}

const SHADOW = { textShadowColor: colors.overlay, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 3 } as const;
const styleDefinitions = StyleSheet.create({
  frame: { width: 76, height: 57, borderRadius: 8, overflow: 'hidden', marginTop: 3, backgroundColor: colors.surfaceAlt },
  length: { position: 'absolute', right: 5, bottom: 4, flexDirection: 'row', alignItems: 'center', gap: 2 },
  play: { ...SHADOW },
  time: { ...font('600'), fontSize: 12, lineHeight: 15, color: colors.onMedia, fontVariant: ['tabular-nums'], ...SHADOW },
});
