import React from 'react';
import { Redirect } from 'expo-router';

import { NothingYet, addTournament } from '@/components/tennis/month/GoalsPage';
import { HeaderWord, Part } from '@/components/tennis/month/PlainRows';
import { TournamentRow } from '@/components/tennis/month/TheirPage';
import { upcoming } from '@/components/tennis/PlayerCard';
import { Screen } from '@/components/ui';
import { useMonthLook } from '@/features/players/month/monthLook';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';

/** Your tournaments to come, from the Tennis profile's Next tournament row. Edit opens the same step of setup it always has. */
export default function Tournaments() {
  const { currentUser } = useApp();
  const { mine } = useMonthLook();
  const list = currentUser ? upcoming(currentUser) : [];
  if (!mine) return <Redirect href="/profile-details" />;
  return (
    <Screen title="Tournaments" compactTitle onBack={() => goBack('/profile-details')} right={list.length ? <HeaderWord label="Edit" spoken="Edit your tournaments" onPress={addTournament} /> : undefined}>
      {!currentUser ? null : list.length
        ? <Part first>{list.map((t) => <TournamentRow key={t.id} t={t} onPress={addTournament} />)}</Part>
        : <NothingYet words="No tournament coming up" ask="Add one" spoken="Add a tournament" onPress={addTournament} />}
    </Screen>
  );
}
