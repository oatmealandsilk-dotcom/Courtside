import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import { pickPostMedia, type PickedMedia } from '@/components/MediaPicker';
import { Press } from '@/components/Press';
import type { ID } from '@/data/types';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayOnePage, DoneMark, type PathProps } from './DayOnePage';

/** The example month's photos: Robert's own, on the days someone might play. Always under the word "Example". */
const EXAMPLE = new Map<number, number>([
  [3, require('../../../assets/day-one/day-1.webp')], [6, require('../../../assets/day-one/day-2.webp')], [7, require('../../../assets/day-one/day-3.webp')],
  [12, require('../../../assets/day-one/day-4.webp')], [14, require('../../../assets/day-one/day-5.webp')], [17, require('../../../assets/day-one/day-6.webp')],
  [20, require('../../../assets/day-one/day-7.webp')], [24, require('../../../assets/day-one/day-8.webp')], [27, require('../../../assets/day-one/day-9.webp')],
]);

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const monthOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const monthName = (d: Date) => d.toLocaleDateString([], { month: 'long' });
const longDay = (d: Date) => d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
/** How far back a first photo can go. */
const MONTHS_BACK = 24;

/**
 * "Keep my tennis memories". A filled-in month marked Example, so it is plain what this becomes, then their own first photo
 * on its day. It is kept for them alone (a post archived from the start: actions.keepPhoto), and stays so unless they share it.
 */
export function MemoriesPath({ onBack, onDone }: PathProps) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [today] = useState(() => new Date());
  const [photo, setPhoto] = useState<PickedMedia | null>(null);
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(() => monthOf(today));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [kept, setKept] = useState<ID | null>(null);
  const going = useRef(false);

  const choose = async () => {
    const got = (await pickPostMedia(1, { photosOnly: true }).catch(() => null))?.[0];
    if (!got?.uri || got.kind !== 'photo') return;
    setError('');
    setPhoto(got);
  };
  const keep = async () => {
    if (!photo?.uri || going.current) return;
    going.current = true;
    setBusy(true);
    setError('');
    const id = await actions.keepPhoto({ uri: photo.uri, label: photo.label, orientation: photo.orientation }, day).catch(() => null);
    going.current = false;
    setBusy(false);
    if (id) setKept(id); else setError('That didn’t save. Check your connection and try again.');
  };

  if (!photo) {
    return (
      <DayOnePage
        step="memories" onBack={onBack} title="Every day you play, kept" lead="Add a photo and it lands on its day."
        note="Only you see it, unless you share it."
        main={{ label: 'Add my first photo', onPress: () => { void choose(); } }} quiet={{ label: 'Skip', onPress: () => onDone() }}
      >
        <View style={styles.top}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.month}>{monthName(today)}</Text>
          <View style={styles.tag}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.tagText}>Example</Text></View>
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel="An example month, with a photo on each of nine days">
          <Month month={monthOf(today)} picture={(n) => EXAMPLE.get(n)} />
        </View>
      </DayOnePage>
    );
  }
  const back = new Date(today.getFullYear(), today.getMonth() - MONTHS_BACK, 1);
  const earlier = month > back; const later = month < monthOf(today);
  const turn = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));
  return (
    <DayOnePage
      step={kept ? 'kept' : 'which-day'} onBack={kept || busy ? undefined : () => setPhoto(null)}
      title={kept ? 'Your first one’s in' : 'Which day was it?'}
      lead={kept ? `${longDay(day)}. Only you can see it, under Archived on your profile.` : `${longDay(day)}. Tap another day to move it.`}
      note={error || (kept ? undefined : 'Only you see it, unless you share it.')}
      main={kept ? { label: 'Done', onPress: () => onDone() } : { label: 'Keep it', onPress: () => { void keep(); }, loading: busy }}
      quiet={kept ? { label: 'Share it on my profile', onPress: () => onDone(() => actions.toggleArchivePost(kept)) } : { label: 'Pick another photo', onPress: () => { void choose(); }, disabled: busy }}
    >
      {kept ? <DoneMark /> : null}
      <View style={styles.top}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.month}>{`${kept ? 'Your ' : ''}${monthName(month)}${month.getFullYear() === today.getFullYear() ? '' : ` ${month.getFullYear()}`}`}</Text>
        {kept ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>1 day on court</Text> : (
          <View style={styles.turns}>
            <Press accessibilityRole="button" accessibilityLabel="Month before" disabled={!earlier || busy} hitSlop={8} onPress={() => turn(-1)} style={[styles.turn, !earlier && styles.off]}><Ionicons name="chevron-back" size={20} color={colors.text} /></Press>
            <Press accessibilityRole="button" accessibilityLabel="Month after" disabled={!later || busy} hitSlop={8} onPress={() => turn(1)} style={[styles.turn, !later && styles.off]}><Ionicons name="chevron-forward" size={20} color={colors.text} /></Press>
          </View>
        )}
      </View>
      <Month
        month={month} today={today}
        picture={(n) => (sameDay(new Date(month.getFullYear(), month.getMonth(), n), day) ? photo.uri : undefined)}
        onDay={kept || busy ? undefined : (d) => setDay(d)}
      />
    </DayOnePage>
  );
}

