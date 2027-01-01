import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useNavigation } from 'expo-router';

import { PageSwipeBack, type SidewaysSwipe } from '@/components/PageSwipeBack';

/** Where a page has sideways drags of its own (the courts, the map), only one from this close to the left edge goes back. */
export const EDGE = 40;

/**
 * An iPhone's swipe back on a page with steps of its own (sign-up; Dec 31, owner: "I swiped backwards to the right and it
 * just took me out of the sign up"). `onBack` goes one step back, as the page's own chevron does; left out, on a first
 * step, a swipe does nothing. The phone's own swipe closes the whole page, so useStaysPut turns it off beside this.
 * Android has its Back (useAndroidBack), and a browser its own (useBrowserBack).
 */
export function StepSwipe({ onBack, edgeOnly = false, sideways, ground, children }: {
  onBack?: () => void;
  edgeOnly?: boolean;
  /** The page has sideways drags of its own (the courts, CourtPick): told each one, and goes back by itself. */
  sideways?: React.RefObject<SidewaysSwipe | null>;
  /** Shows at the left as the page leans with the finger; the page's own colour when left out. */
  ground?: string;
  children: React.ReactNode;
}) {
  if (Platform.OS !== 'ios') return <>{children}</>;
  return <Swipe onBack={onBack} edgeOnly={edgeOnly} sideways={sideways} ground={ground}>{children}</Swipe>;
}

function Swipe({ onBack, edgeOnly, sideways, ground, children }: { onBack?: () => void; edgeOnly: boolean; sideways?: React.RefObject<SidewaysSwipe | null>; ground?: string; children: React.ReactNode }) {
  const nowhere = useSharedValue(!onBack);
  useEffect(() => { nowhere.value = !onBack; }, [nowhere, !onBack]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={[styles.fill, ground ? { backgroundColor: ground } : null]}>
      <PageSwipeBack own sideways={sideways} edge={0} within={edgeOnly ? EDGE : undefined} standDown={nowhere} onBack={() => onBack?.()}>{children}</PageSwipeBack>
    </View>
  );
}

/**
 * While `stay`, the iPhone's own swipe back does not close this page. Signing up from an app already open (Add an account,
 * or after logging out) leaves the app's pages under setup, and a swipe dropped a new account onto them with no way back in.
 * Turned off on setup's group as well as on the page: the page is alone in the group, so it is the group that would go.
 */
export function useStaysPut(stay = true): void {
  const navigation = useNavigation();
  useEffect(() => {
    if (Platform.OS !== 'ios' || !stay) return undefined;
    const group = navigation.getParent();
    navigation.setOptions({ gestureEnabled: false });
    group?.setOptions({ gestureEnabled: false });
    return () => {
      navigation.setOptions({ gestureEnabled: true });
      group?.setOptions({ gestureEnabled: true });
    };
  }, [navigation, stay]);
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
