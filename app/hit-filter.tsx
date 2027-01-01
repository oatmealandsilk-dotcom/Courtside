import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { DragSheet } from '@/components/DragSheet';
import { Chips, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { FILTER_MILES, WHEN_WORDS, saveHitFilter, useHitFilter, type FilterLevel, type FilterWhen, type HitFilter } from '@/features/hits/hitFilter';
import { useFoundHits, useFoundPlayers } from '@/features/hits/useFindHit';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { colors, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';

const MILES = FILTER_MILES.map((m) => ({ value: String(m), label: `${m} mi`, a11y: `${m} miles` }));
const WHEN = (Object.keys(WHEN_WORDS) as FilterWhen[]).map((value) => ({ value, label: WHEN_WORDS[value] }));
const LEVEL: { value: FilterLevel; label: string }[] = [{ value: 'any', label: 'Any level' }, { value: 'mine', label: 'Around my level' }];

/**
 * Find a hit's filter, a small sheet over the list (features/hits/hitFilter). The button counts what the choices leave as
 * they are made. From the players (`for=players`) there is no day to pick.
 */
export default function HitFilterSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const { for: what } = useLocalSearchParams<{ for?: string }>();
  const players = what === 'players';
  const { currentUserId, actions } = useApp();
  const { filter: saved } = useHitFilter(currentUserId);
  const [picked, setPicked] = useState<Partial<HitFilter>>({});
  const filter: HitFilter = { ...saved, ...picked };
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const [contentH, setContentH] = useState(0);
  const { hits } = useFoundHits(filter);
  const found = useFoundPlayers(filter, players);
  const count = players ? found.length : hits.length;
  const noun = players ? 'player' : 'hit';

  const apply = () => {
    haptics.commit();
    if (currentUserId) {
      saveHitFilter(currentUserId, filter);
      if (!players && filter.miles !== saved.miles) actions.saveFreeMiles(filter.miles);
    }
    close();
  };

  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack('/find-hit')} peekFraction={0.8} waitForFit contentHeight={contentH || undefined}
      header={<SheetTitle title={players ? 'Filter players' : 'Filter hits'} onClose={close} />}>
      <ScrollView contentContainerStyle={formBody} onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        <Section title="How far you’ll go">
          <Chips label="How far you’ll go" value={String(filter.miles)} onChange={(v) => { const miles = FILTER_MILES.find((m) => String(m) === v); if (miles) setPicked((p) => ({ ...p, miles })); }} options={MILES} />
        </Section>
        {players ? null : (
          <Section title="When">
            <Chips label="When" value={filter.when} onChange={(when) => { if (when) setPicked((p) => ({ ...p, when })); }} options={WHEN} />
          </Section>
        )}
        <Section title="Level">
          <Chips label="Level" value={filter.level} onChange={(level) => { if (level) setPicked((p) => ({ ...p, level })); }} options={LEVEL} />
        </Section>
        <Submit label={count ? `Show ${count} ${noun}${count === 1 ? '' : 's'}` : `Show ${noun}s`} onPress={apply} disabled={!currentUserId} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>We’ll remember the distance and level for next time.</Text>
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  note: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
});
