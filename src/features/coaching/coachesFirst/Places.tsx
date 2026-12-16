import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Bone, Breathing } from '@/components/Skeleton';
import { spacing } from '@/theme';
import type { Shape } from './shape';

/**
 * The tab while your data is still on its way (a first open, a reload in a browser): the places of the coaches, the
 * box, the AI coach and the questions, kept at their own sizes, so nothing moves when they fill in. Which of them
 * there are is what this account had last time (./shape). Breathing, as every other page's grey outlines do (Dec 15 sweep).
 */
export function Places({ first, top, faces, ai }: Shape) {
  return (
    <Breathing>
    <View accessibilityLabel="Loading" accessibilityRole="progressbar">
      {top ? <View style={styles.link}><Bone w={96} h={12} /><Bone w={150} h={10} /></View> : null}
      {faces ? <View style={[styles.faces, top && styles.facesBelow]}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.face}>
            <Bone w={72} h={72} r={36} />
            <Bone w={44} h={12} style={styles.name} />
            <Bone w={36} h={10} style={styles.word} />
          </View>
        ))}
      </View> : null}
      {first ? <View style={[styles.first, !top && !faces && styles.firstLead]}><Bone w={170} h={14} /></View> : null}
      <Bone h={48} r={12} style={first ? styles.boxUnder : !top && !faces ? styles.boxLead : styles.box} />
      {ai ? <View style={styles.ai}><View style={styles.link}><Bone w={72} h={12} /><Bone w={150} h={10} /></View></View> : null}
      <Bone w={92} h={14} style={ai && faces ? styles.headClose : styles.head} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.row}>
          <Bone w={i === 1 ? '68%' : '86%'} h={13} />
          <View style={styles.answer}><Bone w={20} h={20} r={10} /><Bone w={i === 1 ? '40%' : '62%'} h={11} /></View>
        </View>
      ))}
    </View>
    </Breathing>
  );
}

const styles = StyleSheet.create({
  faces: { flexDirection: 'row', gap: 20, paddingTop: spacing.sm, overflow: 'hidden' },
  face: { width: 72, height: 116, alignItems: 'center' },
  name: { marginTop: 10 },
  word: { marginTop: 9 },
  facesBelow: { paddingTop: 20 },
  first: { height: 44, paddingTop: 27 },
  firstLead: { height: 28, paddingTop: 11 },
  box: { marginTop: 20 },
  boxUnder: { marginTop: spacing.md },
  boxLead: { marginTop: spacing.xs },
  link: { height: 66, justifyContent: 'center', gap: 9 },
  ai: { marginTop: spacing.sm },
  head: { marginTop: 27, marginBottom: 3 },
  headClose: { marginTop: 23, marginBottom: 3 },
  row: { paddingVertical: 18, gap: 14 },
  answer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
