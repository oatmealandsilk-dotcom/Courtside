import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { InkButton, PlainActions, PlainWords, TextAction } from '@/components/plain/Plain';
import { rememberShareTarget } from '@/features/invite/referral';
import { spacing } from '@/theme';

/**
 * A coach's link opened by a visitor, for a coach they aren't shown: the words and the two ways in of any shared link's
 * locked page (SharedPage), never "Coach not found". Either way in opens this coach once they are in.
 */
export function GuestCoach({ id }: { id: string }) {
  const go = async (create: boolean) => {
    await rememberShareTarget(`/coach/${encodeURIComponent(id)}`);
    router.push({ pathname: '/sign-in', params: { mode: create ? 'create' : 'sign-in' } });
  };
  return (
    <View style={styles.page}>
      <PlainWords size="xl" title="Join CourtSide to see this coach" body="Some coaches only show to players with an account. Joining is free." />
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
