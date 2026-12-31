import React, { useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { PickGlyph } from '@/components/PickEase';
import { TextAction } from '@/components/plain/Plain';
import { SetupFooter } from '@/components/setup/SetupBits';
import { Avatar, Field } from '@/components/ui';
import type { FeedGroupInvite, ID, User } from '@/data/types';
import { inviteLockNote, usePeopleToInvite } from '@/features/groups/create/usePeopleToInvite';
import { INVITE_MAX, useSendGroupInvites } from '@/features/groups/create/InvitePeople';
import { inviterName, toastForJoin } from '@/features/groups/GroupInvitesSection';
import { GroupTile } from '@/features/groups/GroupTile';
import { named } from '@/features/messages/groups';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { demoShared } from '@/features/three/three';
import * as haptics from '@/lib/haptics';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { MAX_GROUPS, NAME_MAX, tidyGroupName } from '@/store/feedGroups';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { PEOPLE_NEEDED } from './groupsWelcome';

/** People offered before "Show more". */
const ROWS = 6;
const said = (e: unknown) => showToast({ title: e instanceof Error ? e.message : 'That didn’t go through. Try again.', icon: 'alert-circle-outline' });

/**
 * Your people: two to add (someone here, who gets an invite, or a friend elsewhere, who gets a link), or a group that
 * invited you to join, or one you are in already. Someone counts once they are asked: nobody waits here for an answer.
 */
export function People({ count, groupId, onGroup, links, onLink, onBack, onNext, onNobody }: {
  count: SetupCount | null;
  groupId: ID | null;
  onGroup: (id: ID | null) => void;
  /** Links sent from this page. */
  links: number;
  onLink: () => void;
  onBack: () => void;
  onNext: () => void;
  onNobody: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, users, feedGroups, feedGroupInvites, feedGroupSentInvites, practiceGroup, actions } = useApp();
  const practising = practiceGroup && practiceGroup !== 'off' ? feedGroups.find((g) => g.id === practiceGroup.groupId) : undefined;
  // Until they choose: their practice group, else the first one with someone else in it, else a new one.
  const [fresh, setFresh] = useState(false);
  const group = feedGroups.find((g) => g.id === groupId) ?? (fresh ? undefined : practising ?? feedGroups.find((g) => g.members.length > 1) ?? feedGroups[0]);
  const { people, why } = usePeopleToInvite(group?.id ?? null);
  const sendInvites = useSendGroupInvites();
  const [picked, setPicked] = useState<ID[]>([]);
  const [name, setName] = useState('');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<'next' | 'link' | ID | null>(null);
  const [written, setWritten] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** The group made here, for a link nobody has been sent yet: taken back if they go on without one. */
  const made = useRef<ID | null>(null);

  const byId = (id: ID) => (id === currentUser?.id ? currentUser : users.find((u) => u.id === id));
  const members = (group?.members ?? []).map((m) => m.id).filter((id) => id !== currentUser?.id);
  const asked = (group ? feedGroupSentInvites[group.id] ?? [] : []).filter((id) => !members.includes(id));
  const here = [...members, ...asked, ...picked.filter((id) => !members.includes(id) && !asked.includes(id))];
  const missing = members.length ? 0 : Math.max(0, PEOPLE_NEEDED - here.length - links);
  const isNew = !group || group.id === made.current;

  // A name is on the link's page for anyone who has it: only a known adult's is used.
  const own = currentUser?.ageGroup === 'adult' ? tidyGroupName(`${currentUser.name.trim().split(/\s+/)[0]}’s group`) : '';
  const usual = own && own.length <= NAME_MAX ? own : 'Our group';
  const ensure = async (): Promise<{ id: ID; name: string }> => {
    const wanted = tidyGroupName(name) || usual;
    if (group) {
      if (group.id === made.current && wanted !== group.name) await actions.updateFeedGroup(group.id, { name: wanted, description: group.description ?? '', ask: group.ask, discoverable: false }).catch(() => undefined);
      return group.id === made.current ? { id: group.id, name: wanted } : group;
    }
    const id = await actions.createFeedGroup({ name: wanted, description: '', ask: false, discoverable: false });
    made.current = id;
    onGroup(id);
    return { id, name: wanted };
  };

  /** Where each person's row was tapped, for their face to set off from. */
  const tapped = useRef(new Map<ID, number>());
  const toggle = async (u: User) => {
    setNote(null);
    if (picked.includes(u.id)) { haptics.untap(); setPicked((now) => now.filter((x) => x !== u.id)); return; }
    const w = why(u);
    if (w === 'locked' && !(await actions.reachNow(u.id))) { setNote(inviteLockNote(named(u, users))); return; }
    haptics.tap();
    setPicked((now) => (now.includes(u.id) || now.length >= INVITE_MAX ? now : [...now, u.id]));
  };
  const share = async (to: { id: ID; name: string }) => {
    const link = shareLink('group', to.id, currentUser?.handle);
    try {
      const out = await shareOutside(`Join ${to.name} on CourtSide`, link);
      if (out === null) return;
      if (out.includes(link)) setWritten(link); else if (out) showToast({ title: out, icon: 'link-outline' });
    } catch { setWritten(link); }
    haptics.commit();
    demoShared(to.id);
    onLink();
  };
  const link = async () => {
    if (busy) return;
    if (group) { await share(group); return; }
    setBusy('link');
    try {
      const to = await ensure();
      // A browser only opens its share sheet straight from a tap: there the group is made first, and the next tap sends.
      if (Platform.OS !== 'web') await share(to);
    } catch (e) { said(e); } finally { setBusy(null); }
  };
  const join = async (inv: FeedGroupInvite) => {
    if (busy) return;
    setBusy(inv.groupId);
    const out = await actions.answerFeedGroupInvite(inv.groupId, true);
    setBusy(null);
    if (!out.ok) { said(new Error(out.error)); return; }
    if (out.outcome === 'joined' || out.outcome === 'already') { setPicked([]); onGroup(inv.groupId); } else toastForJoin(out.outcome, inv.name);
  };
  const next = async () => {
    if (busy) return;
    setBusy('next');
    try {
      const to = await ensure();
      const out = await sendInvites(to, picked);
      if (!out.ok) throw new Error(out.error);
      onGroup(to.id);
      onNext();
    } catch (e) { said(e); } finally { setBusy(null); }
  };
  const nobody = () => {
    // Made for a link that was never sent: it goes with it.
    if (made.current && !links && !members.length && !asked.length) { void actions.leaveFeedGroup(made.current).catch(() => undefined); made.current = null; onGroup(null); }
    onNobody();
  };

  const offered = people.filter((u) => !['member', 'asking'].includes(why(u) ?? ''));
  const rows = all ? offered : offered.slice(0, ROWS);
  const seats = [...here.slice(0, 3).map((id) => ({ key: id, who: byId(id), words: byId(id)?.name.split(' ')[0] ?? 'A friend' })), ...Array.from({ length: here.length < 3 ? Math.min(links, 3 - here.length) : 0 }, (_, i) => ({ key: `link-${i}`, who: undefined, words: 'Link sent' }))];
  const mine = feedGroups.filter((g) => g.id !== made.current);
  const leaving = practising && group?.id !== practising.id ? practising : undefined;

  return (
    <AskPage
      count={count} step="people" title="Who do you play with?" lead="Add two people, or join a group that wants you." onBack={onBack}
      foot={(edge) => (
        <SetupFooter
          edge={edge}
          primary={{ label: missing === PEOPLE_NEEDED ? 'Add two people' : missing ? `Add ${missing} more` : 'Next', onPress: () => { void next(); }, disabled: missing > 0, loading: busy === 'next' }}
          link={missing ? { label: 'I don’t have anyone yet', onPress: nobody } : undefined}
        />
      )}
    >
      <View style={styles.page}>
        <View style={styles.seats}>
          <Seat words="You"><Avatar uri={currentUser?.avatarUrl} name={currentUser?.name ?? 'You'} seed={currentUser?.avatarSeed ?? 'you'} size={SEAT} /></Seat>
          {seats.map((s) => (
            <Fly key={s.key} fromY={tapped.current.get(s.key)}>
              <Seat words={s.words}>{s.who ? <Avatar uri={s.who.avatarUrl} name={s.who.name} seed={s.who.avatarSeed} size={SEAT} /> : <View style={[styles.hole, styles.sent]}><Ionicons name="paper-plane" size={22} color={colors.brand} /></View>}</Seat>
            </Fly>
          ))}
          {Array.from({ length: Math.max(0, PEOPLE_NEEDED - seats.length) }, (_, i) => <Seat key={`hole-${i}`} words=" "><View style={styles.hole}><Ionicons name="add" size={26} color={colors.brand} /></View></Seat>)}
        </View>

        {feedGroupInvites.slice(0, 3).map((inv) => (
          <View key={inv.groupId} style={styles.invite}>
            <GroupTile name={inv.name} look={inv.look} size={44} />
            <View style={styles.words}>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>{inv.name}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{inviterName(inv, users)} invited you</Text>
            </View>
            <Small label="Join" said={`Join ${inv.name}`} tone="green" busy={busy === inv.groupId} onPress={() => { void join(inv); }} />
          </View>
        ))}

        {mine.length ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Which group">
            {mine.map((g, i) => <Choice key={g.id} first={i === 0} on={g.id === group?.id} name={g.name} words={`${g.members.length} ${g.members.length === 1 ? 'member' : 'members'}`} tile={<GroupTile name={g.name} look={g.look} size={44} />} onPress={() => { setPicked([]); setFresh(false); onGroup(g.id); }} />)}
            {made.current || feedGroups.length < MAX_GROUPS ? <Choice on={isNew} name="Start a new group" words="With the people you pick here" tile={<View style={styles.plus}><Ionicons name="add" size={22} color={colors.brand} /></View>} onPress={() => { setPicked([]); setFresh(true); onGroup(made.current); }} /> : null}
          </View>
        ) : null}
        {leaving && !missing ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>Promising days here takes you out of {leaving.name}’s streak. You stay in the group.</Text> : null}

        {isNew && (here.length || links || made.current) ? <Field label="Name your group" value={name} onChangeText={(t) => setName(t.slice(0, NAME_MAX))} placeholder={usual} /> : null}
        {note ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{note}</Text> : null}

        <View>
          {rows.map((u, i) => {
            const on = picked.includes(u.id);
            const sent = why(u) === 'invited';
            return (
              <View key={u.id} style={[styles.row, i > 0 && styles.line]}>
                <Avatar uri={u.avatarUrl} name={u.name} seed={u.avatarSeed} size={42} />
                <View style={styles.words}>
                  <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>{u.name}</Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>@{u.handle}</Text>
                </View>
                {sent ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Invited</Text>
                  : <Small label={on ? 'Added' : 'Add'} said={`${on ? 'Take out' : 'Add'} ${u.name}`} tone={on ? 'on' : 'gray'} onPress={(e) => { tapped.current.set(u.id, e.nativeEvent.pageY); void toggle(u); }} />}
              </View>
            );
          })}
          {offered.length > rows.length ? <TextAction small tone="muted" label={`Show ${offered.length - rows.length} more`} onPress={() => setAll(true)} style={styles.more} /> : null}
          <View style={[styles.row, rows.length > 0 && styles.line]}>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>Someone not on CourtSide</Text>
              <Text selectable={!!written} maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{written ? `Copy this link: ${written}` : 'Text them a link. It counts once it’s sent.'}</Text>
            </View>
            <Small label={group || Platform.OS !== 'web' ? (links ? 'Send another' : 'Send link') : 'Get a link'} tone="gray" busy={busy === 'link'} onPress={() => { void link(); }} />
          </View>
        </View>
      </View>
    </AskPage>
  );
}

