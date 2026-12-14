import React, { useRef } from 'react';
import type { ScrollView } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';

import { AllDays } from '@/components/tennis/month/AllDays';
import { HeaderWord } from '@/components/tennis/month/PlainRows';
import { Screen } from '@/components/ui';
import { useMonthLook } from '@/features/players/month/monthLook';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';

/** All your days: the Tennis profile's calendar, every month of it (See all). Yours alone, and Your sessions is one tap away. */
export default function YourDays() {
  const { currentUser } = useApp();
  const { mine } = useMonthLook();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const offsetY = useSharedValue(0);
  const scrollRef = useRef<ScrollView | null>(null);
  if (!mine) return <Redirect href="/your-sessions" />;
  return (
    <Screen title="All your days" compactTitle onBack={() => goBack('/profile-details')} offsetY={offsetY} scrollRef={scrollRef} right={<HeaderWord label="Sessions" spoken="Your sessions" onPress={() => router.push('/your-sessions')} />}>
      {currentUser ? <AllDays user={currentUser} asked={/^\d{4}-\d\d-\d\d$/.test(day ?? '') ? day : undefined} offsetY={offsetY} /> : null}
    </Screen>
  );
}
