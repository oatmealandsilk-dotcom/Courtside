import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FoldList } from '@/components/ui/Fold';
import { Head, Note } from '@/features/coaching/coachesFirst/Parts';
import { DayHeading } from '@/features/hits/DayHeading';
import { byDay } from '@/features/hits/byDay';
import type { ListedHit } from '@/features/hits/listed';
import { HitCard } from '@/components/HitCard';
import { colors, spacing } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { NextUp } from './NextUp';
import { EventRows } from './Rows';
import type { EventItem } from './model';

const SHOWN = 3;

/** The top of Join: the next one you are going to, the ones after it, and what is on near you. The coaches follow it. */
export function JoinLead({ going, near }: { going: EventItem[]; near: ListedHit[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const [all, setAll] = useState(false);
  // A practice waiting on your answer comes before anything you have already said yes to.
  const first = going.find((e) => e.now) ?? going.find((e) => e.practice?.answer !== false);
  const rest = going.filter((e) => e !== first);
  const { items, starts } = byDay(all ? near : near.slice(0, SHOWN), (x) => x.hit);
  return (
    <>
      {first ? <NextUp event={first} /> : null}
      {rest.length ? <><Head title="Also going" /><EventRows events={rest} /></> : null}
      {near.length ? (
        <>
          <Head title="Near you" close={!first} action={near.length > SHOWN ? { label: all ? 'Show fewer' : `See all ${near.length}`, spoken: all ? 'Show fewer events' : `See all ${near.length} events near you`, onPress: () => setAll((x) => !x) } : undefined} />
          <FoldList items={items} keyOf={(x) => x.hit.id} render={({ hit, miles }, i) => (
            <View style={i > 0 && styles.line}><DayHeading day={starts.get(hit.id)} style={styles.day} /><HitCard flat underDay hit={hit} miles={miles} /></View>
          )} />
        </>
      ) : first ? null : <Note title="No events near you yet" line="Group hits, weekly hits and your team’s practices show here." />}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  day: { marginTop: spacing.md },
});
