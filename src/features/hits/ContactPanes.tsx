import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { InkButton } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import { SearchField } from '@/components/SearchField';
import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import type { PhoneContact } from '@/features/contacts/phoneContacts';
import { firstName } from '@/features/contacts/textContact';
import type { useContacts } from '@/features/contacts/useContacts';
import { SETTINGS_LINE } from '@/features/contacts/words';
import { useFindable } from '@/features/people/findable';
import { notKnownAdult } from '@/features/players/age';
import { holds, sought } from '@/features/search/words';
import { PHONE_LINKING } from '@/lib/phoneLinking';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { TextScale, buttonShape, colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { InviteChoice } from './inviteSuggest';

/*
 * "Look in my contacts", inside Invite players on a hit (Dec 31, Robert: "Yes, plus phone numbers", on the clip in
 * /mnt/project-files/sync-contacts). Friends who are here are ticked like anyone; everyone else has Invite, which is a
 * text you send yourself. Its pages slide over the list from the side, in the same sheet.
 */

export type Pane = 'list' | 'why' | 'found';
const ORDER: Pane[] = ['list', 'why', 'found'];
const SLIDE = { duration: 480, easing: Easing.bezier(0.32, 0.72, 0, 1) };

/** One page of the sheet: the next comes in from the right over it, and it moves a little to the left as it is covered. */
export function PaneSlide({ of, now, children }: { of: Pane; now: Pane; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const away = Math.sign(ORDER.indexOf(of) - ORDER.indexOf(now));
  const at = useSharedValue(of === 'list' ? 0 : 1);
  const shown = useSharedValue(1);
  const was = React.useRef(of === 'list' ? 0 : 1);
  useEffect(() => {
    // Only the page leaving and the page coming are seen to move; one that was away and still is just changes sides, unseen.
    const jump = was.current !== 0 && away !== 0;
    shown.value = jump ? 0 : 1;
    at.value = still || jump ? away : withTiming(away, SLIDE);
    was.current = away;
  }, [away, still, at, shown]);
  const move = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: at.value > 0 ? at.value * width : at.value * width * 0.28 }] }));
  const hidden = away !== 0;
  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'auto'} aria-hidden={hidden} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'} style={[styles.pane, { zIndex: ORDER.indexOf(of) }, move]}>
      {children}
    </Animated.View>
  );
}

function Head({ title, onBack }: { title: string; onBack: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.head}>
      <Press accessibilityRole="button" accessibilityLabel="Back to invite players" hitSlop={12} onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Press>
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
    </View>
  );
}

const WHY = [
  ['swap-horizontal-outline', 'We check the numbers and emails you share against CourtSide accounts.'],
  ['trash-outline', 'Then we delete them. Nothing is saved.'],
  ['chatbubble-outline', 'Nobody gets a message unless you send it.'],
] as const;

type Contacts = ReturnType<typeof useContacts>;

