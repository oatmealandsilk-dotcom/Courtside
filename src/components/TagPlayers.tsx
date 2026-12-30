import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PickBox, PickMark } from '@/components/PickEase';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { StillComing } from '@/components/StillComing';
import { Avatar, Field } from '@/components/ui';
import { FormRow } from '@/components/FormRow';
import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { useMentionCandidates } from '@/features/mentions/useMentionCandidates';
import { nameFor, refusalWords } from '@/features/activity/sessionTags';
import { useApp, useReach } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { TAGS_MAX } from '@/data/remote';
import * as haptics from '@/lib/haptics';
import { webHitArea } from '@/lib/webHitArea';
import { colors, radius, spacing, typography } from '@/theme';

/** "Done" is one line of words: this much more above and below makes it 44 to tap (the website, which ignores hitSlop, as padding taken back by margins). */
const DONE_SLOP = { top: 13, bottom: 13, left: 8, right: 8 };
const DONE_WEB = webHitArea(DONE_SLOP.top, DONE_SLOP.left);

/**
 * "Tag players": the people in the clip, as chips. Tap the button to search —
 * the people closest to you first (useMentionCandidates). A tap on a name checks it and
 * tags them; the list stays open so you can tag several in a row, and a
 * second tap unchecks. Done closes the search. × on a chip takes one off.
 * Each tagged player is told, and the post shows up on their Tagged tab.
 *
 * `variant="row"` is the composer's look: one line of its settings list
 * ("Tag players   Maya, Jonah ›") that opens into the search in place, with
 * the tagged people as chips only while it is open.
 *
 * These are Instagram's tags: nobody is asked. A post carrying a match or a
 * practice has "Who was there" instead (the composer), whose people are
 * tagged on the session and asked to accept (owner, Oct 3).
 *
 * Who may be tagged is the session tags' rule (localRefusal): anyone it keeps
 * from you shows with the lock every other picker has and can't be picked; a
 * tap says so without saying why. The post itself leaves them off as well.
 */
