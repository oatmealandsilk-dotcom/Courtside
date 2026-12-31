import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Press } from '@/components/Press';
import { DragSheet } from '@/components/DragSheet';
import { Fold } from '@/components/ui/Fold';
import { openToHitNote } from '@/components/UpToday';
import { ChipStrip, Chips, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { onTeenMap } from '@/features/players/mapPrivacy';
import { ageUnknown } from '@/features/players/age';
import { HIT_MILES, asHitMiles, clockWords, endOfToday, isOpenToHit, onTheMinute, tillLabel, todayAt } from '@/features/players/openToHit';
import { useCheckIn, useOpenToHitToggle } from '@/features/players/useLocationToggle';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { appleWouldAsk } from '@/lib/geo';
import { goBack } from '@/lib/goBack';

/** The quick picks for "Until", "Pick a time" for any other, and "keep": the time your ring has now, when it is none of the others. */
type Until = 'keep' | 'two-hours' | 'six' | 'nine' | 'midnight' | 'time';
type Distance = 'any' | `${(typeof HIT_MILES)[number]}`;

/** How far ahead the time picker reaches: past midnight and through the next morning. */
const PICKER_HOURS = 18;
/** A quick pick is offered only while it is at least this far ahead. */
const LEAD_MS = 15 * 60_000;
/** What the time strip adds to the form: its chips, their margin and the section's gap. */
const PICKER_H = 32 + 4 + spacing.sm;
/** "2 hours" lands on a quarter hour. */
const QUARTER_MS = 15 * 60_000;
const HALF_HOUR_MS = 30 * 60_000;

/**
 * Holding your own ring in Community's Open to hit row, or tapping the "till
 * midnight" under it (Oct 5, owner: "I think holding is better for edit"):
 * until when you are open (2 hours, till 6pm, till 9pm, till midnight, or
 * any half hour you pick from one strip) and how far you'd go for a hit (5,
 * 10 or 25 miles, or any). The button says what it does: "I'm free till 9pm"
 * puts your ring on when it is off; "Save" keeps it on with the change, with
 * a quiet "Turn off" under it. The distance is shown on your card to players
 * farther away, with a friendly line; it never hides you from anyone. A tap
 * on the ring itself still just turns it on (till midnight) or off.
 */
export default function OpenToHitSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, teenMap } = useApp();
  const toggleOpen = useOpenToHitToggle();
  const checkIn = useCheckIn();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  // The moment the sheet opened: the quick picks and the picker's times are worked out from it.
  const [opened] = useState(() => new Date());
  // Now, moved on twice a minute while the sheet is open, so the line at the top always says what the button will save.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  // Your ring as the sheet opened: on or off, and its time when on (on the minute, to compare with the picks).
  const [wasOn] = useState(() => !!currentUser && isOpenToHit(currentUser));
  const [currentAt] = useState(() => (currentUser && isOpenToHit(currentUser) ? new Date(currentUser.openToHitUntil!) : null));
  const current = currentAt ? onTheMinute(currentAt) : null;
  const six = todayAt(18);
  const nine = todayAt(21);
  const ahead = (d: Date) => d.getTime() - opened.getTime() >= LEAD_MS;

  // Every half hour the picker offers, in one strip: from the next one, on through the night.
  const slots = useMemo(() => {
    const first = new Date(Math.ceil((opened.getTime() + 60_000) / HALF_HOUR_MS) * HALF_HOUR_MS);
    return Array.from({ length: PICKER_HOURS * 2 }, (_, i) => new Date(first.getTime() + i * HALF_HOUR_MS));
  }, [opened]);

  // Starts on what you have now: one of the quick picks when it is one, else
  // your own time as its own chip ("Till 6:47pm"), kept exactly as it is
  // until another is tapped; with your ring off, till midnight (what a tap gives).
  const [until, setUntil] = useState<Until>(() => {
    if (!current) return 'midnight';
    if (current.getTime() === onTheMinute(endOfToday()).getTime()) return 'midnight';
    if (current.getTime() === six.getTime() && ahead(six)) return 'six';
    if (current.getTime() === nine.getTime() && ahead(nine)) return 'nine';
    return 'keep';
  });
  // Its chip stays in the row once another is tapped, so you can go back to it.
  const [startedOnKeep] = useState(until === 'keep');
  // "Pick a time" starts on your own time when it is one of its own (on the hour or half past, and
  // not midnight, which has its own chip), else the first one.
  const [slot, setSlot] = useState(() => {
    if (!current || until === 'midnight') return 0;
    const at = slots.findIndex((d) => d.getTime() === current.getTime());
    return at < 0 ? 0 : at;
  });

  const [distance, setDistance] = useState<Distance>(() => {
    const m = asHitMiles(currentUser?.openToHitMiles);
    return m ? (String(m) as Distance) : 'any';
  });
  const [saving, setSaving] = useState(false);
  const turningOff = useRef(false);
  // Opened only as tall as the form (it grows when "Pick a time" opens the picker).
  const [contentH, setContentH] = useState(0);
  // The form without the picker: opening it, the sheet rises by the picker's height in the same moment, rather than
  // once it is all there (the button sat half off the foot till then).
  const shortH = useRef(0);
  if (until !== 'time' && (!shortH.current || contentH < shortH.current)) shortH.current = contentH;
  const sheetH = until === 'time' && shortH.current ? Math.max(contentH, shortH.current + PICKER_H) : contentH;

  /** The moment chosen: what the line at the top says, and what the button saves. */
  const untilAt = (): Date => {
    // Two hours from now, up to the next quarter hour ("till 7:45pm", never "till 7:38pm").
    if (until === 'two-hours') return new Date(Math.ceil((now + 2 * 3_600_000) / QUARTER_MS) * QUARTER_MS);
    if (until === 'six') return six;
    if (until === 'nine') return nine;
    if (until === 'midnight') return new Date(endOfToday());
    if (until === 'keep' && currentAt) return currentAt;
    return slots[slot] ?? slots[0];
  };
  const chosen = untilAt();
  const miles = distance === 'any' ? null : Number(distance);
  const tillWords = tillLabel(chosen.toISOString()) ?? `till ${clockWords(chosen)}`;
  const summary = [tillWords, miles ? `within ${miles} mi` : 'any distance'].join(' · ');
  const past = chosen.getTime() <= Date.now();
  // A teen's ring (and so their distance) is seen only by friends who follow each other with them (migration 78).
  const teen = onTeenMap(currentUser, teenMap);

  const save = async () => {
    if (!currentUser || saving || turningOff.current) return;
    const at = chosen;
    if (at.getTime() <= Date.now()) return;
    setSaving(true);
    const on = await toggleOpen(true, { until: at.toISOString(), miles });
    setSaving(false);
    if (!on) return;
    haptics.commit();
    // Open, but not on the map: say so, with the one tap that fixes it (Check in, migration 189).
    if (!checkIn.on) {
      // Its Up to hit button only when that tap would not bring Apple's location question (Apple 5.1.1(iv), Nov 12).
      const leads = !(await appleWouldAsk());
      showToast({
        title: 'You’re up to hit',
        body: openToHitNote(currentUser),
        icon: 'navigate-outline',
        ...(leads ? { action: { label: 'Show my pin', onPress: checkIn.press } } : {}),
      });
    }
    close();
  };
  const turnOff = async () => {
    // Once only: a second tap while it is on its way sends nothing more (held quietly, so Save never reads "Saving…").
    if (saving || turningOff.current) return;
    turningOff.current = true;
    haptics.tap();
    await toggleOpen(false);
    close();
  };

  // A time in the strip that is one of the quick picks (6pm, 9pm, midnight, or your own time): that
  // chip lights for it, never "Pick a time", so one moment is never offered as two different choices.
  const chipAt = (d: Date): Until | null => {
    const t = d.getTime();
    if (t === onTheMinute(endOfToday()).getTime()) return 'midnight';
    if (t === six.getTime() && ahead(six)) return 'six';
    if (t === nine.getTime() && ahead(nine)) return 'nine';
    if (startedOnKeep && current && t === current.getTime()) return 'keep';
    return null;
  };
  const lit: Until = until === 'time' ? (chipAt(slots[slot] ?? slots[0]) ?? 'time') : until;
  const pick = (v: Until | undefined) => {
    if (!v) return;
    // "Pick a time" is for any other time: it opens on the first half hour that isn't a chip already.
    if (v === 'time' && chipAt(slots[slot] ?? slots[0])) {
      const free = slots.findIndex((d) => !chipAt(d));
      if (free >= 0) setSlot(free);
    }
    setUntil(v);
  };

  // Your own time, when it is none of the quick picks: kept as it is unless you pick another.
  const keepWords = current ? (tillLabel(current.toISOString()) ?? `till ${clockWords(current)}`) : null;
  const quick: { value: Until; label: string }[] = [
    ...(keepWords && startedOnKeep ? [{ value: 'keep' as const, label: `T${keepWords.slice(1)}` }] : []),
    { value: 'two-hours', label: '2 hours' },
    ...(ahead(six) ? [{ value: 'six' as const, label: 'Till 6:00pm' }] : []),
    ...(ahead(nine) ? [{ value: 'nine' as const, label: 'Till 9:00pm' }] : []),
    { value: 'midnight', label: 'Till midnight' },
    { value: 'time', label: 'Pick a time' },
  ];

  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => goBack()} peekFraction={0.8} waitForFit contentHeight={sheetH || undefined}
      header={<SheetTitle title="Up to hit" line={summary} onClose={close} />}>
      <ScrollView contentContainerStyle={formBody} keyboardShouldPersistTaps="handled" onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        <Section title="Until" hint={currentUser ? openToHitNote(currentUser) : undefined}>
          <Chips value={lit} onChange={pick} options={quick} />
          {/* Any other time: one strip of half hours, from the next one on through the night. It stays open
              on a time that is a chip (9pm, midnight): that chip lights above it, the same moment. */}
          {/* It unfolds, the sheet rising with it: put in whole, it pushed the button off the foot for a moment. */}
          <Fold open={until === 'time'} gap={spacing.sm}>
            <View style={styles.picker}>
              <ChipStrip value={slot} onChange={setSlot} options={slots.map((d, i) => ({ value: i, label: clockWords(d) }))} />
            </View>
          </Fold>
        </Section>

        <Section title="How far you’ll go" hint={teen
          // No birthday given (optional since Oct 17): what adding one opens up, said once, here.
          ? 'Friends who follow you back see it on your card.'
          : 'Friends farther away still see you.'}>
          <Chips value={distance} onChange={(v) => { if (v) setDistance(v); }} options={[...HIT_MILES.map((m) => ({ value: String(m) as Distance, label: `${m} mi` })), { value: 'any' as const, label: 'Any' }]} />
        </Section>

        <Submit label={wasOn ? 'Save' : `Up to hit ${tillWords}`} onPress={() => { void save(); }} disabled={past || !currentUser} waiting="Pick a later time" busy={saving} busyLabel="Saving…" />
        {wasOn ? (
          <Press accessibilityRole="button" accessibilityLabel="Turn off up to hit" hitSlop={8} onPress={() => { void turnOff(); }} style={styles.off}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.offText}>Turn off</Text>
          </Press>
        ) : null}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  picker: { marginTop: 4 },
  // The quiet way out, under the green one: a ghost link, the size of a finger.
  off: { alignSelf: 'center', minHeight: 44, paddingHorizontal: spacing.xl, justifyContent: 'center', marginTop: -spacing.sm },
  offText: { ...typography.smallStrong, color: colors.textMuted },
});
