import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import Home from './(tabs)/index';
import { useTheme } from '@/theme/ThemeProvider';
import { colors } from '@/theme';

/**
 * One group's feed as a page of its own (Nov 28), for the iPhone with communityMapLook's DISCOVER, where the Feed tab
 * whose top row held the groups is gone (Discover is in its place): everything its members post, and what was shared to
 * it only, newest first, the same feed as the Feed's group words showed, with a back chevron. Opened by
 * openGroupFeed ("Feed" on a group's page, a post shared to a group, a group just made).
 */
export default function GroupFeed() {
  // Hears a theme change, so its own colours never lag the page's.
  useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      {id ? <Home scope={{ groupId: id }} /> : null}
    </View>
  );
}