/** Someone just added: their face leaves their row and lands beside yours. Already there as the page opens, or a link: it only grows in. */
function Fly({ fromY, children }: { fromY?: number; children: React.ReactNode }) {
  const box = useRef<View>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const size = useSharedValue(fromY === undefined ? 0.4 : 0.58);
  const seen = useSharedValue(0);
  useLayoutEffect(() => {
    const settle = () => { size.value = withSpring(1, { damping: 13, stiffness: 170, mass: 1 }); };
    if (fromY === undefined) { seen.value = withTiming(1, { duration: 160 }); settle(); return; }
    box.current?.measureInWindow((left, top) => {
      // (The row's face: 42 wide, at the page's own margin.)
      x.value = spacing.xl + 21 - (left + SEAT / 2);
      y.value = fromY - (top + SEAT / 2);
      seen.value = 1;
      x.value = withTiming(0, { duration: 460, easing: Easing.inOut(Easing.cubic) });
      y.value = withTiming(0, { duration: 460, easing: Easing.bezier(0.3, 0, 0.1, 1) });
      size.value = withDelay(160, withSpring(1, { damping: 12, stiffness: 150, mass: 1 }));
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateX: x.value }, { translateY: y.value }, { scale: size.value }] }));
  return <View ref={box} style={OVER_ROWS}><Animated.View style={look}>{children}</Animated.View></View>;
}
const OVER_ROWS = { zIndex: 2 } as const;

