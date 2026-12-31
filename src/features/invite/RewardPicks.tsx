import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PickBox, PickMark } from '@/components/PickEase';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { RisingSheet, SheetGrabber } from '@/components/RisingSheet';
import { InkButton, PlainActions, TextAction } from '@/components/plain/Plain';
import type { RewardPick, RewardPickInput } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { CASH, REWARDS, REWARD_COLOURS, REWARD_ITEMS, ONE_SIZE, cashWords, pickWords, type Reward, type RewardItemId } from './affiliate';

/*
 * Reward picks on an affiliate's Invites page (migration 244; owner, Dec 17:
 * "each tier people should be able to switch for something. So tier 1 they
 * can get a regular shirt or performance tee or cap, and tier two same and
 * then 3 and 4 is joggers hoodie etc they can make an exchange"; the steps
 * since: "25,50,75", and "75 is sweapants and ambassador").
 *
 * A step they have reached and not picked for shows Choose on its row: a
 * small sheet with the pieces that step offers (REWARDS' choices), the colour
 * (cream or court green) and the size (XS–XXL; the cap is one size), and
 * Save. Once saved the row says what they picked ("Cap · Cream") with Change,
 * until the owner marks it sent on Admin → Invites; then "Sent", and no more
 * changes (the server holds to the same rules).
 *
 * Before the picks are known, or when they cannot be asked (before migration
 * 244 runs), a reached step says "Unlocked" exactly as it did.
 */

export interface RewardPicks {
  /** Null while not known, or when they could not be asked: reached steps then say only "Unlocked". */
  picks: RewardPick[] | null;
  of: (tier: number) => RewardPick | undefined;
  /** Opens the sheet for a step. */
  choose: (reward: Reward) => void;
  /** The sheet, drawn once by the page that uses this. */
  sheet: React.ReactNode;
  /** The step just saved, and how many saves so far: its row answers each one (the tile settles in). */
  saved: { tier: number; n: number } | null;
}

/** The picks for someone with `counted` players, and the sheet that makes them. Asks only once a step is reached. */
export function useRewardPicks(counted: number): RewardPicks {
  const { actions } = useApp();
  const [picks, setPicks] = useState<RewardPick[] | null>(null);
  const [open, setOpen] = useState<Reward | null>(null);
  const [saved, setSaved] = useState<{ tier: number; n: number } | null>(null);
  const reachedAny = counted >= REWARDS[0].at;
  useEffect(() => {
    if (!reachedAny) return undefined;
    let on = true;
    actions.fetchMyRewardPicks().then((list) => { if (on) setPicks(list); }, () => { /* not asked: "Unlocked", as before */ });
    return () => { on = false; };
  }, [actions, reachedAny]);
  const of = useCallback((tier: number) => picks?.find((p) => p.tier === tier), [picks]);
  const save = useCallback(async (input: RewardPickInput) => {
    const saved = await actions.saveRewardPick(input, !!picks?.some((p) => p.tier === input.tier)).catch((e: unknown) => {
      // Refused, most likely sent since this page opened: asked for again, so the row behind the sheet says Sent, not
      // "your pick" with Change still on it (sweep Dec 29). The sheet says why, as before.
      void actions.fetchMyRewardPicks().then(setPicks, () => undefined);
      throw e;
    });
    setPicks((was) => [...(was ?? []).filter((p) => p.tier !== saved.tier), saved].sort((a, b) => a.tier - b.tier));
    setSaved((was) => ({ tier: saved.tier, n: (was?.n ?? 0) + 1 }));
  }, [actions, picks]);
  const sheet = (
    <PickSheet
      reward={open}
      pick={open ? of(open.at) : undefined}
      onClose={() => setOpen(null)}
      onSave={save}
    />
  );
  return { picks, of, choose: setOpen, sheet, saved };
}

/** A reached step's name on its row: what they picked, else the choice ("Pick one: CourtSide tee, performance tee or cap", "Hoodie"). */
export const stepTitle = (r: Reward, pick: RewardPick | undefined) => (pick ? pickWords(pick) : r.name);

/**
 * The line under it: "50 players · pick the color and size" before they pick;
 * once picked, "25 players · your pick" or "· sent", with what comes with it
 * whatever they picked ("plus the Ambassador badge").
 */
export function stepNote(r: Reward, pick: RewardPick | undefined): string {
  const after = pick ? [r.extra ? `plus the ${r.extra}` : '', pick.sentAt ? 'sent' : 'your pick'] : [r.note ?? ''];
  return [`${r.at} players`, ...after].filter(Boolean).join(' · ');
}

