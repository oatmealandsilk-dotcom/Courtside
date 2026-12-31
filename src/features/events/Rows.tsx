import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Press } from '@/components/Press';
import { Fold } from '@/components/ui/Fold';
import { colors, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { EventRow } from './EventRow';
import type { EventItem } from './model';

const SHOWN = 4;

/** The next few, and the rest a tap away in place. */
export function EventRows({ events }: { events: EventItem[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const [all, setAll] = useState(false);
  const rest = events.slice(SHOWN);
  return (
    <>
      {events.slice(0, SHOWN).map((e, i) => <EventRow key={e.key} event={e} line={i > 0} />)}
      {rest.length ? (
        <>
          <Fold open={all}>{rest.map((e) => <EventRow key={e.key} event={e} />)}</Fold>
          <Press accessibilityRole="button" onPress={() => setAll((x) => !x)} hitSlop={8} style={styles.more}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.moreWords}>{all ? 'Show fewer' : `See all ${events.length}`}</Text>
          </Press>
        </>
      ) : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  more: { alignSelf: 'flex-start', paddingVertical: 10 },
  moreWords: { ...typography.smallStrong, color: colors.text },
});
