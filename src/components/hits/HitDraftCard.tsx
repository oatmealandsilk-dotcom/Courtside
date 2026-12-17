import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar } from '@/components/ui';
import { surfaceTint } from '@/components/place/SurfaceTag';
import type { HitAudience, HitRequest } from '@/data/types';
import { EVERYONE_FRIENDS_LINE } from '@/features/hits/audience';
import { FORMAT_LABEL } from '@/features/hits/format';
import { placeLabel } from '@/features/hits/flexible';
import { nameOf } from '@/features/hits/WhoSeesFirst';
import { surfaceKind, surfaceLabel } from '@/features/places/courtSurface';
import { useLoadedSurface } from '@/features/players/courts';
import { formatMiles } from '@/features/players/geo';
import * as haptics from '@/lib/haptics';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { Roll, brandOn } from './HitFormParts';

/** The parts of the hit you can tap to change, each opening its own choices under the card. */
export type HitSlot = 'when' | 'where' | 'game' | 'who' | 'note';

/**
 * Your hit as Open hits will draw it, while you make it (the hit page's look C): your face and "Your hit", the time,
 * the court and how far, the surface, the game and level with the spots left as a tag, and the note. Every part of it
 * is the control for itself: a dotted line under a part says it can be changed, and the part being changed is tinted
 * while its choices are open under the card. The card's foot, where a posted hit says who's in, says who sees it and
 * offers the note.
 */
