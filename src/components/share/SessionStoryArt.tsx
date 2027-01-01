import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { BrandMark } from '@/components/BrandMark';
import { CardWash, SessionCard, cardLook, type CardLook } from '@/components/session/SessionCard';
import { FullPhotoStory } from '@/components/share/FullPhotoStory';
import { SessionStamp } from '@/components/share/SessionStamp';
import { HeartRateOverlay, heartRateOf } from '@/components/share/HeartRateOverlay';
import { ShadedMark, type Halo } from '@/components/share/ShadedMark';
import { useShareDensity } from '@/components/share/density';
import { cropLayer } from '@/lib/crop';
import { duration } from '@/lib/format';
import { headSource, scoreLine } from '@/features/activity/format';
import { scoreScale } from '@/features/activity/score';
import { formatDistance } from '@/features/activity/workouts';
import type { ID, MediaCrop } from '@/data/types';
import type { SessionStory } from '@/features/share/sessionStory';
import { storyFullOn } from '@/features/share/storyFullLook';
import { useTheme, type ThemeName } from '@/theme/ThemeProvider';
import { colors, font } from '@/theme';
import { TextScale } from '@/theme/textScale';

/** The pictures a session can be shared as, in the order they are offered. */
export type StoryDesign = 'photo' | 'story' | 'card' | 'sticker' | 'overlay' | 'heart';
export const STORY_DESIGNS: { key: StoryDesign; label: string }[] = [
  { key: 'photo', label: 'Photo' },
  // Behind its own switch (storyFullLook.ts), off.
  ...(storyFullOn ? [{ key: 'story' as const, label: 'Story' }] : []),
  { key: 'card', label: 'Card' },
  // No Sticker (Dec 22, owner: "There should be no cards anymore"): a small card on nothing. Card with
  // See-through on is the same numbers with nothing filled, edge to edge.
  // Clear is no longer a design of its own but the first colour dot (Oct 15, owner: "there should not be
  // multiple of same formats"): Sticker under it was the very same picture.
  { key: 'overlay', label: 'Overlay' },
];

/**
 * What is behind a design's words, the same choice for every one (Dec 26, owner: "All of these should be the same
 * showing background and then option to switch it off"):
 *
 * - 'photo': your photo, edge to edge, white words straight on it (where the screen starts);
 * - 'color': a court's colour filling the story in the photo's place;
 * - 'none': nothing at all, a see-through sticker to lay over a story of your own.
 */
export type StoryGround = 'photo' | 'color' | 'none';

/** CourtSide's own looks, whose colour is the session card's ground rather than a court's solid colour. */
const OWN_GROUND: ReadonlySet<ThemeName> = new Set<ThemeName>(['clean', 'default', 'night']);
/** What goes behind a shared picture in Instagram's own editor (share-session's storyLook). */
export const ownGround = (theme: ThemeName) => OWN_GROUND.has(theme);

/**
 * The designs offered for this session: the four, and "Heart rate"
 * (HeartRateOverlay.tsx) after the Overlay for a post that shares both its
 * zones and its heart rate (Oct 10, owner), for everyone, on a phone and on
 * the web. A session never posted, or posted without them, has the four.
 */
export function storyDesigns(story: SessionStory | null): { key: StoryDesign; label: string }[] {
  if (!story || !heartRateOf(story.session)) return STORY_DESIGNS;
  return [...STORY_DESIGNS, { key: 'heart', label: 'Heart rate' }];
}

/**
 * A session as an Instagram story, 9:16, drawn at any width (everything
 * scales with it), with the CourtSide lockup on it:
 *
 * - 'photo': the session's small stamp in the picture's lower left, clear of Instagram's buttons;
 * - 'story': the post's title, the score or the time big, and the heart rate zones as a thin bar (FullPhotoStory.tsx);
 * - 'card':  the session card's own layout, filling the story;
 * - 'sticker': the stamp alone in the middle (not offered since Dec 22);
 * - 'overlay': the numbers and the logo alone;
 * - 'heart': the time and calories over one bar per heart-rate zone, only for a post that shares its zones and
 *   heart rate (HeartRateOverlay.tsx).
 *
 * `ground` is what is behind the words (StoryGround above). On the photo and on nothing the words are white, in no
 * court's colours, with the mark in CourtSide's bright green (Oct 15, owner).
 *
 * Only what `story` carries is drawn: its maker (sessionStory.ts) has
 * already left out health numbers that were not shared and a teen's court.
 */
