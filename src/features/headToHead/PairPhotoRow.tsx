import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MenuSheet, type MenuSheetItem } from '@/components/MenuSheet';
import { Press } from '@/components/Press';
import type { User } from '@/data/types';
import { afterReport } from '@/features/moderation/reportThanks';
import { CutPhoto } from '@/features/photoBank';
import { confirmReport } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { usePairOfMine } from './photos';

/**
 * On a player's page, for you: the photo of you two that your doubles matches show (migration 314). Here because the head to
 * head itself only opens as a match is logged, and whoever didn't pick the photo must be able to take it off too.
 * Nothing when there is none.
 */
export function PairPhotoRow({ partner }: { partner: User }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, actions } = useApp();
  const pair = usePairOfMine(partner.id);
  const [menu, setMenu] = useState(false);
  const [width, setWidth] = useState(0);
  if (!pair.photo) return null;
  const first = partner.name.trim().split(/\s+/)[0] || partner.name;
  const items: MenuSheetItem[] = [
    { icon: 'close-circle-outline', label: 'Take it off', note: 'Your doubles show two photos again', onPress: () => { void pair.keep(null).catch((e) => showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' })); } },
    ...(pair.by && pair.by !== currentUserId ? [{ icon: 'flag-outline' as const, label: 'Report this photo', danger: true, onPress: () => confirmReport('photo', () => afterReport(actions.reportUser(partner.id, `profile:${partner.id}`, 'The photo of them and their partner, on the head to head screen'), partner, actions), true) }] : []),
  ];
  return (
    <>
      <Press accessibilityRole="button" accessibilityLabel={`Your doubles photo with ${first}. Options`} onPress={() => setMenu(true)} style={styles.box}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>You and {first} in doubles</Text>
        <View style={styles.photo} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
          {width ? <CutPhoto photo={pair.photo} width={width} height={HEIGHT} /> : null}
        </View>
      </Press>
      <MenuSheet visible={menu} onClose={() => setMenu(false)} title={`You and ${first}`} items={items} />
    </>
  );
}

const HEIGHT = 180;
const styleDefinitions = StyleSheet.create({
  box: { marginTop: spacing.md, marginBottom: spacing.lg, gap: spacing.sm },
  title: { ...typography.bodyStrong, color: colors.text },
  photo: { height: HEIGHT, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
});