/** What happens to your contacts, before any of them leave the phone; or why they can't be checked, with the one way on. */
export function WhyPane({ contacts, onBack }: { contacts: Contacts; onBack: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { phase, run } = contacts;
  const stop = phase === 'denied' ? { title: 'CourtSide can’t see your contacts', body: SETTINGS_LINE, label: 'Open Settings', go: () => void Linking.openSettings() }
    : phase === 'ask-again' ? { title: 'CourtSide can’t see your contacts', body: 'Tap Try again and choose Allow. Nothing from your contacts is kept.', label: 'Try again', go: () => void run() }
    : phase === 'limit' ? { title: 'That’s enough for today', body: 'You can check your contacts again tomorrow.', label: 'Back to players', go: onBack }
    : phase === 'failed' ? { title: 'That didn’t work', body: 'Check your connection and try again.', label: 'Try again', go: () => void run() }
    : phase === 'unavailable' ? { title: 'Update CourtSide to use this', body: 'Looking in your contacts needs the newest version of the app.', label: 'Back to players', go: onBack } : null;
  return (
    <View style={styles.page}>
      <Head title={stop ? stop.title : 'See who’s already here'} onBack={onBack} />
      <ScrollView style={styles.list} contentContainerStyle={styles.why}>
        {stop ? <Text style={styles.whyWords}>{stop.body}</Text> : WHY.map(([icon, words]) => (
          <View key={icon} style={styles.whyRow}><Ionicons name={icon} size={24} color={colors.brand} /><Text style={[styles.whyWords, styles.grow]}>{words}</Text></View>
        ))}
      </ScrollView>
      {stop ? <InkButton label={stop.label} onPress={stop.go} />
        : <InkButton label="Check my contacts" accessibilityLabel={phase === 'reading' ? 'Checking your contacts' : 'Check my contacts'} loading={phase === 'reading'} onPress={() => void run()} />}
    </View>
  );
}

/**
 * Inviting someone who isn't on CourtSide, by a text you send. `picked` (a hit not up yet): who gets one, once it is.
 * `send` (a hit already up): your texts open at once. Neither (invites only, one group's, or no spot left that isn't saved): nobody new could get in.
 */
export type TextInvites = { picked: PhoneContact[]; toggle: (c: PhoneContact) => void } | { send: (c: PhoneContact) => void };

const SHOWN = 40;

export function FoundPane({ contacts, texts, row, note, foot, onBack, onLeave }: {
  contacts: Contacts; texts?: TextInvites; row: (choice: InviteChoice) => React.ReactNode; note: React.ReactNode; foot: React.ReactNode; onBack: () => void;
  /** Closes the sheet, for a page that opens over it. */
  onLeave: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUser, currentUserId, prefs, actions } = useApp();
  const { findable } = useFindable();
  const { found, others, shared, more } = contacts;
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(SHOWN);
  const [texted, setTexted] = useState<string[]>([]);
  // Your own number, so the friends who have it find you (adults only, features/contacts, app/link-phone).
  const mayLink = PHONE_LINKING && prefs.contactsFindable && !!currentUser && !notKnownAdult(currentUser);
  const [noPhone, setNoPhone] = useState(false);
  useEffect(() => { if (mayLink && currentUserId) void actions.myPhone().then((p) => setNoPhone(!p)).catch(() => undefined); }, [actions, currentUserId, mayLink]);

  const term = sought(query);
  const here = found.flatMap(({ match, contactName }) => {
    const user: User | undefined = byId(users).get(match.id);
    if (!user || !findable(user) || !holds(`${user.name} ${user.handle} ${contactName ?? ''}`, term)) return [];
    return [{ user, why: contactName && contactName !== user.name ? `${contactName} in your contacts` : null, up: false }];
  });
  const rest = others.filter((c) => holds(c.name, term));
  const other = (c: PhoneContact) => {
    const on = !!texts && 'picked' in texts ? texts.picked.some((x) => x.id === c.id) : texted.includes(c.id);
    const later = !!texts && 'picked' in texts;
    const press = () => { if (!texts) return; if ('picked' in texts) texts.toggle(c); else { setTexted((t) => (t.includes(c.id) ? t : [...t, c.id])); texts.send(c); } };
    return (
      <Press key={c.id} accessibilityRole="button" accessibilityLabel={`Invite ${c.name} by text${on ? (later ? ', added' : ', text opened') : ''}`} onPress={press} style={styles.row}>
        <Avatar name={c.name} seed={c.id} size={44} grey />
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={1}>{c.name}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line} numberOfLines={1}>{on && later ? 'Gets your text once it’s up' : on ? 'Your text opened' : 'Invite by text'}</Text>
        </View>
        <View style={[styles.pill, on && styles.pillOn]}>
          {on ? <Ionicons name="checkmark" size={15} color={colors.text} /> : null}
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, on && styles.pillTextOn]}>{on ? (later ? 'Added' : 'Opened') : 'Invite'}</Text>
        </View>
      </Press>
    );
  };
  const link = (icon: 'person-add-outline' | 'call-outline', title: string, line: string, go: () => void) => (
    <Press accessibilityRole="button" accessibilityLabel={`${title}. ${line}`} onPress={go} style={styles.row}>
      <View style={styles.disc}><Ionicons name={icon} size={20} color={colors.text} /></View>
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name}>{title}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Press>
  );
  return (
    <View style={styles.page}>
      <Head title="From your contacts" onBack={onBack} />
      {found.length + others.length > 8 ? <SearchField value={query} onChangeText={(q) => { setQuery(q); setShown(SHOWN); }} placeholder="Search your contacts" accessibilityLabel="Search your contacts" /> : null}
      {note}
      <ScrollView style={styles.list} contentContainerStyle={styles.listIn} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {shared !== null ? link('person-add-outline', `You shared ${shared} ${shared === 1 ? 'contact' : 'contacts'}`, 'Add more people', () => { void more(); }) : null}
        {here.length ? <><Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.part}>On CourtSide</Text>{here.map(row)}</>
          : !term ? <Text style={styles.none}>{others.length && texts ? 'None of your contacts are on CourtSide yet. Bring one along:' : 'None of your contacts are on CourtSide yet.'}</Text> : null}
        {rest.length && texts ? <><Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.part, here.length > 0 && styles.partNext]}>Not on CourtSide yet</Text>{rest.slice(0, shown).map(other)}</> : null}
        {texts && rest.length > shown ? <InkButton tone="quiet" label={`Show more (${rest.length - shown})`} onPress={() => setShown((n) => n + SHOWN)} /> : null}
        {!texts && rest.length ? <Text style={styles.none}>Someone new to CourtSide couldn’t join this hit right now, so there’s no text to send them.</Text> : null}
        {term && !here.length && !(texts && rest.length) ? <Text style={styles.none}>{`Nobody matches “${query.trim()}”.`}</Text> : null}
        {mayLink && noPhone && !term ? <View style={styles.partNext}>{link('call-outline', 'Let friends find you too', 'Add your phone number', () => { onLeave(); setTimeout(() => router.push('/link-phone'), 350); })}</View> : null}
      </ScrollView>
      {foot}
    </View>
  );
}