export function TagPlayers({ tagged, onChange, variant = 'button', line = false, label = 'Tag players' }: {
  tagged: string[];
  onChange: (ids: string[]) => void;
  variant?: 'button' | 'row';
  /** As a row: the thin line above it (any row but the first). */
  line?: boolean;
  /** The row's words ("Tag people" in the composer opened from a session). */
  label?: string;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, restComing, actions } = useApp();
  useReach();
  const candidates = useMentionCandidates();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // Why the last tap tagged nobody (a locked name), in the pickers' words.
  const [note, setNote] = useState('');
  // Tagged people stay in the list, checked, so a second tap can untag them.
  const matches = open ? candidates(query, 8) : [];
  const close = () => { setOpen(false); setQuery(''); setNote(''); };
  const search = useRef<TextInput>(null);
  // This phone's quick answer, as in "Who was there" (the server is asked about each person listed, so a lock can show a moment later).
  const refusal = (id: string) => actions.tagHint(id);
  // And a post holds at most 20 people.
  const full = tagged.length >= TAGS_MAX;
  const tag = (id: string) => {
    const adding = !tagged.includes(id);
    const why = adding ? refusal(id) : null;
    if (why) { setNote(refusalWords(why, nameFor(byId(users).get(id), users))); return; }
    if (adding && full) return;
    setNote('');
    haptics.tap();
    onChange(adding ? [...tagged, id] : tagged.filter((t) => t !== id));
    // The box empties for the next name, and keeps the keyboard (owner, Oct 20: "after you @ someone,
    // the search thing should clear ... That way multi searching for tag is easier"). Untagging keeps it.
    if (adding) { setQuery(''); search.current?.focus(); }
  };
  const block = useRef<View>(null);
  const reveal = useRevealOnFocus();
  // As a row, the search takes the keyboard as it opens, and once names are
  // listed the whole block (box, chips, names) is lifted above the keys.
  useEffect(() => {
    if (!open || variant !== 'row') return undefined;
    const t = setTimeout(() => search.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open, variant]);
  useEffect(() => {
    if (open && variant === 'row' && matches.length) reveal(block.current);
  }, [open, variant, matches.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const chips = tagged.length ? (
    <View style={styles.row}>
      {tagged.map((id) => {
        const who = byId(users).get(id);
        if (!who) return null;
        return (
          <Press key={id} accessibilityRole="button" accessibilityLabel={`Remove ${who.name}`} onPress={() => onChange(tagged.filter((t) => t !== id))} style={styles.tagChip}>
            <Avatar name={who.name} seed={who.avatarSeed} uri={who.avatarUrl} size={22} />
            <Text style={styles.tagChipText}>{who.name}</Text>
            <Ionicons name="close" size={14} color={colors.textMuted} />
          </Press>
        );
      })}
    </View>
  ) : null;
  const results = matches.map(({ user, reason }) => {
    const on = tagged.includes(user.id);
    // Greyed with a lock: can't be tagged by you (a tap says why). Greyed alone: the post already tags 20 people.
    const lockedOut = !on && !!refusal(user.id);
    const off = !on && (lockedOut || full);
    const sub = lockedOut ? 'Can’t be tagged' : reason;
    return (
      <Press key={user.id} disabled={off && !lockedOut} accessibilityRole="button" accessibilityState={{ checked: on, disabled: off }} accessibilityLabel={on ? `Untag ${user.name}` : lockedOut ? `${user.name}, can’t be tagged` : `Tag ${user.name}`} onPress={() => tag(user.id)} style={styles.tagResult}>
        <View style={off && styles.dim}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={32} /></View>
        <View style={[{ flex: 1 }, off && styles.dim]}>
          <Text style={styles.tagName}>{user.name}</Text>
          <Text style={styles.tagHandle}>@{user.handle}{sub ? ` · ${sub}` : ''}</Text>
        </View>
        {lockedOut ? <View style={styles.lockBox}><Ionicons name="lock-closed-outline" size={16} color={colors.textFaint} /></View>
          : <PickBox style={[styles.check, on && styles.checkOn, off && styles.dim]}><PickMark on={on}><Ionicons name="checkmark" size={15} color={colors.brandInk} /></PickMark></PickBox>}
      </Press>
    );
  });
  const said = note ? <Text style={styles.note} accessibilityLiveRegion="polite">{note}</Text> : null;
  const fullNote = full && matches.length ? <Text style={[styles.tagHandle, styles.fullNote]}>{`A post can tag up to ${TAGS_MAX} people.`}</Text> : null;
  // (A name nobody here has, with most of the players still on their way, is not "no one".)
  const empty = !matches.length ? query && restComing ? <StillComing /> : <Text style={styles.tagHandle}>{query ? 'No one by that name.' : 'Start typing a name.'}</Text> : null;
  if (variant === 'row') {
    if (!open) {
      // First names: "Maya", "Maya, Jonah", then "Maya, Jonah +1".
      const names = tagged.map((id) => byId(users).get(id)?.name.split(' ')[0]).filter((n): n is string => !!n);
      const summary = names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
      return <FormRow line={line} icon="pricetag-outline" label={label} value={summary || undefined} chevron onPress={() => { setOpen(true); setQuery(''); }} />;
    }
    return (
      <View ref={block} style={[styles.rowBlock, line && styles.rowLine]}>
        <View style={styles.searchRow}>
          <View style={{ flex: 1 }}><Field inputRef={search} value={query} onChangeText={setQuery} placeholder="Search players" accessibilityLabel="Search for players to tag" autoCapitalize="none" autoCorrect={false} /></View>
          <Press reach={false} accessibilityRole="button" accessibilityLabel="Done tagging" onPress={close} hitSlop={DONE_SLOP} style={DONE_WEB}>
            <Text style={styles.cancel}>Done</Text>
          </Press>
        </View>
        {chips}
        {said}
        <View style={styles.resultsBox}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={styles.resultsInner}>
            {fullNote}
            {results}
            {empty}
          </ScrollView>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.tagBlock}>
      {/* Closed: one box button. Open: the search box, with Done beside it. */}
      {open ? (
        <View style={styles.searchRow}>
          <View style={{ flex: 1 }}><Field value={query} onChangeText={setQuery} placeholder="Search" /></View>
          <Press reach={false} accessibilityRole="button" accessibilityLabel="Done tagging" onPress={close} hitSlop={DONE_SLOP} style={DONE_WEB}>
            <Text style={styles.cancel}>Done</Text>
          </Press>
        </View>
      ) : (
        <Press accessibilityRole="button" accessibilityLabel="Tag players" onPress={() => { setOpen(true); setQuery(''); }} style={styles.button}>
          <Ionicons name="pricetag-outline" size={18} color={colors.brand} />
          <Text style={styles.buttonText}>Tag players</Text>
          {tagged.length ? <Text style={styles.count}>{tagged.length}</Text> : null}
        </Press>
      )}
      {chips}
      {open ? said : null}
      {open ? (
        <View style={styles.tagSearch}>
          {fullNote}
          {results}
          {empty}
        </View>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.brandDim },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cancel: { ...typography.bodyStrong, color: colors.brand, paddingHorizontal: 4 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  buttonText: { ...typography.smallStrong, color: colors.brand },
  count: { ...typography.smallStrong, color: colors.brandInk, backgroundColor: colors.brand, minWidth: 20, textAlign: 'center', borderRadius: 10, paddingHorizontal: 6, overflow: 'hidden' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tagBlock: { gap: spacing.sm },
  tagChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tagChipText: { ...typography.smallStrong, color: colors.text },
  tagSearch: { gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tagResult: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8 },
  tagName: { ...typography.smallStrong, color: colors.text },
  tagHandle: { ...typography.small, color: colors.textMuted },
  // A name that can't be tagged: dimmed, as in every other picker.
  dim: { opacity: 0.45 },
  // The lock where the tick box would be, the same size, so the rows still line up.
  lockBox: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  note: { ...typography.small, color: colors.textMuted, paddingHorizontal: spacing.xs },
  fullNote: { paddingVertical: 6 },
  // The open row: the search, the chips, then at most 240 of names that scroll.
  rowBlock: { gap: spacing.sm, paddingVertical: spacing.sm },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  resultsBox: { maxHeight: 240, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  resultsInner: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
});
