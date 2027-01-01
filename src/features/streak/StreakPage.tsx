import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { InkButton } from '@/components/plain/Plain';
import { SOFT, SOFT_DARK } from '@/components/ui/SoftGround';
import { usePostsOf } from '@/features/posts/useLoads';
import { localDay } from '@/features/practice/stats';
import { usePictureShare } from '@/features/share/usePictureShare';
import { stageSize } from '@/features/share/storyImage';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { font, pageIsDark, spacing, typography, wordmarkFont } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { FlameArt, flameHeight } from './FlameArt';
import { streakLine, streakNow, streakTitle } from './streak';

/** Wider than this (a computer), it stands in the middle. */
const MEASURE = 480;

/**
 * Your streak (Dec 31, owner: "Inside the flame is good for smth in the app"): opened from the streak by your name on
 * Profile. The flame is pale until you play today, with one way to do that; then it is lit with your newest photo in it,
 * and can be shared. Only you see it until you share it.
 */
export default function StreakPage() {
  const { currentUserId: me, currentUser, sessions, posts, stories, ready } = useApp();
  const insets = useSafeAreaInsets();
  const dark = pageIsDark();
  const ink = dark ? SOFT_DARK : SOFT;
  // Opened by its own address, the app holds only the newest few of your posts, and a streak counts them all.
  const own = usePostsOf(me);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const streak = useMemo(() => (me ? streakNow(me, sessions, posts, stories) : null), [me, sessions, posts, stories]);
  const here = ready && !!streak && own.state !== 'loading' && size.w > 0;
  const lit = !!streak?.today;
  useEffect(() => {
    if (!here || !lit) return undefined;
    const t = setTimeout(() => haptics.reward(), 900);
    return () => clearTimeout(t);
  }, [here, lit]);
  const { card, busy, share, onPhoto } = usePictureShare(streak?.photo ? 1 : 0, 'My streak on CourtSide');

  const foot = Math.max(insets.bottom, spacing.lg);
  // What is left over the words and the buttons is the flame's.
  const room = size.h - insets.top - 56 - 130 - 130 - foot;
  const flame = Math.max(90, Math.min(Math.min(size.w, MEASURE) * 0.6, (room * 68) / 110));
  const top = insets.top + 56 + Math.max(0, (room - flameHeight(flame)) / 2);
  const stage = stageSize();
  const u = stage.width / 360;
  const todays = streak?.photo?.day === localDay(new Date());
  return (
    <View style={[styles.page, { backgroundColor: ink.base }]} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      {!here || !streak ? <View style={styles.middle}><CourtSpinner size={34} /></View> : (
        <>
          {lit ? (
            <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.away, stage]}>
              <View ref={card} collapsable={false} style={[stage, { overflow: 'hidden' }]}>
                <FlameArt width={stage.width} height={stage.height} top={104 * u} flame={196 * u} photo={streak.photo} days={streak.days} lit still picture onPhoto={() => onPhoto(0)} />
                <Text style={{ position: 'absolute', left: 0, right: 0, top: 448 * u, textAlign: 'center', ...font('500'), fontSize: 38 * u, lineHeight: 46 * u, letterSpacing: -1.3 * u, color: SOFT.ink }}>{streakTitle(streak.days)}</Text>
                {currentUser?.handle ? <Text style={{ position: 'absolute', left: 0, right: 0, top: 498 * u, textAlign: 'center', ...font('400'), fontSize: 15 * u, lineHeight: 21 * u, color: SOFT.words }}>@{currentUser.handle}</Text> : null}
                <Text style={{ position: 'absolute', left: 0, right: 0, bottom: 44 * u, textAlign: 'center', ...wordmarkFont('700'), fontSize: 17 * u, lineHeight: 23 * u, color: SOFT.green }}>CourtSide</Text>
              </View>
            </View>
          ) : null}
          <FlameArt width={size.w} height={size.h} top={top} flame={flame} photo={streak.photo} days={streak.days} lit={lit} dark={dark} />
          <View style={[styles.words, { top: top + flameHeight(flame) + 30 }]}>
            <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.title, { color: ink.ink, fontSize: Math.min(42, (size.w - 32) / 8.3) }]}>{streakTitle(streak.days)}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, { color: ink.words }]}>{streakLine(streak)}</Text>
          </View>
          <View style={[styles.foot, { paddingBottom: foot }]}>
            {lit ? <InkButton label="Share" accessibilityLabel="Share your streak" loading={busy} onPress={() => { void share(); }} />
              : <InkButton label="Find a hit today" onPress={() => router.push('/find-hit')} />}
            {lit && todays ? <Quiet label="Done" color={ink.words} onPress={() => goBack('/profile')} />
              : lit ? <Quiet label="Add today’s photo" color={ink.words} onPress={() => router.push('/compose')} />
                : <Quiet label="I already played" color={ink.words} onPress={() => router.push('/log-session')} />}
          </View>
        </>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack('/profile')} style={({ pressed }) => [styles.close, { top: insets.top + 6 }, pressed && styles.dim]}>
        <Ionicons name="close" size={26} color={ink.words} />
      </Pressable>
      {/* The streak by your name opened this list until Dec 31: still one tap from here. */}
      <Pressable accessibilityRole="link" accessibilityLabel="Your sessions" hitSlop={8} onPress={() => router.push('/your-sessions')} style={({ pressed }) => [styles.sessions, { top: insets.top + 6 }, pressed && styles.dim]}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.quietText, { color: ink.words }]}>Your sessions</Text>
      </Pressable>
    </View>
  );
}

function Quiet({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quiet, pressed && styles.dim]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quietText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, overflow: 'hidden' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  away: { position: 'absolute', left: -5000, top: 0 },
  words: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center', gap: 8 },
  title: { ...font('500'), fontSize: 42, lineHeight: 50, letterSpacing: -1.5, textAlign: 'center' },
  line: { ...typography.body, fontSize: 17, lineHeight: 24, textAlign: 'center' },
  foot: { position: 'absolute', bottom: 0, width: '100%', maxWidth: MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  quiet: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  quietText: { ...typography.bodyStrong },
  close: { position: 'absolute', left: spacing.sm, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sessions: { position: 'absolute', right: spacing.lg, height: 44, justifyContent: 'center' },
  dim: { opacity: PRESS_DIM },
});