/** A month of squares, Sunday first (as the profile's own calendar has it), a photo where there is one. */
function Month({ month, today, picture, onDay }: { month: Date; today?: Date; picture: (n: number) => number | string | undefined; onDay?: (d: Date) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array.from({ length: month.getDay() }, () => null), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return (
    <View style={styles.weeks}>
      <View style={styles.week}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} maxFontSizeMultiplier={TextScale.CHROME} style={styles.weekday}>{d}</Text>)}</View>
      {weeks.map((w, i) => (
        <View key={i} style={styles.week}>
          {w.map((n, j) => {
            if (!n) return <View key={j} style={styles.gap} />;
            const date = new Date(month.getFullYear(), month.getMonth(), n, 12);
            const pic = picture(n);
            const isToday = !!today && sameDay(date, today);
            const ahead = !!today && !isToday && date > today;
            const inner = pic !== undefined
              ? <Image source={typeof pic === 'string' ? { uri: pic } : pic} style={StyleSheet.absoluteFill} contentFit="cover" transition={160} />
              : <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.number, isToday && styles.numberToday, ahead && styles.numberAhead]}>{n}</Text>;
            const look = [styles.cell, isToday && pic === undefined && styles.cellToday];
            return onDay && !ahead
              ? <Press key={j} accessibilityRole="button" accessibilityLabel={longDay(date)} accessibilityState={{ selected: pic !== undefined }} onPress={() => onDay(date)} style={look}>{inner}</Press>
              : <View key={j} style={look}>{inner}</View>;
          })}
        </View>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32, marginBottom: spacing.sm },
  month: { ...typography.heading, color: colors.text },
  small: { ...typography.small, color: colors.textMuted },
  tag: { borderRadius: corner(8), backgroundColor: colors.surfaceAlt, paddingHorizontal: 9, paddingVertical: 4 },
  tagText: { ...typography.smallStrong, color: colors.text },
  turns: { flexDirection: 'row', gap: spacing.sm },
  turn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  weeks: { gap: 5 },
  week: { flexDirection: 'row', gap: 5 },
  weekday: { ...typography.caption, letterSpacing: 0, flex: 1, textAlign: 'center', color: colors.textMuted },
  gap: { flex: 1 },
  cell: { flex: 1, minWidth: 0, aspectRatio: 0.84, borderRadius: corner(9), overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  cellToday: { borderWidth: 1.5, borderColor: colors.text },
  number: { fontSize: 14, lineHeight: 18, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  numberToday: { ...font('600'), color: colors.text },
  numberAhead: { color: colors.textFaint },
});
