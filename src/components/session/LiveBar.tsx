import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import Reanimated, { FadeInDown, FadeOutDown, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiveDot } from '@/components/LiveDot';
import { BrandWash } from '@/components/ui';
import { KIND_LABEL } from '@/features/activity/format';
import { finishLive } from '@/features/activity/finishLive';
import { clockText, elapsedMs, livePlace, liveState, spokenClock, useLiveNow } from '@/features/activity/liveSession';
import { setLiveBarSpace } from '@/features/navigation/barInset';
import { BAR_TUCK, barCompact } from '@/features/navigation/barShrink';
import { barClearTop, usePhoneBar } from '@/features/navigation/phoneBar';
import { NEW_BAR } from '@/features/navigation/tabBarLook';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, pageIsDark } from '@/theme';
import { EASE_OUT } from '@/theme/motion';

/** The bar's own height, the gap between it and the tab bar under it, and on a computer how far it floats off the page's foot. */
const BAR_H = 56;
const GAP = 8;
const DESK_BOTTOM = 20;
/** How it comes and goes. Made once, not on each tick of its clock. */
const BAR_IN = FadeInDown.duration(280).easing(EASE_OUT);
const BAR_OUT = FadeOutDown.duration(200);

/**
 * The live session's mini bar (Oct 6), Strava's and Apple Music's: while a
 * session you started is going, a slim green bar rides just above the tab
 * bar on every page that has one, with the clock ticking, what and where,
 * and Finish. Pause sits beside it; a tap anywhere else opens the full live
 * page. Stopped at Finish and not logged yet, it says so, with "Log it".
 * A hit's clock (Dec 31) has one button instead, Back to timer: it is ended on
 * its own full screen (app/hit-clock), for you or for everyone.
 * On a computer it floats at the foot of the page instead. It tells the
 * pages how much room it takes (setLiveBarSpace), so nothing hides under it.
 */
