import { PRESS_DIM } from '@/theme/press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AchievementGrid } from '@/components/AchievementGrid';
import { DragSheet } from '@/components/DragSheet';
import { Chips, Fine, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { Field } from '@/components/ui';
import type { Constraint, PlayerGoal } from '@/data/types';
import { held } from '@/features/notifications/held';
import { shortDate } from '@/features/players/tennisProfile';
import { evaluateAchievements } from '@/lib/badges';
import { confirm } from '@/lib/confirm';
import { goBack, useTabLeave } from '@/lib/goBack';
import { looksEmpty } from '@/lib/looksEmpty';
import { showUndo } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { cutWords } from '@/lib/cutWords';

type Kind = 'limit' | 'goal' | 'achievements';
type IconName = keyof typeof Ionicons.glyphMap;

/** When a goal is for, as a few taps rather than a calendar: none, a month, three, six, or the year's end. */
type When = 'none' | 'keep' | '1m' | '3m' | '6m' | 'year';
function dateFor(when: When, kept?: string): string | undefined {
  if (when === 'none') return undefined;
  if (when === 'keep') return kept;
  const d = new Date();
  if (when === 'year') return new Date(d.getFullYear(), 11, 31, 12).toISOString();
  const months = when === '1m' ? 1 : when === '3m' ? 3 : 6;
  // The same day of that month, or its last day when it is a shorter one (a month from Jan 31 is Feb 28).
  const last = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
  d.setMonth(d.getMonth() + months, Math.min(d.getDate(), last));
  return d.toISOString();
}

/** One taken out (`id`, from the list as it was, `before`) back in the list as it is now, in front of the ones it stood in front of. */
function putBack<T extends { id: string }>(list: T[], before: T[], id: string): T[] {
  const at = before.findIndex((x) => x.id === id);
  if (at < 0 || list.some((x) => x.id === id)) return list;
  const after = new Set(before.slice(at + 1).map((x) => x.id));
  const next = list.findIndex((x) => after.has(x.id));
  // Nothing it stood in front of is left: after the last one it stood behind (what was added since stays behind it).
  const ahead = new Set(before.slice(0, at).map((x) => x.id));
  const place = next >= 0 ? next : list.reduce((n, x, i) => (ahead.has(x.id) ? i + 1 : n), 0);
  return [...list.slice(0, place), before[at], ...list.slice(place)];
}

/**
 * The Tennis profile's small sheets (Oct 5), over the page:
 *
 * - `kind=limit`: an injury or a time limit coaches plan around. With `id`,
 *   what to do with it (Edit, Mark as better, Remove); without, Add. Only
 *   ever yours: the database keeps these off the public profile.
 * - `kind=goal`: a goal, the same way (Mark done, Edit, Remove; or Add), with
 *   an optional "by when".
 * - `kind=achievements`: every achievement, with how far along the locked ones are.
 *
 * Everything saves through updateProfile, as the setup steps do.
 *
 * Opened before your account has come down (a browser refresh, a link
 * straight to it), it waits for it: the form below fills from the item once,
 * when it first draws, so it must first have the item to fill from.
 */
export default function TennisSheet() {
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const kind: Kind = params.kind === 'goal' || params.kind === 'achievements' ? params.kind : 'limit';
  const { currentUser } = useApp();
  if (!currentUser) return null;
  return <Sheet key={`${kind}:${params.id ?? 'new'}`} kind={kind} id={params.id} />;
}

function Sheet({ kind, id }: { kind: Kind; id?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  // On Clean the white boxes all but vanished on the white sheet: a thin outline there only, as Ask the room's (sweep Dec 15).
  const edged = useTheme().theme === 'clean';
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const profile = currentUser?.profile;
  const liveLimit = kind === 'limit' && id ? profile?.constraints.find((c) => c.id === id) : undefined;
  const liveGoal = kind === 'goal' && id ? profile?.goals.find((g) => g.id === id) : undefined;
  // An item opens on what to do with it; Edit (or a new one) opens the form.
  const [editing, setEditing] = useState(!liveLimit && !liveGoal);
  // Remove takes it out of your profile while this sheet is still sliding away: until it has gone it goes on showing
  // the item it opened on, not the empty "Add" form (sweep, Dec 14).
  const opened = useRef({ limit: liveLimit, goal: liveGoal });
  const limit = liveLimit ?? (editing ? undefined : opened.current.limit);
  const goal = liveGoal ?? (editing ? undefined : opened.current.goal);
  const existing = limit ?? goal;
  // As tall as what is on it: three choices are not half a page of white (Dec 29 sweep).
  const [contentH, setContentH] = useState(0);

  // The form's fields, filled from the item being edited.
  const [label, setLabel] = useState(limit?.label ?? goal?.label ?? '');
  const [note, setNote] = useState(limit?.note ?? '');
  const [limitKind, setLimitKind] = useState<Constraint['kind']>(limit?.kind ?? 'injury');
  const [when, setWhen] = useState<When>(goal?.targetDate ? 'keep' : 'none');

  const onDismissed = () => goBack('/profile-details');
  // Closing with words typed in the form (the ×, a drag down, a tap outside, Escape, Back) asks before they are thrown away,
  // as Ask the room and Edit post do (sweep Dec 29: a whole note for the coach went with a tap beside the sheet). An empty
  // new one, or an item left as it was, closes at once; so does Save, which closes by itself.
  const was = { label: existing?.label ?? '', note: limit?.note ?? '' };
  const typed = kind !== 'achievements' && editing && (label.trim() !== was.label.trim() || note.trim() !== was.note.trim()
    || (!!existing && (kind === 'limit' ? limitKind !== limit?.kind : when !== (goal?.targetDate ? 'keep' : 'none'))));
  const mayClose = (then: () => void = close): boolean => {
    if (closeSignal || !typed) return true;
    confirm({ title: existing ? 'Discard your changes?' : kind === 'goal' ? 'Discard this goal?' : 'Discard this limit?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true, onConfirm: then });
    return false;
  };
  const guard = useRef(mayClose);
  guard.current = mayClose;
  // A click on a tab in the side menu (a computer) asks the same, and Discard goes on to that tab (useTabLeave).
  useTabLeave((go) => !guard.current(go));

  let title = '';
  let line: string | undefined;
  let body: React.ReactNode = null;

  if (kind === 'achievements') {
    const all = currentUser ? evaluateAchievements(currentUser) : [];
    title = 'Achievements';
    line = `${all.filter((a) => a.unlocked).length} of ${all.length} unlocked`;
    body = <View style={styles.grid}><AchievementGrid items={all} /></View>;
  } else if (!editing && existing) {
    // What to do with one you have.
    const isLimit = kind === 'limit';
    // Undo, from the note after this sheet has gone: only this one goes back, as it was and where it was, into the list as
    // it is by then, and only for the account it is on (sweep Dec 29: the whole old list came back, over anything done since).
    const me = currentUser?.id;
    const now = () => { const s = held(); return me && s.currentUserId === me ? s.currentUser?.profile : undefined; };
    const remove = () => {
      if (!profile) return;
      if (isLimit) {
        const before = profile.constraints;
        actions.updateProfile({ constraints: before.filter((c) => c.id !== existing.id) });
        showUndo(`Removed ${existing.label}`, () => {
          const list = now()?.constraints;
          if (list) actions.updateProfile({ constraints: putBack(list, before, existing.id) });
        }, { icon: 'trash-outline' });
      } else {
        const before = profile.goals;
        actions.updateProfile({ goals: before.filter((g) => g.id !== existing.id) });
        showUndo('Goal removed', () => {
          const list = now()?.goals;
          if (list) actions.updateProfile({ goals: putBack(list, before, existing.id) });
        }, { icon: 'trash-outline' });
      }
      close();
    };
    const options: { icon: IconName; label: string; danger?: boolean; onPress: () => void }[] = isLimit
      ? [
          { icon: 'pencil-outline', label: 'Edit', onPress: () => setEditing(true) },
          {
            icon: 'checkmark-circle-outline',
            label: limit?.kind === 'injury' ? 'Mark as better' : 'No longer applies',
            onPress: () => {
              if (!profile) return;
              const before = profile.constraints;
              actions.updateProfile({ constraints: before.map((c) => (c.id === existing.id ? { ...c, active: false } : c)) });
              showUndo(limit?.kind === 'injury' ? 'Glad it’s better' : 'Taken off your limits', () => {
                const list = now()?.constraints;
                if (list) actions.updateProfile({ constraints: list.map((c) => (c.id === existing.id ? { ...c, active: true } : c)) });
              }, { icon: 'checkmark-circle-outline' });
              close();
            },
          },
          { icon: 'trash-outline', label: 'Remove', danger: true, onPress: remove },
        ]
      : [
          {
            icon: goal?.done ? 'ellipse-outline' : 'checkmark-circle-outline',
            label: goal?.done ? 'Mark as not done' : 'Mark done',
            onPress: () => {
              if (!profile) return;
              actions.updateProfile({ goals: profile.goals.map((g) => (g.id === existing.id ? { ...g, done: !g.done } : g)) });
              close();
            },
          },
          { icon: 'pencil-outline', label: 'Edit', onPress: () => setEditing(true) },
          { icon: 'trash-outline', label: 'Remove', danger: true, onPress: remove },
        ];
    title = existing.label;
    line = limit ? limit.note || (limit.kind === 'injury' ? 'Injury' : 'Time limit') : goal?.targetDate ? `By ${shortDate(goal.targetDate)}` : goal?.done ? 'Done' : 'In progress';
    body = (
      <View style={styles.options}>
        {options.map((o, i) => (
          <Pressable key={o.label} accessibilityRole="button" onPress={o.onPress} style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
            <Ionicons name={o.icon} size={21} color={o.danger ? colors.danger : colors.text} />
            {/* Dec 22 polish: the words own the hairline, so it starts at the label, past the icon (the phone's own lists, a player's ⋯ menu). */}
            <View style={[styles.optionWords, i > 0 && styles.optionLine]}>
              <Text style={[styles.optionText, o.danger && { color: colors.danger }]}>{o.label}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    );
  } else if (kind === 'limit') {
    const ready = label.trim().length >= 2 && !looksEmpty(label);
    const save = () => {
      if (!profile || !ready) return;
      const item: Constraint = { id: limit?.id ?? `c-${Date.now().toString(36)}`, kind: limitKind, label: cutWords(label.trim(), 80), note: cutWords(note.trim(), 280) || undefined, active: true };
      actions.updateProfile({ constraints: limit ? profile.constraints.map((c) => (c.id === limit.id ? item : c)) : [...profile.constraints, item] });
      close();
    };
    title = limit ? (limitKind === 'injury' ? 'Edit injury' : 'Edit limit') : 'Add to your limits';
    line = 'Coaches plan around it. Only you see it.';
    body = (
      <>
        <Section title="What kind">
          <Chips options={[{ value: 'injury', label: 'Injury' }, { value: 'schedule', label: 'Time limit' }, ...(limitKind === 'equipment' || limitKind === 'other' ? [{ value: limitKind, label: limitKind === 'equipment' ? 'Equipment' : 'Other' }] : [])]} value={limitKind} onChange={(v) => { if (v) setLimitKind(v as Constraint['kind']); }} />
        </Section>
        <Section title={limitKind === 'injury' ? 'Where' : 'What'}>
          <Field soft edged={edged} value={label} onChangeText={setLabel} placeholder={limitKind === 'injury' ? 'Like a right shoulder' : 'Like courts only before 8am'} accessibilityLabel={limitKind === 'injury' ? 'Where the injury is' : 'The limit'} autoCapitalize="sentences" />
        </Section>
        <Section title="A note for your coach" hint="Optional">
          <Field soft edged={edged} value={note} onChangeText={setNote} placeholder={limitKind === 'injury' ? 'What to go easy on, and when' : 'Anything that helps plan the week'} accessibilityLabel="A note for your coach" multiline minHeight={88} />
        </Section>
        <Submit label={limit ? 'Save' : 'Add'} onPress={save} disabled={!ready} waiting={limitKind === 'injury' ? 'Say where first' : 'Say what it is first'} />
        <Fine>Training notes only, never medical advice.</Fine>
      </>
    );
  } else {
    const ready = label.trim().length >= 2 && !looksEmpty(label);
    const save = () => {
      if (!profile || !ready) return;
      const item: PlayerGoal = { id: goal?.id ?? `g-${Date.now().toString(36)}`, label: cutWords(label.trim(), 120), done: goal?.done ?? false, targetDate: dateFor(when, goal?.targetDate) };
      actions.updateProfile({ goals: goal ? profile.goals.map((g) => (g.id === goal.id ? item : g)) : [...profile.goals, item] });
      close();
    };
    const yearEnd = new Date(new Date().getFullYear(), 11, 31, 12).toISOString();
    title = goal ? 'Edit goal' : 'Add a goal';
    line = 'Coaches plan toward it.';
    body = (
      <>
        <Section title="Your goal">
          <Field soft edged={edged} value={label} onChangeText={setLabel} placeholder="What are you working toward?" accessibilityLabel="Your goal" autoCapitalize="sentences" />
        </Section>
        <Section title="By when" hint="Optional">
          <Chips
            options={[
              ...(goal?.targetDate ? [{ value: 'keep' as When, label: shortDate(goal.targetDate) }] : []),
              { value: 'none' as When, label: 'No date' },
              { value: '1m' as When, label: 'In a month' },
              { value: '3m' as When, label: 'In 3 months' },
              { value: '6m' as When, label: 'In 6 months' },
              { value: 'year' as When, label: `By ${shortDate(yearEnd)}` },
            ]}
            value={when}
            onChange={(v) => setWhen(v ?? 'none')}
          />
        </Section>
        <Submit label={goal ? 'Save' : 'Add goal'} onPress={save} disabled={!ready} waiting="Write your goal first" />
      </>
    );
  }

  return (
    <DragSheet fitContent waitForFit contentHeight={contentH || undefined} peekFraction={kind === 'achievements' ? 0.85 : 0.7} closeSignal={closeSignal} onDismissed={onDismissed} beforeClose={() => guard.current()}
      header={<SheetTitle title={title} line={line} lines={!editing && existing ? 6 : 2} onClose={() => { if (guard.current()) close(); }} />}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={!editing && existing && kind !== 'achievements' ? styles.menuBody : formBody} keyboardShouldPersistTaps="handled" onContentSizeChange={(_, h) => setContentH(Math.ceil(h))} automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}>
          {body}
        </ScrollView>
      </KeyboardAvoidingView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  grid: { paddingTop: spacing.xs },
  menuBody: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl },
  options: plainList,
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingLeft: spacing.lg },
  // The row's height and right padding are the words', so their hairline runs from the label to the list's edge.
  optionWords: { flex: 1, minWidth: 0, minHeight: 54, justifyContent: 'center', paddingRight: spacing.lg },
  optionLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  optionText: { ...typography.body, ...font('500'), color: colors.text },
  pressed: { opacity: PRESS_DIM },
});
