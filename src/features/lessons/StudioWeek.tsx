import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PaneFade } from '@/components/PickEase';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import { Avatar, Toggle } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { useShowOpened } from '@/components/ui/useShowOpened';
import type { Coach, Lesson, LessonSetup } from '@/data/types';
import { useBarInset } from '@/features/navigation/barInset';
import { money } from '@/lib/format';
import { copyLink, shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { glowInks } from '@/components/tennis/CourtGlow';
import { withWhom } from './LessonRow';
import { Band, BandHead, BigFigure, DayBars, Figures, GlowFace, SoftButton, Title, WayRow, WeekArrows, softGreen } from './look';
import { PEOPLE_WORDS, WEEKDAYS, WEEKDAYS_LONG, addDays, dayKey, dayLong, dayWords, hoursWords, isAhead, isOn, priceWords, started, timeIn, weekdayOf } from './times';
import { useMessage } from './useMessage';
import { dayLetter, openingDay, openingWeek, studioWeeks, untilWords, usualOffer, type StudioDay } from './week';

/** Teaching days ahead that can be turned off: three weeks, as far as players can book. */
const AHEAD = 21;
/** Open times of a day on show before the rest fold under them. */
const OPEN_SHOWN = 3;

/** "Mon, Wed, Fri, 4:00 to 7:00pm", each day's own when they differ. */
export function weekWords(hours: { day: number; from: number; to: number }[]): string {
  const groups = new Map<string, number[]>();
  for (let d = 1; d <= 7; d++) {
    const words = hours.filter((h) => h.day === d).map(hoursWords).join(' and ');
    if (words) groups.set(words, [...(groups.get(words) ?? []), d]);
  }
  const span = (days: number[]) => (days.length > 2 && days[days.length - 1] - days[0] === days.length - 1 ? `${WEEKDAYS[days[0] - 1]} to ${WEEKDAYS[days[days.length - 1] - 1]}` : days.map((d) => WEEKDAYS[d - 1]).join(', '));
  return [...groups].map(([words, days]) => `${span(days)}, ${words}`).join('\n');
}

/** "Private", "Their child and a friend", "Group of 4": who comes, from the coach's side. */
const whoWords = (l: Lesson) => (!l.playerId ? 'Added by you' : l.forChild ? (l.people === 2 ? 'Their child and a friend' : l.people === 4 ? 'Their child, group of 4' : 'Their child') : PEOPLE_WORDS[l.people]);

/** The coach's link, sent or copied; `words` go with it. */
export function useCoachLink(coach: Coach) {
  const { currentUser } = useApp();
  const link = `https://app.courtsidebase.com/coach/${coach.id}${currentUser?.handle ? `?ref=${encodeURIComponent(currentUser.handle)}` : ''}`;
  const share = async (words: string) => {
    try { const said = await shareOutside(words, link); if (said) showToast({ title: 'Link copied', icon: 'checkmark-circle-outline' }); } catch { /* the share sheet was closed */ }
  };
  const copy = async () => { showToast((await copyLink(link)) ? { title: 'Link copied', body: 'Paste it in a text or your Instagram bio.', icon: 'checkmark-circle-outline' } : { title: `Copy this link: ${link}`, icon: 'link-outline', long: true }); };
  return { share, copy };
}

/**
 * The studio once the hours are set, the look "Your week" (Dec 30, 2026, owner's pick): who is next in large figures, the
 * week as bars, the picked day's lessons and open times under them, and one button that fills what is still open. The rest
 * (hours, days off, the page) is a row each below it.
 */
export function StudioWeek({ coach, setup, lessons, canList, waiting }: {
  coach: Coach; setup: LessonSetup; lessons: Lesson[];
  /** Their page is written, so it can be shown to players. */ canList: boolean;
  /** What waits for an answer: rows between the day and the button. */ waiting: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, actions } = useApp();
  const { share, copy } = useCoachLink(coach);
  const { tz } = setup;
  // Moves on by itself: "in 20 min" and the open times, while the studio stays open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const mine = useMemo(() => lessons.filter((l) => l.yours), [lessons]);
  const listed = !!coach.listed;
  const weeks = useMemo(() => studioWeeks(setup, mine, listed, now), [setup, mine, listed, now]);
  const [turned, setAt] = useState(() => openingWeek(weeks));
  // (The last week goes with the lesson that was in it.)
  const at = Math.min(turned, weeks.length - 1);
  const week = weeks[at];
  const [picked, setPicked] = useState<string | null>(null);
  const day = week.days.find((d) => d.key === picked) ?? week.days.find((d) => d.key === openingDay(week))!;
  const turn = (by: number) => { setPicked(null); setAt(at + by); };

  const next = mine.filter((l) => isOn(l) && isAhead(l, now)).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const inks = glowInks();
  const taking = listed && setup.open;

  const [listing, setListing] = useState(false);
  // On right here, not only on Your page: until then nobody can book.
  const list = async () => {
    setListing(true);
    try { await actions.saveCoachListing({ listed: true }); showToast({ title: 'Players can see your times', body: 'Share your link to fill them.', icon: 'checkmark-circle-outline' }); }
    catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' }); } finally { setListing(false); }
  };

  const nextDay = next ? dayWords(dayKey(next.startsAt, next.tz), next.tz).replace(/^To/, 'to') : '';
  const who = next ? withWhom(next, users) : null;
  const on = next && started(next, now);
  return (
    <View>
      <Band>
        {next && who ? (
          <Press accessibilityRole="link" accessibilityLabel={`${on ? 'On now' : 'Next lesson'}, ${nextDay} at ${timeIn(next.startsAt, next.tz)}, ${who.name}, ${next.place.name}`} onPress={() => router.push({ pathname: '/lesson', params: { id: next.id } })}>
            <BandHead title={on ? 'On now' : 'Next lesson'} right={on ? undefined : untilWords(next.startsAt, next.tz, now) ?? undefined} />
            <BigFigure figure={timeIn(next.startsAt, next.tz)} after={on ? `to ${timeIn(next.endsAt, next.tz)}` : nextDay} />
            <View style={styles.nextWho}>
              {next.playerId ? <GlowFace><Avatar name={who.name} seed={who.user?.avatarSeed ?? next.id} uri={who.user?.avatarUrl} size={26} /></GlowFace> : null}
              <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.nextWords, { color: inks.words }]}>{who.name}{next.playerId ? `, ${whoWords(next).replace(/^\w/, (c) => c.toLowerCase())}` : ''} · {next.place.name}</Text>
            </View>
          </Press>
        ) : (
          <View>
            <BandHead title="Next lesson" />
            <BigFigure figure="None yet" />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.nextWords, styles.nextNone, { color: inks.words }]}>{taking ? 'Share your open times and players book them here.' : 'Players can book you once your times are on.'}</Text>
          </View>
        )}
        <Figures items={[
          { figure: String(week.booked), label: 'Booked' },
          { figure: String(week.open), label: 'Still open' },
          { figure: money(week.money ?? 0), label: week.name },
        ]} />
      </Band>

      <Fold open={!taking}>
        {!listed ? (
          <View style={styles.notice}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>Players can’t see your times yet</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{canList ? 'Turn them on when you’re ready.' : 'Finish your page first, then turn them on.'}</Text>
            </View>
            {canList ? <InkButton small tone="brand" label="Turn on" accessibilityLabel="Let players see your times" loading={listing} onPress={() => { void list(); }} /> : <InkButton small tone="brand" label="Your page" onPress={() => router.push('/coach-page')} />}
          </View>
        ) : (
          <View style={styles.notice}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>You’re not taking lessons right now</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>Taking lessons is off in your hours.</Text>
            </View>
            <SoftButton label="Your hours" onPress={() => router.push('/lesson-hours')} />
          </View>
        )}
      </Fold>

      <Title right={(
        <View style={styles.key} aria-hidden>
          <View style={[styles.dot, styles.dotFull]} /><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.keyWord}>Booked</Text>
          <View style={[styles.dot, { backgroundColor: softGreen() }]} /><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.keyWord}>Open</Text>
          <WeekArrows back={at > 0 ? () => turn(-1) : undefined} on={at < weeks.length - 1 ? () => turn(1) : undefined} />
        </View>
      )}>{week.name}</Title>
      <PaneFade of={week.key}>
        <DayBars label={week.name} picked={day.key} onPick={setPicked} days={week.days.map((d) => ({
          key: d.key, top: dayLetter(d.key), full: d.booked, open: d.open.length, today: d.today,
          a11y: `${d.today ? 'Today' : dayLong(d.key)}, ${d.booked} booked, ${d.open.length} open`,
        }))} />
      </PaneFade>

      <PaneFade of={day.key}>
        <DayList day={day} setup={setup} taking={taking} name={dayWords(day.key, tz)} offerMinutes={usualOffer(setup.offers)?.minutes ?? 60} now={now}
          onShare={(t) => { void share(`I have a tennis lesson open ${dayWords(dayKey(t, tz), tz).replace(/^To/, 'to')} at ${timeIn(t, tz)}. Book it here`); }} />
      </PaneFade>

      {taking ? (
        <InkButton tone="brand" label={week.open > 1 ? `Share your ${week.open} open times` : week.open ? 'Share your open time' : 'Share your link'} onPress={() => { void share('Book a tennis lesson with me on CourtSide'); }} style={styles.go} />
      ) : null}

      {waiting}

      <Title style={styles.set}>Your setup</Title>
      <WayRow title="Your hours" line={[weekWords(setup.hours) || 'None set', setup.place.name].join('\n')} onPress={() => router.push('/lesson-hours')} />
      <DaysOff setup={setup} lessons={mine} />
      <WayRow title="Your page" line="What players read before they book you" onPress={() => router.push('/coach-page')} />
      {taking ? <WayRow last title="Your link" line="For a text or your Instagram bio" spoken="Copy your link" onPress={() => { void copy(); }} right={<Text maxFontSizeMultiplier={TextScale.CARD} style={styles.copy}>Copy</Text>} /> : null}
    </View>
  );
}

