import React from 'react';
import { View } from 'react-native';

import { TheirPage } from '@/components/tennis/month/TheirPage';
import type { User } from '@/data/types';
import { firstName } from '@/features/activity/sessionTags';
import { COURT_DAYS, courtOf, layCourt } from '@/features/players/court/courtLook';
import { CourtPicture } from './CourtPicture';
import { CourtScreen } from './CourtScreen';

/** How much of their court shows, under the clock. */
const TALL = 270;

/** Someone else's Tennis profile: their court, empty (their days are theirs), then what they share. */
export function TheirCourt({ user }: { user: User }) {
  const photo = COURT_DAYS[courtOf(user)];
  return (
    <CourtScreen
      name={`${firstName(user.name)}’s court`}
      courtHeight={TALL}
      top={({ width, inset }) => (
        <View style={{ height: inset + TALL }}>
          <CourtPicture photo={photo} at={layCourt(photo, width, inset + 84).photo} height={inset + TALL} />
        </View>
      )}
    >
      <TheirPage user={user} />
    </CourtScreen>
  );
}