export function SessionStoryArt({ design, story, width, photo, crop, hidden = [], onPhotoLoad, ground: asked }: {
  design: StoryDesign;
  story: SessionStory;
  width: number;
  /** The photo behind the words: the post's own, or one picked here. */
  photo?: string;
  /** The post's own is a clip's cover, cut like this. None for one picked here. */
  crop?: MediaCrop;
  hidden?: ID[];
  /** Told when the photo has drawn (or failed), so the picture waits for it. */
  onPhotoLoad?: (ok: boolean) => void;
  /** What is behind the words. */
  ground: StoryGround;
}) {
  const { theme } = useTheme();
  // Fixed-point shadows grow with a sharper copy (density.ts), so it looks the same.
  const d = useShareDensity();
  // One source object per photo: a new one each draw makes a browser load it again.
  const source = useMemo(() => (photo ? { uri: photo } : undefined), [photo]);
  // The photo asked for with none picked yet: the court's own colour stands in for it (deep green until Dec 30, 2026).
  const ground: StoryGround = asked === 'photo' && !photo ? 'color' : asked;
  const height = Math.round((width * 16) / 9);
  // CourtSide's own courts in a colour: the session card's ground, soft or dark, with the card's inks (Dec 30, 2026, owner:
  // "Big cards though and stuff need to not be green"). A city keeps its solid colour and white words.
  const own = ground === 'color' && OWN_GROUND.has(theme) ? cardLook(theme) : undefined;
  const over: TextStyle | undefined = own && { color: own.ink, textShadowColor: 'transparent' };
  const common = { session: story.session, author: story.author, eyebrow: story.eyebrow, place: story.place, hidden, brand: true, play: false, picture: true } as const;

  // White words in no court's colours: on the photo, and on nothing.
  const clear = ground !== 'color';
  /** Card, Overlay and Heart rate on whichever ground is picked. */
  const grounded = (words: React.ReactElement) => {
    if (ground === 'none') return words;
    if (ground === 'color') return <Filled width={width} height={height} look={own}>{words}</Filled>;
    return (
      <View collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: colors.court }}>
        <PhotoGround source={source} crop={crop} onPhotoLoad={onPhotoLoad} />
        {/* Their words run the whole height, so one even shade over all of it rather than Photo's low down. */}
        <View style={[StyleSheet.absoluteFill, styles.dim]} />
        {words}
      </View>
    );
  };

  if (design === 'story') {
    const full = <FullPhotoStory story={story} width={width} photo={ground === 'photo' ? photo : undefined} crop={crop} onPhotoLoad={onPhotoLoad} bare={ground !== 'photo'} look={own} />;
    return ground === 'color' ? <Filled width={width} height={height} look={own}>{full}</Filled> : full;
  }

  if (design === 'card') {
    const card = (
      <View collapsable={false} style={{ width, height }}>
        {/* Instagram's own buttons cover roughly the top 13% and the bottom 17%: the numbers keep clear of both. */}
        {/* The session's saved score is on it by itself (Oct 6): added or changed in the session's edit, never here. */}
        <SessionCard {...common} width={width} aspect={9 / 16} radius={0} scale={1.14} inset={{ top: Math.round(height * 0.12), bottom: Math.round(height * 0.11) }} clear={clear} />
      </View>
    );
    // In a court's colour the card brings its own fill, wash and court lines.
    return ground === 'color' ? card : grounded(card);
  }

  if (design === 'heart') {
    // The zones as bars under the time and calories (Oct 10, owner): only when the post shares them;
    // else (never offered then, but asked for anyway) the Overlay below.
    const hr = heartRateOf(story.session);
    if (hr) return grounded(<HeartRateOverlay hr={hr} width={width} look={own} />);
  }

  if (design === 'overlay' || design === 'heart') {
    // Strava's overlay (Oct 4): just the numbers and the mark in white on nothing, to lay over any story.
    const s = story.session;
    const score = scoreLine(s);
    const stats = [
      score ? { label: 'Score', value: score } : null,
      { label: 'Time', value: duration(s.minutes) },
      // A workout's distance (migration 107); tennis never has one.
      s.workout && formatDistance(s.distanceM) ? { label: 'Distance', value: formatDistance(s.distanceM)! } : null,
      s.kcal ? { label: 'Calories', value: `${s.kcal}` } : null,
      // Max HR is the number worth showing; Avg HR only when there is no max (an average typed in by hand):
      // fewer, bigger numbers read better on a story (Oct 17, owner: "Drop avg hr"). It stays on Heart rate and the post.
      s.avgHr && s.maxHr == null ? { label: 'Avg HR', value: `${s.avgHr} bpm` } : null,
      s.maxHr != null ? { label: 'Max HR', value: `${s.maxHr} bpm` } : null,
    ].filter((x): x is { label: string; value: string } => !!x);
    const u = width / 360;
    // A soft dark shadow under the logo, as the white numbers have (Oct 9, owner: "the white shadow is off putting").
    const halo: Halo = 'dark';
    const numbers = (
      // Centred on what Instagram leaves clear (its buttons cover about 13% at the top and 17% at the
      // foot), so the bigger logo under the numbers stays clear of the reply bar.
      <View collapsable={false} style={[styles.centre, { width, height, gap: 14 * u, paddingBottom: 26 * u }]}>
        {headSource(s) ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.overLabel, { fontSize: 17 * u, lineHeight: 22 * u, textShadowRadius: 6 * d }, over]}>{headSource(s)}</Text> : null}
        {stats.map((st) => {
          // A long score (tiebreak points since Oct 10, like 7–6(5) 6–7(3) (10–7)) a little smaller, so it stays on
          // one line across the story; a longer one still (five sets with tiebreaks) goes onto a second line, centred.
          const k = st.label === 'Score' ? scoreScale(st.value, 15) : 1;
          return (
            <View key={st.label} style={styles.centre}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.overLabel, { fontSize: 15 * u, lineHeight: 20 * u, textShadowRadius: 6 * d }, over]}>{st.label}</Text>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.overValue, { textShadowRadius: 8 * d, fontSize: 36 * u * k, lineHeight: 42 * u * k, maxWidth: 320 * u, textAlign: 'center' }, over, own && { color: own.figure }]}>{st.value}</Text>
            </View>
          );
        })}
        {/* The logo in CourtSide's own colour (Oct 4, owner), half as big again (Oct 9, owner: "our logo rn
            is good. lets just make it bigger more prominent"): the wordmark as the sign-in page sets it, a
            little under the numbers' size. Its soft light edge is wider and brighter, so the deep green
            stands off a green, blue or night court; the bright green, the same on
            every court (Oct 10, owner), gets a soft dark shadow instead, as the white numbers have. */}
        <View style={[styles.overBrand, { gap: 8 * u, marginTop: 12 * u }]}>
          {own ? <BrandMark size={33 * u} color={own.figure} weight={1.5} /> : <ShadedMark size={33 * u} u={u} color={colors.brandBright} halo={halo} weight={1.5} sideWeight={1.05} />}
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.overWord, { fontSize: 30 * u, lineHeight: 36 * u, letterSpacing: -0.9 * u, color: own ? own.figure : colors.brandBright }, own ? null : wordHalo(halo, u)]}>CourtSide</Text>
        </View>
      </View>
    );
    return grounded(numbers);
  }

  if (clear && design === 'sticker') {
    // The Sticker without its card: white on nothing, no shadow round a box that is not there. Bigger than the
    // filled Sticker (Oct 15, owner: "make the clear one more visable"): with no box to frame it, its words need the room.
    const cardW = Math.round(width * 0.84);
    return (
      <View collapsable={false} style={[styles.centre, { width, height }]}>
        <SessionStamp session={story.session} author={story.author} eyebrow={story.eyebrow} place={story.place} hidden={hidden} width={cardW} clear />
      </View>
    );
  }

  if (design === 'sticker') {
    // The stamp alone, so it sits on someone's own story without taking it over (Oct 3, Oct 4).
    const cardW = Math.round(width * 0.62);
    return (
      <View collapsable={false} style={[styles.centre, { width, height }]}>
        <View style={[styles.sticker, { borderRadius: Math.round(20 * (cardW / 300)) }, d !== 1 && dropShadow(d)]}>
          <SessionStamp session={story.session} author={story.author} eyebrow={story.eyebrow} place={story.place} hidden={hidden} width={cardW} />
        </View>
      </View>
    );
  }

  // Small in the corner: the photo is the story, the stamp is the signature (Oct 3, owner). With nothing filled, a
  // little bigger so its words carry; in a court's colour, on that same colour, so the two read as one.
  const stamp = (
    <View style={[styles.corner, { left: Math.round(width * 0.06), bottom: Math.round(height * 0.17) }]}>
      <SessionStamp session={story.session} author={story.author} eyebrow={story.eyebrow} place={story.place} hidden={hidden} width={Math.round(width * 0.68)} clear={clear} />
    </View>
  );
  return (
    <View collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: ground === 'none' ? undefined : ground === 'color' ? cardLook(theme).fill : colors.court }}>
      {own ? <CardWash look={own} radius={0} edge={false} keepGlow /> : null}
      {ground === 'photo' ? <PhotoGround source={source} crop={crop} onPhotoLoad={onPhotoLoad} /> : null}
      {/* A soft shade low down, so the words read on a bright photo too. */}
      {ground === 'photo' ? <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.22)']} style={[styles.shade, { height: height * 0.35 }]} /> : null}
      {stamp}
    </View>
  );
}

