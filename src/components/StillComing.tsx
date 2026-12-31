import React from 'react';
import { StyleSheet, View } from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';

/** What a page shows while the account is still on its way (useStillLoading): the wheel. */
export function StillComing() {
  return <View style={styles.wait}><CourtSpinner size={28} /></View>;
}

const styles = StyleSheet.create({ wait: { paddingVertical: 60, alignItems: 'center' } });
