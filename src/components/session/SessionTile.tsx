import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import type { SessionDetail } from '@/data/types';
import { resultWord, whatWord } from '@/features/activity/format';
import { useTheme } from '@/theme/ThemeProvider';
import { colors, font } from '@/theme';
import { Duration } from './Duration';
import { CardWash, boxLook } from './SessionCard';

/**
 * A session post with no photo, as a tile in a profile's grid: the session
 * card in small, what it was and the time, so the grid shows the session
 * rather than a block of words.
 *
 * `action`: a few words under the time, in the box's accent ("Add photos" on your own session that logged itself and
 * is not posted yet, features/activity/autoPhotos), the tile then being that action's button.
 */
export function SessionTile({ session, width, action }: { session: SessionDetail; width: number; action?: string }) {
  const { theme } = useTheme();
  // The post's own box colours: on Clean the stats sheet's light box (boxLook), as the post's panel.
  const look = boxLook(theme);
  const k = width / 120;
  const result = resultWord(session);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tile, { backgroundColor: look.fill, padding: 10 * k }]}>
      <CardWash look={look} radius={0} />
      <Text style={{ ...font('600'), fontSize: 9 * k, letterSpacing: 0.8 * k, color: look.eyebrow }} numberOfLines={1} maxFontSizeMultiplier={1}>
        {[whatWord(session), result].filter(Boolean).join(' · ').toUpperCase()}
      </Text>
      {action ? (
        <View>
          <Duration minutes={session.minutes} size={30 * k} color={look.figure} unitColor={look.muted} maxGrow={1} />
          <View style={[styles.action, { gap: 4 * k, marginTop: 6 * k }]}>
            <Ionicons name="camera-outline" size={13 * k} color={actionInk(look)} />
            <Text style={{ ...font('600'), fontSize: 12 * k, color: actionInk(look) }} numberOfLines={1} maxFontSizeMultiplier={1}>{action}</Text>
          </View>
        </View>
      ) : <Duration minutes={session.minutes} size={30 * k} color={look.figure} unitColor={look.muted} maxGrow={1} />}
    </View>
  );
}

/** The action's ink: the court's brand on a light box (its second colour where it has one), the box's own figure on a filled or dark one. */
const actionInk = (look: ReturnType<typeof boxLook>) => (look.filled || look.dark ? look.figure : look.touch ?? colors.brand);

const styles = StyleSheet.create({
  tile: { justifyContent: 'space-between' },
  action: { flexDirection: 'row', alignItems: 'center' },
});
