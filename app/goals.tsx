import React from 'react';

import { GoalsPage, addGoal } from '@/components/tennis/month/GoalsPage';
import { HeaderWord } from '@/components/tennis/month/PlainRows';
import { Screen } from '@/components/ui';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';

/** Your goals, from the Tennis profile's Goals row. */
export default function Goals() {
  const { currentUser } = useApp();
  return (
    <Screen title="Goals" compactTitle onBack={() => goBack('/profile-details')} right={currentUser?.profile.goals.length ? <HeaderWord label="Add" spoken="Add a goal" onPress={addGoal} /> : undefined}>
      {currentUser ? <GoalsPage user={currentUser} /> : null}
    </Screen>
  );
}
