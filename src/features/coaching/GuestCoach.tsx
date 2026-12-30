import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { InkButton, PlainActions, PlainWords, TextAction } from '@/components/plain/Plain';
import { rememberShareTarget } from '@/features/invite/referral';
import { spacing } from '@/theme';

/**
 * A coach's link opened by a visitor, for a coach they aren't shown: the look and the two ways in of any shared link's
 * locked page (SharedPage), never "Coach not found". A visitor isn't told which it is, a coach only players with an account
 * see or one whose page is off for now, so the words are true of both: they used to promise this coach to anyone who
 * joined (sweep Dec 29). Either way in comes back here once they are in.
 */
export function GuestCoach({ id }: { id: string }) {
  const go = async (create: boolean) => {
    await rememberShareTarget(`/coach/${encodeURIComponent(id)}`);
    router.push({ pathname: '/sign-in', params: { mode: create ? 'create' : 'sign-in' } });
  };
  return (
    <View style={styles.page}>
      <PlainWords size="xl" title="This coach isn’t showing here" body="Some coaches only show to players with an account, and some have paused their page. Joining is free." />
      <PlainActions align="start" style={styles.actions}>
        <InkButton label="Join CourtSide" onPress={() => { void go(true); }} />
        <TextAction label="Log in" onPress={() => { void go(false); }} />
      </PlainActions>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: spacing.xxl },
  actions: { marginTop: spacing.xl },
});
