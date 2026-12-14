import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Bone } from '@/components/Skeleton';
import { spacing } from '@/theme';

/**
 * The tab while your data is still on its way (a first open, a reload in a browser): the places of the coaches, the
 * box, the AI coach and the questions, kept at their own sizes, so nothing moves when they fill in.
 */
export function Places() {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar">
      <View style={styles.faces}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.face}>
            <Bone w={72} h={72} r={36} />
            <Bone w={44} h={12} style={styles.name} />
            <Bone w={36} h={10} style={styles.word} />
          </View>
        ))}
      </View>
      <Bone h={48} r={12} style={styles.box} />
      <View style={styles.ai}><Bone w={72} h={12} /><Bone w={150} h={10} /></View>
      <Bone w={92} h={14} style={styles.head} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.row}>
          <Bone w={i === 1 ? '68%' : '86%'} h={13} />
          <View style={styles.answer}><Bone w={20} h={20} r={10} /><Bone w={i === 1 ? '40%' : '62%'} h={11} /></View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  faces: { flexDirection: 'row', gap: 20, paddingTop: spacing.sm, overflow: 'hidden' },
  face: { width: 72, height: 116, alignItems: 'center' },
  name: { marginTop: 10 },
  word: { marginTop: 9 },
  box: { marginTop: 20 },
  ai: { height: 74, justifyContent: 'center', gap: 9 },
  head: { marginTop: 23, marginBottom: 3 },
  row: { paddingVertical: 18, gap: 14 },
  answer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