export function LiveBar({ phone }: { phone: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { liveSession: s, actions } = useApp();
  const insets = useSafeAreaInsets();
  const state = s ? liveState(s) : 'finished';
  const now = useLiveNow(!!s && state === 'running');
  useEffect(() => {
    if (!s) return undefined;
    // Its room: over the tab bar on a phone; on a computer at the page's foot, which Screen keeps clear for it.
    setLiveBarSpace(phone ? BAR_H + GAP : BAR_H + DESK_BOTTOM);
    return () => setLiveBarSpace(0);
  }, [phone, !!s]); // eslint-disable-line react-hooks/exhaustive-deps
  // A tap on the bar opens its own page, which the bar is not on: it goes at once, without fading down under the page
  // rising (drawn once without its way out first, then the page opens). Its way out is back if it is still here.
  const hitClock = !!s?.hitId;
  const [opening, setOpening] = useState(false);
  useLayoutEffect(() => {
    if (!opening) return undefined;
    router.push(hitClock ? '/hit-clock' : '/live-session');
    const back = setTimeout(() => setOpening(false), 800);
    return () => clearTimeout(back);
  }, [opening]);
  // Over today's bar's place, or over Apple's own bar where that stands higher (an iPhone SE: phoneBar's barClearTop).
  const bar = usePhoneBar();
  const apple = bar === 'apple';
  // It follows the tab bar down as the bar tucks in on a scroll, so the gap between them never changes (Apple's bar tucks 6).
  const tuck = useAnimatedStyle(() => ({ transform: [{ translateY: phone ? interpolate(barCompact.value, [0, 1], [0, apple ? NEW_BAR.tuck : BAR_TUCK]) : 0 }] }));
  if (!s) return null;

  const ms = elapsedMs(s, now);
  const where = livePlace(s);
  const what = state === 'finished' ? 'Finished' : state === 'paused' ? 'Paused' : hitClock ? 'Your hit' : KIND_LABEL[s.kind];
  const line = where ? `${what} · ${where}` : what;
  // Finish (Log it, once finished) opens the "Log it" composer; under five minutes it asks first (finishLive).
  const finish = () => finishLive(s, actions);

  // Its coming and going on the outer view, the tuck on the inner one: one view moved by both drew the two moves over each other.
  return (
    <Reanimated.View
      pointerEvents="box-none"
      entering={BAR_IN}
      exiting={opening ? undefined : BAR_OUT}
      style={phone ? [styles.phone, { bottom: barClearTop(bar, insets.bottom) + GAP }] : styles.desk}
    >
      <Reanimated.View pointerEvents="box-none" style={[phone ? null : styles.deskRow, tuck]}>
      <View style={[styles.bar, pageIsDark() ? styles.liftDark : styles.lift]}>
        <BrandWash radius={BAR_H / 2} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${state === 'finished' ? 'Session finished' : state === 'paused' ? 'Session paused' : 'Live session'}, ${spokenClock(ms)}, ${line}. Open it`}
          onPress={() => setOpening(true)}
          style={({ pressed }) => [styles.body, pressed && styles.pressed]}
        >
          <View style={styles.dot}>
            {state === 'running' ? <LiveDot size={9} color={colors.brandInk} />
              : <Ionicons name={state === 'paused' ? 'pause' : 'checkmark'} size={13} color={colors.brandInk} />}
          </View>
          <View style={styles.words}>
            <Text style={styles.clock} numberOfLines={1}>{clockText(ms)}</Text>
            <Text style={styles.line} numberOfLines={1}>{line}</Text>
          </View>
        </Pressable>
        {state === 'finished' || hitClock ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={state === 'paused' ? 'Resume session' : 'Pause session'}
            hitSlop={6}
            onPress={() => (state === 'paused' ? actions.resumeLiveSession() : actions.pauseLiveSession())}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          >
            <Ionicons name={state === 'paused' ? 'play' : 'pause'} size={17} color={colors.brandInk} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hitClock ? 'Back to timer' : state === 'finished' ? 'Log this session' : 'Finish session'}
          // The bar's whole height, and its edge on the right: a 38-point button.
          hitSlop={{ top: 9, bottom: 9, left: 4, right: 8 }}
          onPress={hitClock ? () => setOpening(true) : finish}
          style={({ pressed }) => [styles.finish, pressed && styles.pressed]}
        >
          <Text style={styles.finishText}>{hitClock ? 'Back to timer' : state === 'finished' ? 'Log it' : 'Finish'}</Text>
        </Pressable>
      </View>
      </Reanimated.View>
    </Reanimated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  phone: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 14, zIndex: 29 },
  desk: { position: 'absolute', left: 0, right: 0, bottom: DESK_BOTTOM, alignItems: 'center', paddingHorizontal: 16, zIndex: 29 },
  deskRow: { width: '100%', alignItems: 'center' },
  bar: { width: '100%', maxWidth: 440, height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', paddingRight: 8, overflow: 'hidden' },
  // The tab bar's own soft shadow, so the two read as one dock.
  lift: { boxShadow: '0px 8px 22px rgba(0, 0, 0, 0.16)' },
  liftDark: { boxShadow: '0px 8px 22px rgba(0, 0, 0, 0.4)' },
  body: { flex: 1, minWidth: 0, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18 },
  dot: { width: 14, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 1 },
  clock: { ...font('700'), fontSize: 17, lineHeight: 21, letterSpacing: -0.2, color: colors.brandInk, fontVariant: ['tabular-nums'] },
  line: { ...font('500'), fontSize: 12, lineHeight: 15, color: `${colors.brandInk}D1` },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: `${colors.brandInk}29`, marginRight: 8 },
  finish: { height: 38, paddingHorizontal: 16, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandInk },
  finishText: { ...font('700'), fontSize: 14, color: colors.brand },
  pressed: { opacity: PRESS_DIM },
});
