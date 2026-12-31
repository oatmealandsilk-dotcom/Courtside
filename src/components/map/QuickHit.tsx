import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InkButton, TextAction } from '@/components/plain/Plain';
import { ChipStrip, Chips } from '@/components/sheet/SheetForm';
import { useToday } from '@/components/tennis/month/useDays';
import type { HitRequest } from '@/data/types';
import { EVERYONE_FRIENDS_LINE, spotsFor } from '@/features/hits/audience';
import { groupBars } from '@/features/hits/groupHit';
import { anytimeOn } from '@/features/hits/anytime';
import { otherClockLine } from '@/features/hits/courtClock';
import { FORMAT_LABEL, daysAhead, hitShort } from '@/features/hits/format';
import { markJustPosted } from '@/features/hits/hitTips';
import { useJoinHit } from '@/features/hits/useJoinHit';
import { notKnownAdult } from '@/features/players/age';
import { clockWords } from '@/features/players/openToHit';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, radius, spacing, typography } from '@/theme';

/** The hours the full hit sheet offers (app/hit-request/new.tsx): 6am to 9pm, on the hour. */
const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
/** A start today is offered while it is at least this far ahead (the full sheet's own lead). */
const LEAD_MS = 10 * 60_000;
/** Another day: the times people book most, morning to evening; 6pm first picked. */
const LATER = [8, 10, 12, 17, 18, 19];
const LATER_PICK = 18;
/** The time row's "Anytime": the day alone, the time settled in the hit's chat (features/hits/anytime). */
const ANYTIME = -1;
/** Today: the next few hours still ahead. */
const TODAY_COUNT = 5;
const FORMATS: HitRequest['format'][] = ['singles', 'doubles', 'hit'];

const aheadToday = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.getTime() >= Date.now() + LEAD_MS; };
const hourWords = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return clockWords(d); };

/** What the quick step posted, for the card's "Scheduled · Tomorrow 6pm". */
export interface QuickPosted { id: string; when: string }

/**
 * Post a hit at this court from its card, in a tap or two (Dec 16, owner: "It should be easy not only to join a hit but
 * to schedule one as well"). The court is already where; a day (Today while there is time left, Tomorrow, the next two),
 * a time (today the next few hours ahead, another day the usual ones, 6pm first) and the game (Singles, Doubles, Just
 * hitting) are picked, each already set to the likeliest, so Schedule alone posts it. Everything else is the full hit
 * sheet's own default: your level (around your rating, as the sheet starts), one spot (three for doubles), for everyone
 * nearby (a teen's for the friends who follow them, as the hit sheet says). The same postHit as that sheet, so the
 * server's rules hold. Other time and More options open that sheet, this court chosen. Someone else's hit here at
 * the same time and game is offered first ("I'm in"), so the court doesn't get two half-empty hits.
 *
 * The quick step comes as two parts for the card: `body` for its scrolling middle, `foot` (Schedule, More options) for its
 * fixed foot, so the button is never scrolled out of reach on a short phone or with big text.
 */