export function HitDraftCard({ me, when, past, place, miles, format, level, spots, note, audience, forFriends, invited, needsInvite, active, onSlot }: {
  me: { name: string; avatarSeed?: string; avatarUrl?: string } | null;
  /** "Tomorrow 6:00 PM", as the posted card says it. */
  when: string;
  /** The time has gone by: said in the danger colour until it is changed. */
  past: boolean;
  place: HitRequest['place'] | null;
  miles?: number;
  format: HitRequest['format'];
  /** "NTRP 3.5–4.5" or "Any level". */
  level: string;
  spots: number;
  note: string;
  audience: HitAudience;
  forFriends: boolean;
  /** Who is ticked to invite, in words ("Sam and Ana"), when inviting. */
  invited?: string;
  needsInvite: boolean;
  active: HitSlot | null;
  onSlot: (slot: HitSlot) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const surface = surfaceKind(useLoadedSurface(place?.id));
  const placeWords = place ? placeLabel(place) : null;
  const milesText = miles === undefined ? null : formatMiles(miles);
  const who = nameOf(audience, forFriends);
  const whoIcon = audience === 'invite_only' ? 'lock-closed-outline' : audience === 'invite_first' ? 'time-outline' : forFriends ? 'people-outline' : 'earth-outline';
  const note1 = note.trim();

  /** One tappable part: a button saying what it is and what it holds; tinted while its choices are open. */
  const slot = (id: HitSlot, label: string, child: React.ReactNode, style?: object) => (
    <Pressable key={id} accessibilityRole="button" accessibilityState={{ expanded: active === id }} accessibilityLabel={label} accessibilityHint={active === id ? 'Its choices are open under the card' : 'Opens its choices under the card'}
      onPress={() => { haptics.untap(); onSlot(id); }} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      style={({ pressed }) => [styles.slot, style, active === id && styles.slotOn, pressed && active !== id && styles.slotPressed]}>
      {child}
    </Pressable>
  );
  const dotted = (id: HitSlot, brand = false) => (active === id ? null : brand ? styles.dottedBrand : styles.dotted);

  return (
      <View style={styles.card}>
        <View style={styles.head}>
          <Avatar name={me?.name ?? 'You'} seed={me?.avatarSeed ?? 'me'} uri={me?.avatarUrl} size={40} />
          <View style={styles.headWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.who, { color: brandOn(colors.surface) }]} numberOfLines={1}>Your hit</Text>
            {slot('when', `When: ${when}${past ? ', a time that has passed' : ''}`, (
              <Roll k={when}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.when, past && styles.danger, dotted('when')]} numberOfLines={1}>{when}</Text>
              </Roll>
            ), styles.slotWhen)}
          </View>
        </View>

        <View style={styles.facts}>
          {slot('where', placeWords ? `Where: ${placeWords}${milesText ? `, ${milesText}` : ''}` : 'Where: pick a court', (
            <Roll k={placeWords ?? '-'}>
              {placeWords ? (
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.place} numberOfLines={2}>
                  <Text style={dotted('where')}>{placeWords}</Text>
                  {milesText ? <Text style={styles.miles}>{` · ${milesText.replace(/ /g, ' ')}`}</Text> : null}
                </Text>
              ) : (
                <View style={styles.pick}>
                  <Ionicons name="location-outline" size={17} color={brandOn(colors.surface, colors.brandDim)} />
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.place, styles.pickText, dotted('where', true), { color: brandOn(colors.surface, colors.brandDim) }]}>Pick a court</Text>
                </View>
              )}
            </Roll>
          ), styles.slotWide)}

          {slot('game', `Game: ${FORMAT_LABEL[format]}, ${level}, ${spots} ${spots === 1 ? 'spot' : 'spots'} left`, (
            <View style={styles.meta}>
              {surface ? (
                <View style={styles.surface}>
                  <View style={[styles.surfaceDot, { backgroundColor: surfaceTint(surface) }]} />
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.details}>{surfaceLabel[surface]} ·</Text>
                </View>
              ) : null}
              <Roll k={`${format}|${level}`} style={[styles.detailsRoll, surface ? styles.afterSurface : null]}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.details} numberOfLines={1}>
                  <Text style={[styles.format, dotted('game')]}>{FORMAT_LABEL[format]}</Text>
                  <Text>{' · '}</Text>
                  <Text style={dotted('game')}>{level}</Text>
                </Text>
              </Roll>
              <Roll k={String(spots)} style={styles.tagRoll}>
                <View style={styles.tag}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.tagText}>{`${spots} ${spots === 1 ? 'spot' : 'spots'} left`}</Text>
                </View>
              </Roll>
            </View>
          ), styles.slotWide)}
        </View>

        {note1 ? slot('note', `Note: ${note1}`, (
          <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.note} numberOfLines={3}>{note1}</Text>
        ), styles.slotWide) : null}

        <View style={styles.foot}>
          {slot('who', `Who sees it: ${who}${invited ? `, ${invited}` : needsInvite ? ', pick who to invite' : ''}`, (
            <View style={styles.footItem}>
              <Ionicons name={whoIcon} size={16} color={colors.textMuted} />
              <Roll k={`${who}|${invited ?? ''}|${needsInvite}`} style={styles.shrink}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footText} numberOfLines={1}>
                  <Text style={[styles.footStrong, dotted('who')]}>{forFriends && audience === 'everyone' ? EVERYONE_FRIENDS_LINE.replace(/\.$/, '') : who}</Text>
                  {invited ? <Text>{` · ${invited}`}</Text> : needsInvite ? <Text style={[styles.footBrand, { color: brandOn(colors.surface, colors.brandDim) }]}> · pick who</Text> : null}
                </Text>
              </Roll>
            </View>
          ), styles.slotShrink)}
          {note1 ? null : slot('note', 'Add a note', (
            <View style={styles.footItem}>
              <Ionicons name="create-outline" size={16} color={colors.textMuted} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.footText, dotted('note')]}>Add a note</Text>
            </View>
          ))}
        </View>
      </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // Open hits' own card (HitCard with LESS_AI_HITS): the surface, a hairline round it, its corner and padding.
  card: { borderWidth: 1, borderColor: colors.border, gap: spacing.md, padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headWords: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  who: { ...typography.bodyStrong, color: colors.brand },
  when: { ...typography.title, fontSize: 20, lineHeight: 26, color: colors.text },
  danger: { color: colors.danger },
  facts: { gap: spacing.sm, alignItems: 'flex-start' },
  // A part: its words where the card puts them; the tint, while open, reaches a little past them.
  slot: { borderRadius: 8, marginHorizontal: -6, paddingHorizontal: 6, marginVertical: -4, paddingVertical: 4 },
  slotWhen: { marginTop: -1 },
  slotWide: { alignSelf: 'stretch' },
  slotShrink: { flexShrink: 1, minWidth: 0 },
  slotOn: { backgroundColor: colors.brandDim },
  slotPressed: { backgroundColor: colors.surfaceAlt },
  // The dotted line under a part that can be changed (the sheet's dotted break, drawn under words).
  dotted: { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: colors.borderStrong },
  dottedBrand: { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: colors.brand },
  place: { ...typography.body, ...font('500'), color: colors.text, lineHeight: 20, letterSpacing: -0.15 },
  miles: { ...font('400'), color: colors.textMuted, letterSpacing: 0 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pickText: { color: colors.brand, ...font('600') },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  surface: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  surfaceDot: { width: 7, height: 7, borderRadius: 4 },
  detailsRoll: { flexShrink: 1, minWidth: 0 },
  // Open hits' card pulls the game in after the surface's dot, so "Hard · Singles" reads as one line.
  afterSurface: { marginLeft: -4 },
  details: { ...typography.small, color: colors.textMuted },
  format: { ...font('600'), color: colors.text },
  tagRoll: { marginLeft: 'auto' },
  tag: { paddingHorizontal: 8, height: 22, borderRadius: 6, justifyContent: 'center', backgroundColor: colors.brandDim },
  tagText: { ...typography.caption, fontSize: 12, letterSpacing: 0, color: colors.text },
  note: { ...typography.body, color: colors.text, lineHeight: 21 },
  // The foot, under a hairline as a posted card's is: who sees it, and the note while there is none.
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.lg, rowGap: spacing.sm, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  footItem: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  shrink: { flexShrink: 1, minWidth: 0 },
  footText: { ...typography.small, color: colors.textMuted },
  footStrong: { ...font('600'), color: colors.text },
  footBrand: { ...font('600'), color: colors.brand },
});