/** One day: its lessons and its open times in order, and a way to put in a lesson booked by text. */
function DayList({ day, setup, name, taking, offerMinutes, now, onShare }: { day: StudioDay; setup: LessonSetup; name: string; taking: boolean; offerMinutes: number; now: number; onShare: (time: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const [all, setAll] = useState(false);
  const { tz } = setup;
  const spare = day.open.length - OPEN_SHOWN;
  // One left over isn't worth a tap.
  const shown = all || spare < 2 ? day.open : day.open.slice(0, OPEN_SHOWN);
  const rows = [...day.lessons.map((l) => ({ at: l.startsAt, lesson: l as Lesson | null })), ...shown.map((t) => ({ at: t, lesson: null }))].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const teaches = setup.hours.some((h) => h.day === weekdayOf(day.key));
  const none = setup.daysOff.includes(day.key) ? 'You have this day off.' : !teaches ? `You don’t teach on ${WEEKDAYS_LONG[weekdayOf(day.key) - 1]}s.` : day.past ? 'No lessons that day.' : day.today ? 'Nothing more today.' : day.key > addDays(dayKey(new Date(now), tz), AHEAD) ? 'Players can’t book this far ahead yet.' : taking ? 'No open times left.' : 'No lessons yet.';
  const add = () => router.push({ pathname: '/add-lesson', params: { day: day.key } });
  return (
    <View>
      <Title right={day.past ? undefined : <TextAction small tone="brand" label="Add a lesson" onPress={add} style={styles.add} />}>{name}</Title>
      {rows.length ? rows.map((r, i) => (r.lesson
        ? <BookedRow key={r.lesson.id} lesson={r.lesson} last={i === rows.length - 1} over={Date.parse(r.lesson.endsAt) <= now} />
        : <OpenRow key={r.at} at={r.at} tz={tz} minutes={offerMinutes} last={i === rows.length - 1} onShare={() => onShare(r.at)} />))
        : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.none]}>{none}</Text>}
      {!all && spare >= 2 ? <TextAction small tone="muted" label={`Show ${spare} more open times`} onPress={() => setAll(true)} style={styles.more} /> : null}
    </View>
  );
}

