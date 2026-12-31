import React, { useCallback, useEffect } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { SwipePressable } from '@/components/SwipePressable';
import { Avatar } from '@/components/ui';
import type { Coach, User } from '@/data/types';
import { lockPageSwipe } from '@/features/navigation/swipeLock';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { firstOf, oneWord } from './words';

const FACE = 72;
const APART = 20;
/** A first name may run a little past its face on both sides before it is cut: each coach's place is this much wider than the face. */
const SPILL = 8;
const WIDE = FACE + SPILL * 2;

export interface CoachFace { coach: Coach; user: User | undefined }

const keyOf = (f: CoachFace) => f.coach.id;
const place = (_: unknown, index: number) => ({ length: FACE + APART, offset: spacing.lg - SPILL + (FACE + APART) * index, index });
const hold = () => lockPageSwipe(true);
const letGo = () => lockPageSwipe(false);

/**
 * The coaches as faces, first thing on the page: who, and the one thing they are for. Slides sideways from the page's
 * edge when they do not all fit (a finger on it never turns the tab), and only the faces near the screen are drawn.
 * `below`: there is a row over them.
 */
export const Faces = React.memo(function Faces({ faces, below }: { faces: CoachFace[]; below: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  // Taken away under a finger (signed out): the page swipe is not left locked.
  useEffect(() => letGo, []);
  const render = useCallback(({ item }: { item: CoachFace }) => <Face {...item} />, []);
  return (
    <FlatList
      horizontal
      nativeID="coach-faces"
      data={faces}
      keyExtractor={keyOf}
      renderItem={render}
      getItemLayout={place}
      initialNumToRender={8}
      windowSize={3}
      onTouchStart={hold}
      onTouchEnd={letGo}
      onTouchCancel={letGo}
      showsHorizontalScrollIndicator={false}
      style={styles.rail}
      contentContainerStyle={below ? styles.rowBelow : styles.row}
    />
  );
});

const Face = React.memo(function Face({ coach, user }: CoachFace) {
  const styles = useThemedStyles(styleDefinitions);
  const word = oneWord(coach.specialties);
  const name = user?.name ?? 'Coach';
  return (
    <SwipePressable
      accessibilityRole="link"
      accessibilityLabel={word ? `${name}, ${word}` : name}
      onPress={() => router.push(`/coach/${coach.id}`)}
      style={({ pressed }) => [styles.face, pressed && styles.pressed]}
    >
      <View aria-hidden><Avatar name={name} seed={user?.avatarSeed ?? coach.id} uri={user?.avatarUrl} size={FACE} /></View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{firstOf(user?.name, 'Coach')}</Text>
      {word ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.word} numberOfLines={1}>{word}</Text> : null}
    </SwipePressable>
  );
});

const styleDefinitions = StyleSheet.create({
  rail: { flexGrow: 0, marginHorizontal: -spacing.lg },
  row: { paddingTop: spacing.sm, paddingLeft: spacing.lg - SPILL, paddingRight: spacing.sm },
  rowBelow: { paddingTop: 20, paddingLeft: spacing.lg - SPILL, paddingRight: spacing.sm },
  face: { width: WIDE, marginRight: APART - SPILL * 2, alignItems: 'center' },
  pressed: { opacity: PRESS_DIM },
  name: { ...font('500'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.text, textAlign: 'center', marginTop: 6, maxWidth: WIDE },
  word: { ...typography.small, lineHeight: 18, color: colors.textMuted, textAlign: 'center', maxWidth: WIDE },
});