/** The hit is up, and more than one person is waiting for your text: each opens with a tap of its own. */
export function TextsToSend({ list, onText }: { list: PhoneContact[]; onText: (c: PhoneContact) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const [opened, setOpened] = useState<string[]>([]);
  return (
    <ScrollView style={styles.sendList} contentContainerStyle={styles.listIn}>
      {list.map((c) => {
        const on = opened.includes(c.id);
        return (
          <View key={c.id} style={styles.row}>
            <Avatar name={c.name} seed={c.id} size={44} grey />
            <View style={styles.words}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={1}>{c.name}</Text></View>
            <Press accessibilityRole="button" accessibilityLabel={`Text ${firstName(c)}${on ? ', opened' : ''}`} hitSlop={buttonShape.smallSlop} onPress={() => { setOpened((o) => (o.includes(c.id) ? o : [...o, c.id])); onText(c); }} style={[styles.pill, on && styles.pillOn]}>
              {on ? <Ionicons name="checkmark" size={15} color={colors.text} /> : null}
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, on && styles.pillTextOn]}>{on ? 'Opened' : 'Text'}</Text>
            </Press>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styleDefinitions = StyleSheet.create({
  pane: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, paddingHorizontal: spacing.lg, backgroundColor: colors.bg },
  page: { flex: 1, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...font('500'), fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.text, flexShrink: 1 },
  list: { flex: 1 },
  listIn: { paddingBottom: spacing.lg },
  sendList: { flex: 1, marginTop: spacing.lg },
  why: { paddingTop: spacing.md, gap: 22 },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  whyWords: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.text },
  grow: { flex: 1 },
  part: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.md, marginBottom: spacing.xs },
  partNext: { marginTop: spacing.xl },
  none: { ...typography.body, color: colors.textMuted, paddingVertical: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  line: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: buttonShape.smallHeight, minWidth: 76, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text },
  pillOn: { backgroundColor: colors.surfaceAlt },
  pillText: { ...typography.bodyStrong, color: colors.bg },
  pillTextOn: { color: colors.text },
});