/** What a screen reader says for a step's words (a reached step's action is a button of its own). */
export function stepSpoken(r: Reward, pick: RewardPick | undefined): string {
  if (!pick) return `${r.name}${r.note ? `, ${r.note}` : ''}, at ${r.at} players. Unlocked.`;
  return `Your pick at ${r.at} players: ${pickWords(pick).replace(/ · /g, ', ')}${r.extra ? `, plus the ${r.extra}` : ''}. ${pick.sentAt ? 'Sent.' : 'Not sent yet.'}`;
}

/** The end of a reached step's row: Choose, Change, "Sent", or "Unlocked" while the picks are not known. */
export function PickAction({ reward, picks }: { reward: Reward; picks: RewardPicks }) {
  const styles = useThemedStyles(styleDefinitions);
  const pick = picks.of(reward.at);
  if (pick?.sentAt) return <Text style={styles.sentText}>Sent</Text>;
  if (!picks.picks) {
    return (
      <View style={styles.done}>
        <Ionicons name="checkmark-circle" size={16} color={colors.brand} />
        <Text style={styles.doneText}>Unlocked</Text>
      </View>
    );
  }
  const open = () => { haptics.tap(); picks.choose(reward); };
  return pick ? (
    <TextAction small tone="brand" label="Change" accessibilityLabel={`Change your pick at ${reward.at} players`} onPress={open} />
  ) : (
    <InkButton small tone="brand" label="Choose" accessibilityLabel={`Choose your reward at ${reward.at} players`} onPress={open} />
  );
}

