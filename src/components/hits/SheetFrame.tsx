import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DragSheet } from '@/components/DragSheet';
import { CourtTop, useCourtTop } from '@/components/hits/CourtTop';
import { formBody } from '@/components/sheet/SheetForm';
import type { HitRequest } from '@/data/types';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { colors, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * Schedule a hit's own sheet (the court photo that goes up with the page, plain lines, the button held at the foot), for
 * the screens that are the same kind of thing: a lesson booked, a coach's hours. `foot` is what stays at the bottom.
 */
export function SheetFrame({ title, place, closeSignal, onClose, onDismissed, foot, error, children }: {
  /** For a screen reader. */ title: string; place: HitRequest['place'] | null; closeSignal: number; onClose: () => void; onDismissed: () => void;
  foot?: React.ReactNode; error?: string; children: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const keyboard = useFormKeyboard();
  const court = useCourtTop();
  const [formH, setFormH] = useState(0);
  const [footH, setFootH] = useState(foot ? 0 : 1);
  return (
    <DragSheet closeSignal={closeSignal} onDismissed={onDismissed} peekFraction={0.9} slideOpen waitForFit refitAfterKeyboard contentHeight={formH && footH ? formH + footH : undefined}
      coverHeader header={<CourtTop title={title} place={place} scroll={court.scroll} tall={court.tall} onClose={onClose} />}>
      <View style={styles.body}>
        <KeyboardScrollContext.Provider value={keyboard.reveal}>
          <Animated.ScrollView ref={keyboard.scroller} onScroll={court.onScroll} scrollEventThrottle={16} style={styles.scroll} contentContainerStyle={[styles.form, { paddingTop: court.lead + spacing.xs }]} keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_w, h) => { keyboard.contentChanged(); setFormH(Math.ceil(h)); }}>
            {children}
          </Animated.ScrollView>
        </KeyboardScrollContext.Provider>
        {foot ? (
          <View style={styles.footer} onLayout={(e) => setFootH(Math.ceil(e.nativeEvent.layout.height))}>
            {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
            {foot}
          </View>
        ) : null}
      </View>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  form: { ...formBody, paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: 0 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  error: { ...typography.small, color: colors.danger, textAlign: 'center' },
});
