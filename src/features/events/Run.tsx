import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Fold } from '@/components/ui/Fold';
import type { TeamPractice } from '@/data/types';
import { Head, LinkRow, Note } from '@/features/coaching/coachesFirst/Parts';
import { useGroupCovers } from '@/features/groups/useGroupCovers';
import { Tile } from '@/features/lessons/look';
import { GroupCards } from '@/features/messages/GroupCards';
import { ageUnknown, notKnownAdult } from '@/features/players/age';
import { PracticeRow } from '@/features/teamPractice/PracticeRow';
import { practiceKey } from '@/features/teamPractice/words';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { spacing } from '@/theme';
import { NextUp } from './NextUp';
import { EventRows } from './Rows';
import type { EventItem } from './model';

/** Run: the next thing you are running, a tap to set up another, all that is coming, your groups, and a coach's studio. */
export function Run({ run, unmarked, studio }: { run: EventItem[]; unmarked: TeamPractice[]; studio: { line: string } | null | undefined }) {
  const { feedGroups, users, currentUser, currentUserId: me } = useApp();
  const covers = useGroupCovers();
  const [choosing, setChoosing] = useState(false);
  const [first, ...rest] = run;
  const yours = feedGroups.filter((g) => g.members.some((m) => m.id === me && m.admin));
  // Only a grown-up who runs the group sets up a practice (the group page's own rule).
  const maySchedule = !!currentUser && (!notKnownAdult(currentUser) || ageUnknown(currentUser));
  const practiceFor = (id: string) => router.push({ pathname: '/schedule-practice', params: { group: id } } as never);
  const practice = () => {
    if (yours.length === 1) practiceFor(yours[0]!.id);
    else if (yours.length) setChoosing((x) => !x);
    else router.push('/group-form');
  };
  const usersById = byId(users);
  return (
    <>
      {first ? <NextUp event={first} run /> : <Note title="Nothing coming up" line="Set something up and see who’s coming here." />}
      <Head title="Set up" close={!first} />
      <View style={styles.tiles}>
        <Tile radio={false} words="Group hit" line="3 to 8 players" onPress={() => router.push({ pathname: '/hit-request/new', params: { format: 'doubles' } } as never)} />
        {maySchedule ? <Tile radio={false} on={choosing} words="Practice" line={yours.length ? 'For your group' : 'Start a group'} onPress={practice} /> : null}
        {studio ? <Tile radio={false} words="Lesson" line="With a player" onPress={() => router.push('/add-lesson' as never)} /> : null}
      </View>
      {yours.length > 1 ? (
        <Fold open={choosing}>
          <View style={styles.choose}>
            {yours.map((g) => <LinkRow key={g.id} title={g.name} href={`/schedule-practice?group=${g.id}`} spoken={`Schedule a practice for ${g.name}`} />)}
          </View>
        </Fold>
      ) : null}
      {unmarked.length ? <><Head title="Who was there?" />{unmarked.slice(0, 3).map((p, i) => <PracticeRow key={practiceKey(p)} practice={p} line={i > 0} roll />)}</> : null}
      {rest.length ? <><Head title="Coming up" /><EventRows events={rest} /></> : null}
      {yours.length ? (
        <>
          <Head title="Your groups" action={{ label: 'New group', spoken: 'Start a new group', onPress: () => router.push('/group-form') }} />
          <View style={styles.cards}><GroupCards items={yours.map((g) => ({
            key: g.id, name: g.name, look: g.look, photo: covers.get(g.id)?.uri, crop: covers.get(g.id)?.crop,
            people: g.members.flatMap((m) => (m.id !== me && usersById.get(m.id)) || []),
            line: `${g.members.length} ${g.members.length === 1 ? 'member' : 'members'}`, unread: 0, muted: false, pinned: false,
            onOpen: () => router.push(`/g/${g.id}` as never),
          }))} /></View>
        </>
      ) : null}
      {studio ? <View style={styles.studio}><LinkRow title="Coach studio" line={studio.line} href="/coach-studio" spoken={`Coach studio. ${studio.line}`} /></View> : null}
    </>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', margin: -4, marginTop: 8 },
  choose: { paddingTop: spacing.sm },
  cards: { marginTop: spacing.md },
  studio: { marginTop: spacing.lg },
});