/** The small sheet: the step's pieces, the colour, the size, or the step's cash instead; Save. */
function PickSheet({ reward, pick, onClose, onSave }: {
  reward: Reward | null;
  pick: RewardPick | undefined;
  onClose: () => void;
  onSave: (input: RewardPickInput) => Promise<void>;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const visible = !!reward;
  const bottom = useModalSheetBottom(visible, spacing.xxl);
  // What the sheet shows while it drops away, too.
  const [shown, setShown] = useState<Reward | null>(reward);
  const [item, setItem] = useState<RewardItemId | null>(null);
  // Cash in place of the gear: the gear's choices stay as they were, faded, and a tap on any of them goes back to it.
  const [cash, setCash] = useState(false);
  const [colour, setColour] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Each opening starts from their pick for that step, or from nothing.
  useEffect(() => {
    if (!reward) return;
    setShown(reward);
    // One piece on offer: it is chosen already, only its colour and size are theirs to pick.
    const known = pick && reward.choices.includes(pick.item as RewardItemId) ? (pick.item as RewardItemId) : reward.choices.length === 1 ? reward.choices[0] : null;
    setItem(known);
    setCash(pick?.item === CASH);
    setColour(pick?.colour && REWARD_COLOURS.some((c) => c.id === pick.colour) ? pick.colour : null);
    const fits = known ? (REWARD_ITEMS[known].sizes as readonly string[]) : [];
    setSize(pick?.size && fits.includes(pick.size) ? pick.size : fits.length === 1 ? fits[0] : null);
    setError('');
    setSaving(false);
    // Only when it opens (or opens on another step): never while it is up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reward?.at]);
  const r = reward ?? shown;
  if (!r) return null;
  const single = r.choices.length === 1;
  const sizes = item ? REWARD_ITEMS[item].sizes : [];
  const oneSize = sizes.length === 1 && sizes[0] === ONE_SIZE;
  const ready = cash || (!!item && !!colour && (oneSize || !!size));
  const same = !!pick && (cash ? pick.item === CASH : pick.item === item && pick.colour === colour && pick.size === (oneSize ? ONE_SIZE : size));
  const pickItem = (id: RewardItemId) => {
    haptics.tick();
    setCash(false);
    setItem(id);
    setError('');
    const fits = REWARD_ITEMS[id].sizes;
    // The cap is one size; anything else keeps a size it comes in.
    setSize((was) => (fits.length === 1 ? fits[0] : was && (fits as readonly string[]).includes(was) ? was : null));
  };
  const save = async () => {
    if (!ready || saving) return;
    if (same) { onClose(); return; }
    setSaving(true);
    setError('');
    try {
      await onSave(cash ? { tier: r.at, item: CASH, colour: null, size: null } : { tier: r.at, item: item!, colour: colour!, size: oneSize ? ONE_SIZE : size! });
      // A light tap as it lands; the row then settles its tick in (AffiliateDashboard).
      haptics.reward();
      onClose();
    } catch (e) {
      haptics.reject();
      setError(e instanceof Error ? e.message : 'That didn’t save. Try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <RisingSheet visible={visible} onClose={onClose} closeLabel="Close" stays={saving || (!same && (cash || !!colour || !!size || (!!item && !single)))} sheetStyle={[styles.sheet, { paddingBottom: bottom }]}>
      <SheetGrabber style={styles.grabber} />
      <View style={styles.body}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title} accessibilityRole="header">{pick ? `Your reward at ${r.at} players` : `You reached ${r.at} players`}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
          {`${single ? `${REWARD_ITEMS[r.choices[0]].name}${r.extra ? `, with the ${r.extra}` : ''}: pick the color and size` : `Pick one${r.extra ? `; the ${r.extra} comes with it` : ''}`}. You can change it until it’s sent.`}
        </Text>

        <View style={cash && styles.faded}>
          {single ? null : (
            <View accessibilityRole="radiogroup" accessibilityLabel="Item" style={styles.items}>
              {r.choices.map((id, i) => {
                const on = !cash && item === id;
                return (
                  <Press
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={REWARD_ITEMS[id].name}
                    onPress={() => pickItem(id)}
                    style={[styles.item, i > 0 && styles.rule]}
                  >
                    <PickBox style={[styles.radio, on && styles.radioOn]}><PickMark on={on}><View style={styles.radioDot} /></PickMark></PickBox>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.itemName, on && styles.itemNameOn]}>{REWARD_ITEMS[id].name}</Text>
                  </Press>
                );
              })}
            </View>
          )}

          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>Color</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Color" style={styles.chips}>
            {REWARD_COLOURS.map((c) => (
              <Chip key={c.id} label={c.name} on={!cash && colour === c.id} onPress={() => { haptics.tick(); setCash(false); setColour(c.id); setError(''); }} />
            ))}
          </View>

          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>Size</Text>
          {oneSize ? (
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.oneSize}>One size</Text>
          ) : item ? (
            <View accessibilityRole="radiogroup" accessibilityLabel="Size" style={styles.chips}>
              {sizes.map((s) => (
                <Chip key={s} label={s} on={!cash && size === s} onPress={() => { haptics.tick(); setCash(false); setSize(s); setError(''); }} />
              ))}
            </View>
          ) : (
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.oneSize}>Pick an item first</Text>
          )}
        </View>

        {/* Or the step's cash (owner: "Ok so 60%"): below the gear, quieter, a whole row to tap. */}
        <Press
          accessibilityRole="radio"
          accessibilityState={{ checked: cash }}
          accessibilityLabel={`Or take ${cashWords(r.at)} instead of the gear${r.extra ? `. You still get the ${r.extra}` : ''}`}
          onPress={() => { haptics.tick(); setCash(true); setError(''); }}
          style={styles.cash}
        >
          <View style={[styles.radio, cash && styles.radioOn]}>{cash ? <View style={styles.radioDot} /> : null}</View>
          <View style={styles.cashWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.cashText, cash && styles.cashTextOn]}>{`Or take ${cashWords(r.at)} instead`}</Text>
            {r.extra ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cashNote}>{`You still get the ${r.extra}`}</Text> : null}
          </View>
        </Press>

        {error ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        <PlainActions style={styles.actions}>
          <TextAction tone="muted" label="Cancel" onPress={onClose} />
          <InkButton label="Save" accessibilityLabel={`Save your reward at ${r.at} players`} disabled={!ready} loading={saving} onPress={() => void save()} />
        </PlainActions>
      </View>
    </RisingSheet>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  // A reached step's end: as "Unlocked" always looked.
  done: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  doneText: { ...typography.smallStrong, color: colors.text },
  sentText: { ...typography.smallStrong, color: colors.textMuted },

  // The sheet: the small menus' own (WhoSeesFirst, MenuSheet).
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: spacing.sm },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.md },
  body: { paddingHorizontal: spacing.xl },
  title: { ...typography.heading, color: colors.text },
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 19, marginTop: spacing.xs },
  items: { marginTop: spacing.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  itemName: { ...typography.body, color: colors.text, flex: 1 },
  itemNameOn: { ...font('600') },
  label: { ...typography.smallStrong, color: colors.textMuted, marginTop: spacing.lg, marginBottom: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minWidth: 44, height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  // Chosen: the court's colour with its own ink on it, which reads on every court.
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { ...typography.smallStrong, color: colors.text },
  chipTextOn: { color: colors.brandInk },
  oneSize: { ...typography.body, color: colors.textMuted },
  // The gear while cash is picked: still there, a tap away.
  faded: { opacity: 0.4 },
  cash: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, marginTop: spacing.lg, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cashWords: { flex: 1 },
  cashText: { ...typography.body, color: colors.textMuted },
  cashTextOn: { color: colors.text, ...font('600') },
  cashNote: { ...typography.small, color: colors.textFaint },
  error: { ...typography.small, color: colors.danger, marginTop: spacing.md },
  actions: { marginTop: spacing.lg },
});