function Clock({ at, tz, style }: { at: string; tz: string; style?: object }) {
  const styles = useThemedStyles(styleDefinitions);
  const words = timeIn(at, tz);
  return <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.time, style]}>{words.slice(0, -2)}<Text style={styles.half}>{words.slice(-2)}</Text></Text>;
}

function BookedRow({ lesson: l, last, over }: { lesson: Lesson; last: boolean; over: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users } = useApp();
  const { user, name } = withWhom(l, users);
  const { messaging, message } = useMessage(user, (then) => then());
  const off = !!l.cancelledBy;
  const line = off ? 'Cancelled' : [whoWords(l), l.price === null ? null : priceWords(l.price)].filter(Boolean).join(', ');
  return (
    <View style={[styles.row, last && styles.last]}>
      <Press accessibilityRole="link" accessibilityLabel={`${off ? 'Cancelled lesson' : 'Lesson'} at ${timeIn(l.startsAt, l.tz)}, ${name}. ${line}`} onPress={() => router.push({ pathname: '/lesson', params: { id: l.id } })} style={styles.rowHit}>
        <Clock at={l.startsAt} tz={l.tz} style={[off && styles.off, over && styles.over]} />
        <View aria-hidden style={(off || over) && styles.faded}><Avatar name={name} seed={user?.avatarSeed ?? l.id} uri={user?.avatarUrl} size={42} /></View>
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.name, off && styles.off]}>{name}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.small}>{line}</Text>
        </View>
      </Press>
      {user && l.playerId ? (
        <Press accessibilityRole="button" accessibilityLabel={`Message ${name}`} accessibilityState={{ busy: messaging }} onPress={() => { void message(); }} style={styles.chat}>
          <Ionicons name="chatbubble-outline" size={21} color={colors.brand} />
        </Press>
      ) : null}
    </View>
  );
}