export function useQuickHit({ place, here, onPosted, onCancel, onMore }: { place: HitRequest['place']; /** The open hits at this court, to spot one already up at the time picked. */ here: HitRequest[]; onPosted: (p: QuickPosted) => void; onCancel: () => void; /** The full hit form: with the game picked here, and the day and time (as `startsAt`), which its look E starts on. */
  onMore: (format: HitRequest['format'], startsAt?: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, actions, feedGroups } = useApp();
  // Counted again from the new today when the date changes with the step open.
  const date = useToday();
  const days = useMemo(() => Array.from({ length: 4 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), [date]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = useMemo(() => HOURS.filter(aheadToday).slice(0, TODAY_COUNT), [date]); // eslint-disable-line react-hooks/exhaustive-deps
  // (A time picked last night for the day that is now today stays among today's.)
  const timesFor = (d: number) => (d !== 0 ? LATER : gone && aheadToday(hour) && !today.includes(hour) ? [...today, hour].sort((a, b) => a - b) : today);
  const pickFor = (d: number) => (d === 0 ? today[0] : LATER_PICK);
  // The day picked, kept as counted from the day the step opened, so past midnight it is still the same date.
  const [openedOn] = useState(() => days[0]);
  const gone = daysAhead(days[0], openedOn);
  const [dayKept, keepDay] = useState(today.length ? 0 : 1);
  const day = Math.min(days.length - 1, Math.max(0, dayKept - gone));
  const setDay = (d: number) => keepDay(d + gone);
  const [hour, setHour] = useState(() => pickFor(today.length ? 0 : 1));
  const [format, setFormat] = useState<HitRequest['format']>('singles');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const rating = currentUser?.profile.rating;
  const teen = !!currentUser && notKnownAdult(currentUser);
  const start = hour === ANYTIME ? anytimeOn(days[day]) : new Date(days[day]); if (hour !== ANYTIME) start.setHours(hour, 0, 0, 0);
  const when = hitShort(start.toISOString());
  // Someone else's hit here at the same hour and game with a spot free: joining it beats posting a twin.
  const twin = here.find((h) => new Date(h.startsAt).getTime() === start.getTime() && h.format === format
    && h.authorId !== currentUserId && !(currentUserId && h.joinedIds.includes(currentUserId)) && spotsFor(h, currentUserId ?? null) > 0 && !groupBars(h, currentUserId, feedGroups));
  const dayLabel = (i: number) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : days[i].toLocaleDateString([], { weekday: 'short' }));
  const pickDay = (v: string | undefined) => {
    const i = Number(v);
    if (v === undefined || i === day) return;
    haptics.untap(); setDay(i); setError('');
    if (hour !== ANYTIME && !timesFor(i).includes(hour)) setHour(pickFor(i));
  };
  const pickTime = (v: number | 'other') => {
    // (Other time… opens the full form, so it waits while this one is going up, as More options does.)
    if (v === 'other') { if (!saving) onMore(format, start.toISOString()); return; }
    if (v !== hour) { haptics.untap(); setHour(v); setError(''); }
  };
  const pickFormat = (f: HitRequest['format'] | undefined) => { if (f && f !== format) { haptics.untap(); setFormat(f); } };
  // (Cancel and More options wait while it is going up: it was scheduled after "Cancel" all the same, or twice.)
  const post = async () => {
    if (saving) return;
    // Left open a while, a time today may have gone by: the full sheet's own rule and words.
    if (start.getTime() < Date.now() - 30 * 60_000) { setError('That time has passed. Pick a later one.'); return; }
    setSaving(true); setError('');
    try {
      const step = currentUser?.profile.skillSystem === 'UTR' ? 1 : 0.5;
      const id = await actions.postHit({
        startsAt: start.toISOString(), place, format, spots: format === 'doubles' ? 3 : 1,
        levelMin: rating ? Math.max(1, rating - step) : undefined,
        // The database keeps levels from 1 to 16.5 (the full sheet's own cap).
        levelMax: rating ? Math.min(16.5, rating + step) : undefined,
      });
      // No id: not signed in (the website's guest), asked to make an account instead.
      if (!id) { setSaving(false); return; }
      markJustPosted(id);
      setSaving(false);
      onPosted({ id, when });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t schedule. Try again.');
      setSaving(false);
    }
  };
  // A court in another time zone: the times above are the phone's own.
  const courtClock = otherClockLine(start.toISOString(), place);
  const levelWords = rating ? `Around ${rating.toFixed(1)}, your level` : 'Any level';
  const body = (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header">Schedule a hit here</Text>
        <TextAction small tone="muted" label="Cancel" accessibilityLabel="Cancel scheduling a hit" onPress={() => { if (!saving) onCancel(); }} />
      </View>
      {/* Day, time, game: each row says what it is by its words, so no heading sits over them. */}
      <Chips soft label="Day" value={String(day)} onChange={pickDay}
        options={days.flatMap((d, i) => (i === 0 && !today.length ? [] : [{ value: String(i), label: dayLabel(i), a11y: i > 1 ? d.toLocaleDateString([], { weekday: 'long' }) : undefined }]))} />
      <ChipStrip<number | 'other'> soft inCard reveal label="Start time" value={hour} onChange={pickTime}
        options={[...timesFor(day).map((h) => ({ value: h as number | 'other', label: hourWords(h) })), { value: ANYTIME, label: 'Anytime', a11y: 'Anytime that day' }, { value: 'other', label: 'Other time…', a11y: 'Other time: opens the full hit form' }]} />
      <Chips soft fill label="Game" value={format} onChange={pickFormat} options={FORMATS.map((f) => ({ value: f, label: FORMAT_LABEL[f] }))} />
      {courtClock ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.fine} accessibilityLiveRegion="polite">{courtClock}</Text> : null}
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.fine}>{`${levelWords} · ${format === 'doubles' ? '3 players' : '1 player'} needed${teen ? `. ${EVERYONE_FRIENDS_LINE}` : ''}`}</Text>
      {twin ? <Twin hit={twin} /> : null}
      {error ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
  const foot = (
    <View style={styles.actions}>
      <InkButton label={`Schedule · ${when}`} accessibilityLabel={`Schedule: ${FORMAT_LABEL[format]}, ${when}`} loading={saving} onPress={() => { void post(); }} style={styles.post} />
      <TextAction small tone="brand" label="More options" accessibilityLabel="More options: the full hit form" onPress={() => { if (!saving) onMore(format, start.toISOString()); }} style={styles.more} />
    </View>
  );
  return { body, foot };
}

/** "Someone's already up for this": the hit at the same time and game here, with I'm in beside it. */
function Twin({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { join, busy } = useJoinHit(hit);
  return (
    <View style={styles.twin} accessibilityLiveRegion="polite">
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.twinText}>{`Already up here: ${FORMAT_LABEL[hit.format]} · ${hitShort(hit.startsAt)}`}</Text>
      <InkButton small label="I’m in" loading={busy} accessibilityLabel={`I’m in: the hit here ${hitShort(hit.startsAt)}`} onPress={() => { void join(); }} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 44, marginRight: -spacing.sm },
  title: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
  fine: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  twin: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, marginHorizontal: -spacing.md, borderRadius: radius.md, backgroundColor: colors.brandDim },
  twinText: { ...typography.small, lineHeight: 18, color: colors.text, flex: 1 },
  error: { ...typography.small, lineHeight: 18, color: colors.danger },
  actions: { gap: 2, paddingHorizontal: spacing.lg },
  post: { alignSelf: 'stretch' },
  more: { alignSelf: 'center' },
});
