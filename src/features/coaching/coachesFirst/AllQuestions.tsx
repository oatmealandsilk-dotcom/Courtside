import React, { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { FlatList, Platform, RefreshControl, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { Screen } from '@/components/ui';
import { useBarInset } from '@/features/navigation/barInset';
import { barCompact } from '@/features/navigation/barShrink';
import { isPageDragging, subscribePageDragging } from '@/features/navigation/swipeLock';
import { duck } from '@/features/posts/postsListShared';
import { goBack } from '@/lib/goBack';
import { LAYOUT } from '@/lib/useResponsive';
import { useApp } from '@/store/AppContext';
import { colors, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import type { QuestionItem } from './model';
import { Note } from './Parts';
import { QuestionRow } from './QuestionRow';
import { useAllQuestions, useNotHere } from './useCoaching';

const NONE: QuestionItem[] = [];
const keyOf = (q: QuestionItem) => q.key;
const render = ({ item, index }: { item: QuestionItem; index: number }) => <QuestionRow item={item} first={index === 0} />;

/** Coaching's "See all": every question, yours first, then everyone's a coach has answered, then the ones still waiting. Only the rows near the screen are drawn. */
export function AllQuestions() {
  useTheme();
  const { actions, error } = useApp();
  const all = useAllQuestions();
  const notHere = useNotHere();
  const questions = notHere ? NONE : all;
  const barInset = useBarInset();
  const swiping = useSyncExternalStore(subscribePageDragging, isPageDragging, () => false);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(() => { setRefreshing(true); void Promise.resolve(actions.refresh()).finally(() => setRefreshing(false)); }, [actions]);
  const retry = useCallback(() => { setRefreshing(true); void Promise.resolve(actions.retryLoad()).finally(() => setRefreshing(false)); }, [actions]);
  // The bottom bar tucks and comes back as the list moves, as under every page.
  const last = useRef({ y: -1 });
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => duck(last.current, e.nativeEvent.contentOffset.y, barCompact), []);
  return (
    <Screen title="Questions" compactTitle onBack={() => goBack('/coaches')} scroll={false} scrollsInside padded={false} unconstrained>
      <FlatList
        style={styles.list}
        data={questions}
        keyExtractor={keyOf}
        renderItem={render}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={7}
        scrollEnabled={!swiping}
        scrollEventThrottle={16}
        onScroll={onScroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingBottom: barInset + spacing.xxxl }]}
        refreshControl={Platform.OS === 'web' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.textFaint} colors={[colors.brand]} progressBackgroundColor={colors.surface} />}
        ListEmptyComponent={!notHere ? <Note title="No questions yet" line="Yours shows here once you ask one." /> : error ? <Note title="Couldn’t load the questions" line="Check your connection and try again." action={{ label: refreshing ? 'Trying…' : 'Try again', onPress: retry }} /> : <View />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  page: { width: '100%', maxWidth: LAYOUT.soloColumn, alignSelf: 'center', paddingHorizontal: spacing.lg },
});
