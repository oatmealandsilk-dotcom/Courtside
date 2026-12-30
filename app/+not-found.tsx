import React from 'react';
import { Platform } from 'react-native';
import { Redirect, usePathname } from 'expo-router';

import { StillComing } from '@/components/StillComing';
import { EmptyState, Screen } from '@/components/ui';
import { goBack } from '@/lib/goBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { wayOn } from '@/lib/wayOn';
import { useApp } from '@/store/AppContext';

/**
 * An address the app has no page for (an old link, a typo). Without this file expo-router draws its own developer page
 * ("Unmatched Route", a sitemap), and on the website the green loading screen never left it (found on the live site,
 * Dec 14).
 *
 * On the website a player is told so, with a way on: they were put on Community without a word before, as if the link
 * had meant that. A visitor, or someone still setting up, goes to the start page, as a first open does, and so does everyone on a phone, where
 * the addresses that come back from a login or an email land here too.
 */
export default function NotFound() {
  const { currentUserId, isGuest, onboardingComplete, ready } = useApp();
  const loading = useStillLoading();
  // The site's front page by its file's name (courtsidebase.com/index.html) is the front page; so is /feed, the name people type.
  const front = /^\/(index(\.html)?|feed)\/?$/.test(usePathname());
  // Whose page this is shows only once the account has come: a player's first opening on a browser counted as "still setting
  // up" until then, and went to Community (sweep Dec 30).
  if (Platform.OS !== 'web' || front || (ready && !loading && (!currentUserId || isGuest || !onboardingComplete))) return <Redirect href="/" />;
  return (
    <Screen title="" compactTitle onBack={() => goBack()}>
      {loading ? <StillComing /> : <EmptyState title="This page isn’t here" body="The link may be old, or typed wrong." action={wayOn.community} />}
    </Screen>
  );
}