function Seat({ words, children }: { words: string; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={styles.seat}>{children}<Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{words}</Text></View>;
}

function Choice({ on, name, words, tile, first = false, onPress }: { on: boolean; name: string; words: string; tile: React.ReactNode; first?: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { haptics.tap(); onPress(); }} style={({ pressed }) => [styles.row, !first && styles.line, pressed && styles.dim]}>
      {tile}
      <View style={styles.words}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>{name}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{words}</Text>
      </View>
      <PickGlyph on={on} />
    </Pressable>
  );
}

/** The small button at a row's end. */
function Small({ label, said: spoken, tone, busy = false, onPress }: { label: string; said?: string; tone: 'gray' | 'on' | 'green'; busy?: boolean; onPress: (e: GestureResponderEvent) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken ?? label} accessibilityState={{ busy }} disabled={busy} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.small, tone === 'on' && styles.smallOn, tone === 'green' && styles.smallGreen, (pressed || busy) && styles.dim]}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.smallWords, tone === 'on' && styles.green, tone === 'green' && styles.inkOn]}>{label}</Text>
    </Pressable>
  );
}

const SEAT = 72;
const styleDefinitions = StyleSheet.create({
  page: { gap: spacing.lg },
  seats: { flexDirection: 'row', gap: spacing.md, zIndex: 2 },
  seat: { width: SEAT, alignItems: 'center', gap: 6 },
  hole: { width: SEAT, height: SEAT, borderRadius: SEAT / 2, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  sent: { borderWidth: 0, backgroundColor: colors.brandDim },
  invite: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 12, backgroundColor: colors.brandDim },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, minHeight: 62 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
  strong: { ...typography.bodyStrong, color: colors.text },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  note: { ...typography.small, lineHeight: 19, color: colors.text },
  plus: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  more: { alignSelf: 'flex-start' },
  small: { minWidth: 64, height: 36, paddingHorizontal: 14, borderRadius: 10, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  smallOn: { backgroundColor: colors.brandDim },
  smallGreen: { backgroundColor: colors.brand },
  smallWords: { ...typography.smallStrong, color: colors.text },
  green: { color: colors.brand },
  inkOn: { color: colors.brandInk },
  dim: { opacity: PRESS_DIM },
});
