import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { runOnJS, useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { Collapse } from '@/components/ui/Collapse';
import { HeightGlide } from '@/components/ui/HeightGlide';
import type { User } from '@/data/types';
import { monthsBack, type Month } from '@/features/players/month/month';
import { countParts, monthName, type KeyPart } from '@/features/players/month/words';
import { StillComing } from '@/components/StillComing';
import { useLoadFailed, useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { WeekRow } from './Calendar';
import { DayPart, logOn } from './DayPart';
import { KeyLine } from './DaysHead';
import { useMonthTones, type MonthTones } from './tones';
import { useDays, usePostsChecked, useToday, type Days } from './useDays';
import { useJustLogged } from './useJustLogged';

/** Months drawn as the page opens, and how many more each time its end comes near. */
const FIRST = 3;
const MORE = 2;

/**
 * Every day of yours this phone holds, a month at a time with the newest first. A tap on a day opens it under its
 * week, and again closes it. Months further down are drawn as you come to them.
 */
export function AllDays({ user, asked, offsetY }: { user: User; asked?: string; offsetY: SharedValue<number> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { sessions, actions } = useApp();
  const loading = useStillLoading();
  const failed = useLoadFailed();
  const tones = useMonthTones();
  const today = useToday();
  const days = useDays(user.id, today);
  const checked = usePostsChecked(user.id);
  // Older days' photos: your posts from before the last two months come down when this page opens, not before.
  const { loadPostsOf } = actions;
  useEffect(() => { void loadPostsOf(user.id).catch(() => false); }, [user.id, loadPostsOf]);

  const months = useMemo(() => monthsBack(days.things, today), [days.things, today]);
  const [open, setOpen] = useState<string | null>(asked && asked <= today ? asked : null);
  const pick = useCallback((day: string) => setOpen((was) => (was === day ? null : day)), []);
  const logToday = useCallback(() => logOn(), []);
  useJustLogged(user.id, sessions, setOpen);

  // Opened on a day further back: the months down to it are there from the first frame.
  const down = open ? months.findIndex((m) => m.key === open.slice(0, 7)) + 1 : 0;
  const [drawn, setDrawn] = useState(Math.max(FIRST, down));
  const { height } = useWindowDimensions();
  const tall = useSharedValue(0);
  const more = useCallback(() => setDrawn((n) => n + MORE), []);
  const whole = drawn >= months.length;
  useAnimatedReaction(
    // The height itself, while its end is near: more are asked for once at each height, until the end is out of reach.
    () => (tall.value > 0 && offsetY.value + height * 2 > tall.value ? tall.value : 0),
    (near, was) => { if (near && near !== was && !whole) runOnJS(more)(); },
    [height, more, whole],
  );
  const shown = months.slice(0, Math.max(drawn, down));
  if (loading && !days.things.size) return failed ? <StillComing /> : null;
  return (
    <View onLayout={(e) => { tall.value = e.nativeEvent.layout.height; }}>
      {shown.map((m, i) => (
        <View key={m.key} style={i ? styles.month : styles.first}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{monthName(m.key, today)}</Text>
          <KeyLine parts={summary(m)} tones={tones} />
          <View style={styles.grid}>
            {m.weeks.map((week, k) => <Week key={k} week={week} days={days} today={today} open={open && week.includes(open) ? open : null} tones={tones} checked={checked} onPick={pick} onToday={logToday} />)}
          </View>
        </View>
      ))}
    </View>
  );
}

/** "12 days, 3 won, 2 lost"; a month with no tennis in it says so. */
function summary({ counts }: Month): KeyPart[] {
  if (!counts.days) return [{ text: 'No days on court' }, ...(counts.gym ? [{ mark: 'gym' as const, text: `${counts.gym} ${counts.gym === 1 ? 'workout' : 'workouts'}` }] : [])];
  return [{ text: `${counts.days} ${counts.days === 1 ? 'day' : 'days'}` }, ...countParts(counts).filter((p) => p.mark !== 'court')];
}

/** A week, with the day you tapped unfolding under it. */
const Week = React.memo(function Week({ week, days, today, open, tones, checked, onPick, onToday }: { week: (string | null)[]; days: Days; today: string; open: string | null; tones: MonthTones; checked: boolean; onPick: (day: string) => void; onToday: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  // The day keeps its words while its part folds shut.
  const last = useRef(open);
  if (open) last.current = open;
  return (
    <View>
      <WeekRow week={week} days={days} today={today} chosen={open} tones={tones} onPick={onPick} onToday={onToday} />
      <Collapse open={!!open}>
        {last.current ? (
          <View style={styles.open}>
            <HeightGlide><DayPart key={last.current} day={last.current} today={today} days={days} tones={tones} checked={checked} /></HeightGlide>
          </View>
        ) : null}
      </Collapse>
    </View>
  );
});

const styleDefinitions = StyleSheet.create({
  first: { marginTop: 2 },
  month: { marginTop: 18 },
  title: { ...typography.title, lineHeight: 26.33, color: colors.text },
  grid: { marginTop: 8 },
  // Set off from the weeks above and below by the page's hairlines, as on the Tennis profile.
  open: { marginTop: 6, marginBottom: 8, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