function OpenRow({ at, tz, minutes, last, onShare }: { at: string; tz: string; minutes: number; last: boolean; onShare: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.row, last && styles.last]}>
      <Press accessibilityRole="button" accessibilityLabel={`${timeIn(at, tz)}, open. Put a lesson in it`} onPress={() => router.push({ pathname: '/add-lesson', params: { start: at, minutes: String(minutes) } })} style={styles.rowHit}>
        <Clock at={at} tz={tz} style={styles.green} />
        <View style={styles.plus}><Ionicons name="add" size={20} color={colors.brand} /></View>
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.green]}>Open</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.small}>Nobody has booked it</Text>
        </View>
      </Press>
      <SoftButton label="Share" accessibilityLabel={`Share ${timeIn(at, tz)}`} onPress={onShare} />
    </View>
  );
}

/** The teaching days of the next three weeks, each with a switch: folded under its own row. */
function DaysOff({ setup, lessons }: { setup: LessonSetup; lessons: Lesson[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [open, setOpen] = useState(false);
  const box = useShowOpened(open, 240, useBarInset());
  const [busyDay, setBusyDay] = useState<string | null>(null);
  const busy = useRef(false);
  const today = dayKey(new Date(), setup.tz);
  const teaching = Array.from({ length: AHEAD + 1 }, (_, i) => addDays(today, i)).filter((d) => setup.hours.some((h) => h.day === weekdayOf(d)) || setup.daysOff.includes(d));
  const off = teaching.filter((d) => setup.daysOff.includes(d));
  const setOff = async (day: string, next: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setBusyDay(day);
    try {
      await actions.setLessonDayOff(day, next);
      const still = lessons.filter((l) => isOn(l) && isAhead(l) && dayKey(l.startsAt, l.tz) === day).length;
      if (next && still) showToast({ title: `You still have ${still === 1 ? 'a lesson' : `${still} lessons`} that day`, body: 'Open it to cancel. Its player gets a notification.', icon: 'calendar-outline', long: true });
    } catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' }); } finally { busy.current = false; setBusyDay(null); }
  };
  if (!teaching.length) return null;
  return (
    <View ref={box} collapsable={false} style={styles.offBox}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Days off: ${off.length ? off.map(dayLong).join(', ') : 'none'}`} onPress={() => setOpen((o) => !o)} style={({ pressed }) => [styles.offHead, pressed && styles.dim]}>
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>Days off</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{off.length ? off.map((d) => dayWords(d, setup.tz)).join(', ') : 'None in the next three weeks'}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textFaint} />
      </Pressable>
      <Fold open={open}>
        {teaching.map((d) => (
          <View key={d} style={styles.offRow}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.offDay, setup.daysOff.includes(d) && styles.off]}>{dayLong(d)}</Text>
            <Toggle haptic disabled={busyDay === d} value={!setup.daysOff.includes(d)} onChange={(on) => { void setOff(d, !on); }} accessibilityLabel={`Teaching ${dayLong(d)}`} />
          </View>
        ))}
      </Fold>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  nextWho: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 4 },
  nextWords: { ...font('400'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, flexShrink: 1 },
  nextNone: { marginTop: 4 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  small: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  key: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 9, height: 9, borderRadius: 3, marginRight: 5 },
  dotFull: { backgroundColor: colors.brand },
  keyWord: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textMuted, marginRight: 10 },
  add: { paddingHorizontal: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  last: { borderBottomWidth: 0 },
  rowHit: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 9 },
  time: { ...font('600'), width: 62, fontSize: 16, lineHeight: 21, letterSpacing: -0.4, color: colors.text, fontVariant: ['tabular-nums'] },
  half: { ...font('500'), fontSize: 13, letterSpacing: -0.1 },
  green: { color: colors.brand },
  off: { ...font('400'), color: colors.textMuted, textDecorationLine: 'line-through' },
  over: { color: colors.textMuted },
  faded: { opacity: 0.55 },
  plus: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  chat: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  none: { paddingTop: spacing.xs, paddingBottom: spacing.sm },
  more: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  go: { alignSelf: 'stretch', marginTop: spacing.sm, marginBottom: spacing.md },
  set: { marginTop: 28 },
  copy: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.brand },
  offBox: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  offHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: 11 },
  offRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 48 },
  offDay: { ...typography.body, fontSize: 16, color: colors.text, flexShrink: 1 },
});
