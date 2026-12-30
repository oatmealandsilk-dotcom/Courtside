import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { DragSheet } from '@/components/DragSheet';
import { FormTone } from '@/components/hits/formTone';
import { SheetTitle, formBody } from '@/components/sheet/SheetForm';
import { CourtGlow } from '@/components/tennis/CourtGlow';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { colors, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** How far down the sheet the glow has melted away. */
const GLOW = 300;

/**
 * A coach's sheets (their hours, a lesson, adding one): Schedule a hit's plain lines and its button held at the foot, in
 * the coach pages' look (Dec 30, "Your week"): the green and peach glow at the top, and green for what is picked.
 * `foot` is what stays at the bottom.
 */
export function SheetFrame({ title, closeSignal, onClose, onDismissed, foot, error, over, children }: {
  title: string; closeSignal: number; onClose: () => void; onDismissed: () => void;
  foot?: React.ReactNode; error?: string; /** In place of the form once it went through (HitUp). */ over?: React.ReactNode; children: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const keyboard = useFormKeyboard();
  const [formH, setFormH] = useState(0);
  const [footH, setFootH] = useState(foot ? 0 : 1);
  return (
    <DragSheet closeSignal={closeSignal} onDismissed={onDismissed} peekFraction={0.9} slideOpen waitForFit refitAfterKeyboard contentHeight={formH && footH ? formH + footH : undefined}
      ground={<View pointerEvents="none" style={styles.ground}><CourtGlow soft bleed={0} above={0} below={0} /></View>} header={<SheetTitle title={title} onClose={onClose} />}>
      <FormTone.Provider value="green">
        <View style={[styles.body, over ? styles.gone : null]}>
          <KeyboardScrollContext.Provider value={keyboard.reveal}>
            <ScrollView ref={keyboard.scroller} style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled"
              onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_w, h) => { keyboard.contentChanged(); setFormH(Math.ceil(h)); }}>
              {children}
            </ScrollView>
          </KeyboardScrollContext.Provider>
          {foot ? (
            <View style={styles.footer} onLayout={(e) => setFootH(Math.ceil(e.nativeEvent.layout.height))}>
              {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
              {foot}
            </View>
          ) : null}
        </View>
        {over}
      </FormTone.Provider>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  ground: { position: 'absolute', top: 0, left: 0, right: 0, height: GLOW },
  body: { flex: 1, minHeight: 0 },
  gone: { opacity: 0 },
  scroll: { flex: 1, minHeight: 0 },
  form: { ...formBody, paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: 0 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  error: { ...typography.small, color: colors.danger, textAlign: 'center' },
});
