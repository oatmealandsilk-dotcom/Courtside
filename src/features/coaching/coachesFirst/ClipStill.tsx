import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import { colors, font } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { Clip } from './model';

/** Pictures that did not come since the app started: a row drawn later leaves them out. */
const missing = new Set<string>();

/** Whether a question's clip has a picture to show. Decided as the row is first drawn, so its words never move after. */
export function useStill(clip: Clip | undefined): Clip | undefined {
  const still = clip?.still;
  const there = useMemo(() => !!still && !missing.has(still), [still]);
  return there ? clip : undefined;
}

/**
 * A picture out of a question's clip, with how long it runs. The row it sits in opens the question, where it plays.
 * One that does not come (no signal) leaves its place as it is, plain grey with the play mark: there is still a clip.
 */
export function ClipStill({ clip }: { clip: Clip }) {
  const styles = useThemedStyles(styleDefinitions);
  const [failed, setFailed] = useState<string>();
  const plain = !!failed && failed === clip.still;
  return (
    <View aria-hidden style={styles.frame}>
      <ExpoImage
        source={{ uri: clip.still }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={clip.still}
        onError={() => { if (clip.still) { missing.add(clip.still); setFailed(clip.still); } }}
        style={StyleSheet.absoluteFill}
      />
      {clip.length || plain ? (
        <View style={styles.length}>
          <Ionicons name="play" size={10} color={plain ? colors.textMuted : colors.onMedia} style={plain ? null : styles.play} />
          {clip.length ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.time, plain && styles.timePlain]}>{clip.length}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const SHADOW = { textShadowColor: colors.overlay, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 3 } as const;
const styleDefinitions = StyleSheet.create({
  frame: { width: 76, height: 57, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  length: { position: 'absolute', right: 5, bottom: 4, flexDirection: 'row', alignItems: 'center', gap: 2 },
  play: { ...SHADOW },
  time: { ...font('600'), fontSize: 12, lineHeight: 15, color: colors.onMedia, fontVariant: ['tabular-nums'], ...SHADOW },
  timePlain: { color: colors.textMuted, textShadowRadius: 0, textShadowColor: 'transparent' },
});