/** The stamp's drop shadow (styles.sticker) for a copy drawn `d` times finer: its points grow with it. */
const dropShadow = (d: number) => ({ boxShadow: `0px ${6 * d}px ${22 * d}px rgba(0, 0, 0, 0.32)` });

/** The wordmark's halo, matching the mark's (ShadedMark): a glow all round, or a shadow a touch below. */
function wordHalo(halo: Halo, u: number): TextStyle {
  return halo === 'light'
    ? { textShadowColor: 'rgba(255,255,255,0.8)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 * u }
    : { textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 0.8 * u }, textShadowRadius: 7 * u };
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  overLabel: { color: '#FFFFFF', ...font('600'), textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6 },
  overValue: { color: '#FFFFFF', ...font('700'), letterSpacing: -0.3, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8 },
  overBrand: { flexDirection: 'row', alignItems: 'center' },
  // Inter ExtraBold: the logo was "too thin" over a photo, Black a tiny bit too thick (Oct 9, owner).
  overWord: { ...font('900') },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sticker: { position: 'absolute', boxShadow: '0px 6px 22px rgba(0, 0, 0, 0.32)' },
  corner: { position: 'absolute' },
  dim: { backgroundColor: 'rgba(0,0,0,0.34)' },
});

/** The photo edge to edge. */
function PhotoGround({ source, crop, onPhotoLoad }: { source?: { uri: string }; crop?: MediaCrop; onPhotoLoad?: (ok: boolean) => void }) {
  return source ? <Image source={source} resizeMode="cover" style={cropLayer(crop, 9 / 16)} onLoad={() => onPhotoLoad?.(true)} onError={() => onPhotoLoad?.(false)} /> : null;
}

/** A story's whole ground in the court's colour: Story, Overlay and Heart rate in a colour. `look`: CourtSide's own, the session card's ground. */
function Filled({ width, height, look, children }: { width: number; height: number; look?: CardLook; children: React.ReactNode }) {
  return (
    <View collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: look ? look.fill : colors.brand }}>
      {look ? <CardWash look={look} radius={0} edge={false} keepGlow /> : null}
      {children}
    </View>
  );
}
