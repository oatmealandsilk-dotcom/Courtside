import { useTheme } from '@/theme/ThemeProvider';
import React, { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';

import { courtAhead } from '@/features/onboarding/ask/courtPhotos';
import { colors } from '@/theme';

export default function AuthLayout() {
  useTheme();
  // The pages just before "Pick your court": its photo is fetched while they are answered.
  const pathname = usePathname();
  useEffect(() => { if (pathname === '/birthday' || pathname === '/agree') courtAhead(); }, [pathname]);
  return (
    // The sign-in steps (sign in, birthday, terms, setup) fade into one another rather than sliding like pages.
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade', animationDuration: 280 }} />
  );
}
