import { PRESS_SHRINK } from '@/theme/press';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Press } from '@/components/Press';
import { SwipePressable } from '@/components/SwipePressable';
import Ionicons from '@expo/vector-icons/Ionicons';

import { BrandMark } from '@/components/BrandMark';
import { Avatar, selfTint } from '@/components/ui';
import { CardWash, boxLook, cardLook, quietBox, type CardLook } from '@/components/session/SessionCard';
import { CountUp } from '@/components/session/CountUp';
import type { PlayerProfile, SurfacePreference, User } from '@/data/types';
import { mixHex } from '@/features/activity/zones';
import { useReducedMotion } from '@/lib/useReducedMotion';
import {
  backhandWord, cityOf, daysUntil, factsList, gameSaid, handWord, handsLine, joinedItem, plainLine, ratingText, shortDate, stripItems, styleWord, surfaceOf, surfaceSlot, surfaceWord,
  tournamentName, type StripItem,
} from '@/features/players/tennisProfile';
import { usePerWeek } from '@/features/players/usePerWeek';
import { isOfficial } from '@/features/players/official';
import { markSaid, ratingHidden, ratingMark } from '@/features/players/ratingProof';
import { markWords } from '@/components/RatingMarkWords';
import { OfficialCheck } from '@/components/OfficialCheck';
import { themes, useTheme } from '@/theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SCALES } from '@/features/players/ratingScales';
import { colors, font, inkOn, lift, pageIsDark, spacing, withAlpha } from '@/theme';
import { TENNIS_BAND_SOLID, cleanEdgePick, edgeFadeDark } from '@/features/players/makeover/tennisProfileLook';
import { CourtGlow } from '@/components/tennis/CourtGlow';
import { CleanGreen, WashBand } from '@/components/tennis/makeover/SoftWash';
import { TextScale } from '@/theme/textScale';
import { useMyId, useUsers } from '@/store/AppContext';
import { byFace } from '@/store/byId';
import { LESS_AI, LESS_AI_ROUND2, corner } from '@/theme/look';
import { initials } from '@/lib/format';
import { PROFILE_POLISH } from '@/features/profile/profilePolish';
import { EaseSwatch, GlideText, RollRating, SoftSwap, SoftText } from './SetupMotion';
import { InText } from './softLayer';


/**
 * How Clean's light Tennis profile banner stands out: 'now' as it is; 'A' soft green wash; 'B' green edge + green rating;
 * 'C' lifted with a thin green top line + green rating; 'D' in between A and C (owner, Oct 25: "For card in between a and c"):
 * A's soft wash, lifted a little off the page, the rating in green, no hard line.
 */
const BANNER_POP = 'D' as 'now' | 'A' | 'B' | 'C' | 'D';

/** The rating's count: once per player per time the app is open, never on every visit. */
const played = new Set<string>();

/**
 * A player's card: the session box's twin, coloured by the very same look
 * (cardLook) and fade (CardWash) in every court, so the two always match
 * (Oct 5, owner: "The tennis profile card should be the same as activity
 * card. Like the colors and stuff"): each court's shirt (Oct 6), the cream
 * one on the CourtSide court, the shirt's own colour and lettering on the
 * city courts. On it the rating once, big, its system beside it, how they
 * play, and the few numbers worth knowing. `full` heads the Tennis profile
 * page; `banner` is the smaller one on a profile, the whole of it a link to
 * the page.
 *
 * Oct 5, owner: no level words under the rating ("Advanced junior / D3"),
 * and no ruler of ticks under it: the number and its system say it.
 */
export function PlayerCard({ user, variant, onPress, setup, quiet = false, between, wash = false, edge = false }: {
  user: User;
  variant: 'full' | 'banner' | 'setup';
  /** The banner's link. */
  onPress?: () => void;
  /** The quieter Profile (features/profile/profileQuiet): the banner as a plain section of the page, not a card. */
  quiet?: boolean;
  /** The Profile looks in between today and quieter (profileQuiet mid1 / mid2 / mid3), the banner only. */
  between?: Between;
  /** The setup card's draft (variant 'setup'): what has been answered so far. */
  setup?: SetupDraft;
  /** Your own Profile tab, with the Tennis profile's look 'B' (makeover/tennisProfileLook): the plain section (quiet or
   * mid3) on a soft edge-to-edge wash. 'green': the Profile tab on Clean (OLD_TENNIS_CARD): the old card's green (now
   * the Sage), edge to edge behind the plain section or as the card itself. 'card': the same on the other courts, in
   * the court's own old card (cardLook with its fade). Another player's page passes the same as your Profile tab
   * (Dec 19), so their banner is drawn as yours is; every other banner never gets it. */
  wash?: boolean | 'green' | 'card';
  /** Your own Profile tab, and another player's page (Dec 19), with TENNIS_CARD_EDGE (makeover/tennisProfileLook): the banner on the card's own ground
   * (CardGround) from one edge of the screen to the other, no frame, in the card's colours. */
  edge?: boolean;
}) {
  if (variant === 'setup') return <SetupCard user={user} draft={setup ?? { rated: false, years: null }} />;
  return <ShownCard user={user} variant={variant} onPress={onPress} quiet={quiet && variant === 'banner'} between={variant === 'banner' ? between : undefined} wash={variant === 'banner' ? wash : false} edge={variant === 'banner' && edge} />;
}

/**
 * The Tennis profile card's own ground, edge to edge (TENNIS_CARD_EDGE, Dec 18), with no corner, edge, rim or shadow.
 * `bleed` is the page's side margin it reaches past to the screen's edges. Lay it first; it fills its parent's height,
 * and nothing on it moves.
 *
 * Solid (TENNIS_BAND_SOLID, Dec 19, owner: "Sage is best but make it not fade actually. Make all of them not faded"):
 * the card's own fill alone, one colour from edge to edge and top to bottom on every court, in the phone's dark mode
 * too: no glow, shirt corners, soft corner wash or fade into the page. Off, it is drawn as the rounded card draws its
 * inside (Clean's old green with its glow, a court's shirt corners, a light court's soft corner and the soft wash the
 * light card adds, BANNER_POP), as shipped Dec 18.
 */
export function CardGround({ look, green, bleed, above = 0, below = 0 }: {
  look: CardLook;
  green: boolean;
  bleed: number;
  /** The empty room above and below the section (the page's gap to its neighbours): a fade into the page may reach
   * into it, so the band eases out there instead of over the words. Nothing is drawn there without a fade. */
  above?: number;
  below?: number;
}) {
  const { theme } = useTheme();
  const pop = look.plain ? BANNER_POP : 'now';
  const dark = pageIsDark();
  // Clean's band look (CLEAN_EDGE_LOOK) on its light page; a dark page's fade (EDGE_FADE_DARK, off).
  const pick = green && !dark ? cleanEdgePick() : 'today';
  const fade = edgeFadeFor(dark && edgeFadeDark(), theme);
  const top = fade.top > 0 ? above : 0;
  const bottom = fade.bottom > 0 ? below : 0;
  const washed = !TENNIS_BAND_SOLID;
  // Solid on Melbourne, Paris and London: their tint, not the near-white surface (TINTED_BANDS).
  const fill = !washed && TINTED_BANDS.has(theme) && !dark && look.tint ? mixHex(colors.surface, colors.brandDim, BAND_TINT) : look.fill;
  // Clean and Night (Dec 30, owner: the card "could be blended a bit better"): the glow on the page itself, with a soft
  // top and bottom and no colour laid under it. Melbourne, Paris, London and New York keep their solid bands, whose
  // colours the owner picked (Dec 19).
  if (pick === 'cleanD' || theme === 'night') return <CourtGlow bleed={bleed} />;
  return (
    <View pointerEvents="none" style={[styles.ground, { left: -bleed, right: -bleed, top: -top, bottom: -bottom, backgroundColor: fill }]}>
      {/* 'cleanE' the Tennis profile page's own soft band (WashBand), so the card and the page it opens match (Dec 22). */}
      {pick === 'cleanE' ? <WashBand bleed={0} /> : null}
      {/* Not solid: 'cleanA' and 'cleanC' are their fill alone; 'cleanB' its deep green under one sweep of light. */}
      {!washed || pick === 'cleanE' || pick === 'cleanF' ? null : pick === 'cleanB' ? <LightSweep ink={themes.clean.brandInk} /> : pick === 'cleanA' || pick === 'cleanC' ? null : green ? <CleanGreen /> : <CardWash look={look} radius={0} edge={false} />}
      {washed && (pop === 'A' || pop === 'D') ? <LinearGradient pointerEvents="none" colors={[look.tint ?? colors.brandDim, colors.surface]} locations={[0, 0.75]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
      <PageFade at="top" height={top + fade.top} />
      <PageFade at="bottom" height={bottom + fade.bottom} />
    </View>
  );
}

/** An oval glow: phones draw rx/ry as an oval, browsers a circle, so the web gets the same oval by a transform (as Wash). */
const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });

/**
 * The Court glow from corner to corner, for something that ends where it does: the sign-up's live card, and the
 * "Who invited you?" screen (CourtGlowBand). Clay low on the left, Clean's green high on the right. A section of a page
 * takes CourtGlow, whose top and bottom are soft. Clean's light page only (null elsewhere); lay it first, absolute.
 */
export function CourtGlowBand({ bleed, below = 0 }: { bleed: number; below?: number }) {
  const { theme } = useTheme();
  if (theme !== 'clean' || pageIsDark() || cleanEdgePick() !== 'cleanD') return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { left: -bleed, right: -bleed, bottom: -below, backgroundColor: themes.clean.bg }]}>
      <CornerGlow />
    </View>
  );
}

function CornerGlow() {
  const p = themes.clean;
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={`c${id}`} {...oval(8, 92, 70, 85)} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={p.clay} stopOpacity={0.2} />
          <Stop offset="1" stopColor={p.clay} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`g${id}`} {...oval(96, 4, 62, 90)} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={p.brand} stopOpacity={0.16} />
          <Stop offset="1" stopColor={p.brand} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#c${id})`} />
      <Rect x="0" y="0" width="100" height="100" fill={`url(#g${id})`} />
    </Svg>
  );
}

/**
 * The light courts whose solid band wears the court's tint rather than its card's near-white surface (Dec 19: the solid
 * surface read as almost white, and of these the owner said "All of these cards are god color"): light blue in
 * Melbourne, clay-cream in Paris, London's light green. One flat colour, the soft corner wash's own tint (the card's
 * surface toward the court's pale accent, brandDim) taken deeper, BAND_TINT of the way instead of the corner's 0.42,
 * so it reads as clearly coloured on the court's own tinted page (OKLab about 0.04 from it; the corner's tint was 0.01).
 * Every word keeps AA on it: small words 5:1 and up, the big rating 3.2:1 and up (Melbourne's blue, large text).
 * CourtSide's band stays its surface.
 */
const TINTED_BANDS: ReadonlySet<string> = new Set(['ao', 'roland-garros', 'wimbledon']);
const BAND_TINT = 0.75;

/**
 * How far into the band (past the room above or below it) each end eases into the page, in points; 0 keeps that end a
 * straight line, as every end is now (Dec 19, owner: "Make all of them not faded"). Only a dark page's fade
 * (EDGE_FADE_DARK, off) still has one: there the words read on the page's colour as well as the band's, so it runs well
 * in, furthest on New York's navy. Clean's Sage faded too until Dec 19; a deep green eased into white read as a blur.
 */
function edgeFadeFor(darkFade: boolean, theme: string): { top: number; bottom: number } {
  if (darkFade) return theme === 'us-open' ? { top: 44, bottom: 38 } : { top: 26, bottom: 22 };
  return { top: 0, bottom: 0 };
}

/**
 * The empty room the Profile tab leaves around its Tennis profile, which a fade into the page may reach into: above it,
 * most of the 20 under Edit profile / Share (app/(tabs)/profile's identity), clear of the buttons; below it, the 12
 * over the Saved box (its links), which is drawn after the band and so covers anything further.
 */
export const PROFILE_ROOM_ABOVE = 16;
export const PROFILE_ROOM_BELOW = 12;

/** Smootherstep, sampled: no slope and no bend at either end, so a fade never shows where it starts or stops. */
const SMOOTH = Array.from({ length: 12 }, (_, i) => {
  const t = i / 11;
  return { at: t, a: t * t * t * (t * (t * 6 - 15) + 10) };
});

/**
 * The page's own colour (the live theme's bg) over one end of the band: the page itself at the very edge, gone to
 * nothing `height` points in, on the smootherstep. Laid over the band's fill and fade, under its words.
 */
function PageFade({ at, height }: { at: 'top' | 'bottom'; height: number }) {
  if (height <= 0) return null;
  const page = colors.bg;
  return (
    <LinearGradient
      pointerEvents="none"
      colors={SMOOTH.map((s) => withAlpha(page, 1 - s.a)) as unknown as readonly [string, string, ...string[]]}
      locations={SMOOTH.map((s) => s.at) as unknown as readonly [number, number, ...number[]]}
      start={{ x: 0, y: at === 'top' ? 0 : 1 }}
      end={{ x: 0, y: at === 'top' ? 1 : 0 }}
      style={[styles.pageFade, at === 'top' ? { top: 0 } : { bottom: 0 }, { height }]}
    />
  );
}

/**
 * 'cleanB''s one quiet sweep of light: the card's ink at a whisper in a broad diagonal across the deep green, high on
 * the left, gone before the right; no glow, nothing moves.
 */
function LightSweep({ ink }: { ink: string }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[withAlpha(ink, 0), withAlpha(ink, 0.075), withAlpha(ink, 0.03), withAlpha(ink, 0)]}
      locations={[0, 0.3, 0.55, 0.85]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
  );
}

/**
 * The Profile tab's edge-to-edge Tennis profile on Clean's light page, in the look CLEAN_EDGE_LOOK picks: 'today' and
 * 'cleanA' the old card's green and white words (cleanGreenLook; CardGround leaves 'cleanA''s glow off); 'cleanB' a
 * deeper green (Clean's green 30% toward its text), the same white words; 'cleanC' a pale sage (Clean's surface 10%
 * toward its green) with every word in that green (6:1 and up on the sage). Everything from Clean's own palette.
 */
export function cleanEdgeLook(): CardLook {
  const base = cleanGreenLook();
  const pick = pageIsDark() ? 'today' : cleanEdgePick();
  const p = themes.clean;
  if (pick === 'cleanB') return { ...base, fill: mixHex(p.brand, p.text, 0.3) };
  if (pick !== 'cleanC' && pick !== 'cleanD' && pick !== 'cleanE' && pick !== 'cleanF') return base;
  const words = mixHex(p.brand, p.textMuted, 0.45);
  return {
    ...base,
    filled: false,
    // The Sage's pale green; the Court glow's white page, its glow drawn over it (CourtGlow).
    fill: pick === 'cleanD' || pick === 'cleanE' || pick === 'cleanF' ? p.bg : mixHex(p.surface, p.brand, 0.1),
    figure: p.brand,
    ink: p.brand,
    muted: words,
    faint: words,
    eyebrow: words,
    pillFill: p.brand,
    pillInk: p.brandInk,
    lines: withAlpha(p.brand, 0.16),
  };
}

/**
 * The old Tennis profile card on Clean (OLD_TENNIS_CARD, Dec 18): cardLook's green box in Clean's own colours
 * (only Clean itself wears it: Night shown over Clean in the phone's dark mode is Night's own, Dec 19).
 */
export function cleanGreenLook(): CardLook {
  const p = themes.clean;
  return {
    ...cardLook('clean'),
    dark: false,
    filled: true,
    fill: p.brand,
    border: 'transparent',
    rim: null,
    figure: p.brandInk,
    ink: p.brandInk,
    muted: withAlpha(p.brandInk, 0.7),
    faint: withAlpha(p.brandInk, 0.62),
    eyebrow: withAlpha(p.brandInk, 0.78),
    pillFill: p.brandInk,
    pillInk: p.brand,
    lines: withAlpha(p.brandInk, 0.1),
  };
}

/** The three banners in between today and quieter (features/profile/profileQuiet). */
type Between = 'mid1' | 'mid2' | 'mid3';

/**
 * What the sign-up's live card knows (variant 'setup'): whether the rating typed is a real one yet, the years
 * played (0 is under a year; null not said yet), and whether to show how they play (Your game).
 */
export interface SetupDraft { rated: boolean; years: number | null; game?: boolean; /** A tall phone (round 2 review): a little more room inside, so the page has no empty middle. */ roomy?: boolean }

function ShownCard({ user, variant, onPress, quiet = false, between, wash = false, edge = false }: { user: User; variant: 'full' | 'banner'; onPress?: () => void; quiet?: boolean; between?: Between; wash?: boolean | 'green' | 'card'; edge?: boolean }) {
  const { theme } = useTheme();
  const myId = useMyId();
  // The banner on a profile, on Clean, is drawn like the stats sheet (Oct 25, "D all for less ai", item 1; his
  // Oct 24 rule "On clean, the color card should not be green"): boxLook, the session box's own in-app look.
  // On the other courts but Night both cards are the quiet box near the page (Oct 25, owner: "I meant the tennis
  // profile card and the activity cards"), as the session boxes are: boxLook. Night's full card keeps its own. Clean's
  // full card (the Tennis profile page) now matches its banner (Oct 29, owner: "This needs to match the other card on
  // clean theme").
  // Your own Profile tab in the old card's colours (OLD_TENNIS_CARD, Dec 18): Clean's green, light or dark, or the
  // court's own old card (cardLook with its fade, as before Oct 24).
  const green = wash === 'green' && variant === 'banner';
  const oldCard = wash === 'card' && variant === 'banner';
  const old = green || oldCard;
  // Edge to edge on Clean's light page, the band look CLEAN_EDGE_LOOK picks (cleanEdgeLook); today's green otherwise.
  const look = green ? (edge ? cleanEdgeLook() : cleanGreenLook()) : oldCard ? cardLook(theme) : (LESS_AI_ROUND2 && (variant === 'banner' || theme === 'clean')) || quietBox(theme) ? boxLook(theme) : cardLook(theme);
  // The rating in the court's accent on a light card drawn as the stats sheet (the quiet box; Clean's banner below);
  // London's in its purple (look.touch, Oct 25).
  const ratingInk = look.plain ? look.touch ?? colors.brand : look.figure;
  const { fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  const week = usePerWeek(user);
  const key = `${variant}:${user.id}`;
  // Decided once, on the first draw: a later redraw never starts it over.
  const [play] = useState(() => variant === 'full' && !reduced && !played.has(key));
  useEffect(() => { played.add(key); }, [key]);
  const p = user.profile;
  const system = p.skillSystem;
  // An official CourtSide account shows no rating (features/players/official): no big number, none said aloud.
  const official = isOfficial(user.id);
  // A rating waiting for its check (migration 241) shows no figure to anyone else, as an official account's does;
  // your own shows, with the word for where its check stands.
  // A high UTR shows to everyone with its mark (migration 250): "Not verified" until an admin approves it, then
  // "✓ Verified". Lower ratings, and NTRP, show as before.
  const noFigure = official || ratingHidden(p);
  // (Your own "Needs link" is said once, on the tag under your name just above, Dec 31.)
  const said = ratingMark(p);
  const mark = variant === 'banner' && said === 'Needs link' ? '' : said;
  const rated = noFigure ? '' : ` ${system} ${ratingText(p)}${mark ? `, ${markSaid(mark)}` : ''}`;
  const markText = mark ? <Text style={[styles.claimMark, { color: colors.textMuted }]}>{'  ·  '}{markWords(mark, 11, colors.textMuted)}</Text> : null;
  // The system's name in the card's small ink (the deeper green on cream, the muted ink on a dark page): the level pill
  // beside the name already wears the system's own colour, and NTRP green beside New York's yellow figures fought them.
  const systemInk = look.eyebrow;
  const filled = look.filled;

  if (variant === 'banner' && (quiet || between === 'mid3')) {
    // The quieter Profile: the same words and numbers in the same order, set on the page itself between hairlines
    // (no fill, wash, shadow or green), the type doing the work, as Strava's and Instagram's profiles do.
    // mid3 "Plain with colour": the same section, but the rating keeps the court's accent, at the banner's weight.
    const accent = between === 'mid3';
    const next = upcoming(user)[0];
    const items = bannerItems(user, next, week);
    const spoken = bannerSaid(user, rated, items);
    // On the old card's fill (OLD_TENNIS_CARD) the same words in that card's own inks, for contrast on the fill. Edge to
    // edge (TENNIS_CARD_EDGE) the section is on the card's own ground, so it takes the card's inks wherever it is.
    const inked = old || edge;
    const plain: CardLook = inked ? look : { ...look, filled: false, ink: colors.text, figure: colors.text, muted: colors.textMuted, lines: colors.border };
    const muted = inked ? look.muted : colors.textMuted;
    return (
      <Press accessibilityRole="link" accessibilityLabel={spoken} onPress={onPress} style={[styles.quiet, { borderTopColor: inked ? 'transparent' : colors.border }]}>
        {/* Dec 16, owner: "a tiny bit of gradient ... edge to edge of the screen": the page's side margin is spacing.lg.
            A fade into the page (Dec 18) may reach into the profile's room above (PROFILE_ROOM_ABOVE); the rows below sit
            right under this section, so none below. */}
        {edge ? <CardGround look={look} green={green} bleed={spacing.lg} above={PROFILE_ROOM_ABOVE} /> : wash ? <WashBand bleed={spacing.lg} tone={green ? 'green' : oldCard ? 'card' : 'soft'} /> : null}
        <View style={styles.headRow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quietTitle, { color: inked ? look.ink : colors.text }]}>Tennis profile</Text>
          {/* The card's chevron colour edge to edge (its muted ink); the old section's fainter one otherwise. */}
          <Ionicons name="chevron-forward" size={16} color={edge ? look.muted : old ? look.faint : colors.textFaint} />
        </View>
        {noFigure ? null : <View style={styles.quietRating}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.quietFigure, accent && styles.quietFigureAccent, { color: accent || inked ? ratingInk : colors.text }]}>{ratingText(p)}</Text>
          <Text maxFontSizeMultiplier={1.3} style={[styles.quietSystem, { color: inked ? look.eyebrow : colors.textMuted }]}>{system}{mark ? <Text style={[styles.claimMark, { color: muted }]}>{'  ·  '}{markWords(mark, 13, muted)}</Text> : null}</Text>
        </View>}
        <GameLine p={p} look={plain} word={[styles.quietSmall, { color: muted }]} max={TextScale.CARD} line={styles.quietPlay} empty={official ? '' : plainLine(user)} />
        {items.length ? <Strip items={items} look={plain} size={20} filled={inked && look.filled} even={PROFILE_POLISH} quiet /> : null}
      </Press>
    );
  }

  if (variant === 'banner') {
    // Clean's light banner, made to stand out a little more (Oct 25, owner: "For the tennis card. Give it a slight
    // maybe gradient or just something to make it pop more"). BANNER_POP picks how; only where the banner is light.
    const pop = look.plain ? BANNER_POP : 'now';
    const next = upcoming(user)[0];
    const items = bannerItems(user, next, week);
    const spoken = bannerSaid(user, rated, items);
    if (between === 'mid2' || between === 'mid1') {
      // mid2 "Soft card": the card on the page's own colour with a hairline edge, no wash or shadow; every word in the
      // page's inks, the rating the one accent. mid1 "Light tint": today's card and inks, the wash cut to a whisper of
      // the court's pale accent (on every court, Night's shirt fade included) and no shadow. Both: sentence-case labels.
      const soft = between === 'mid2';
      const ink = soft ? colors.text : look.ink;
      const muted = soft ? colors.textMuted : look.muted;
      const stripLook: CardLook = soft ? { ...look, filled: false, ink: colors.text, figure: colors.text, muted: colors.textMuted, lines: colors.border } : look;
      const whisper = mixHex(colors.surface, look.tint ?? colors.brandDim, 0.6);
      return (
        <SwipePressable accessibilityRole="link" accessibilityLabel={spoken} onPress={onPress} style={({ pressed }) => [styles.banner, { backgroundColor: soft ? 'transparent' : colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, pressed && styles.pressed]}>
          {soft ? null : <LinearGradient pointerEvents="none" colors={[whisper, colors.surface]} locations={[0, 0.75]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: corner(16) }]} />}
          <View style={styles.headRow}>
            <Text style={[styles.bannerTitle, { color: ink }]}>Tennis profile</Text>
            <Ionicons name="chevron-forward" size={15} color={soft ? colors.textFaint : look.muted} />
          </View>
          {noFigure ? null : <View style={[styles.heroRow, styles.bannerHero]}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.bannerFigure, { color: ratingInk }]}>{ratingText(p)}</Text>
            <Text maxFontSizeMultiplier={1.3} style={[styles.system, styles.bannerSystem, PROFILE_POLISH && styles.bannerSystemPolished, { color: soft ? colors.textMuted : systemInk }]}>{system}{markText}</Text>
          </View>}
          <GameLine p={p} look={soft ? stripLook : look} word={[styles.small, { color: muted }]} empty={official ? '' : plainLine(user)} />
          {items.length ? <Strip items={items} look={stripLook} size={20} filled={soft ? false : filled} even={PROFILE_POLISH} /> : null}
        </SwipePressable>
      );
    }
    return (
      // Edge to edge (TENNIS_CARD_EDGE): the same card on its own ground from one edge of the screen to the other, no
      // corner, edge or lift, the words on the page's margin; pressed, it dims as the edge-to-edge section does (a
      // shrink would pull the colour in from the screen's edges).
      <SwipePressable accessibilityRole="link" accessibilityLabel={spoken} onPress={onPress} style={({ pressed }) => edge ? [styles.bannerEdge, pressed && styles.quietPressed] : [styles.banner, { backgroundColor: look.fill, borderColor: look.border }, look.dark && styles.bordered, (pop === 'A' || pop === 'D') && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, (pop === 'C' || pop === 'D') && [lift, styles.popLift], pressed && styles.pressed]}>
        {/* A fade into the page (Dec 18) may reach into the profile's room above and below (the Saved box's gap). */}
        {edge ? <CardGround look={look} green={green} bleed={spacing.lg} above={PROFILE_ROOM_ABOVE} below={PROFILE_ROOM_BELOW} /> : green ? <CleanGreen radius={corner(16)} /> : <CardWash look={look} radius={corner(16)} />}
        {/* A: a soft wash of the court's pale accent from the top corner (the quiet box's own tint), fading to the card by the middle. */}
        {!edge && (pop === 'A' || pop === 'D') ? <LinearGradient pointerEvents="none" colors={[look.tint ?? colors.brandDim, colors.surface]} locations={[0, 0.75]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: corner(16) }]} /> : null}
        {/* B: a green edge down the left side. C: a thin green line along the top. */}
        {pop === 'B' ? <View pointerEvents="none" style={[styles.popEdge, { backgroundColor: colors.brand }]} /> : null}
        {pop === 'C' ? <View pointerEvents="none" style={[styles.popTop, { backgroundColor: colors.brand }]} /> : null}
        <View style={styles.headRow}>
          <Text style={[styles.bannerTitle, { color: look.ink }]}>Tennis profile</Text>
          <Ionicons name="chevron-forward" size={15} color={look.muted} />
        </View>
        {noFigure ? null : <View style={[styles.heroRow, styles.bannerHero]}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.bannerFigure, { color: pop === 'now' || pop === 'A' ? look.figure : look.touch ?? colors.brand }]}>{ratingText(p)}</Text>
          <Text maxFontSizeMultiplier={1.3} style={[styles.system, styles.bannerSystem, PROFILE_POLISH && styles.bannerSystemPolished, { color: systemInk }]}>{system}{mark ? <Text style={[styles.claimMark, { color: look.muted }]}>{'  ·  '}{markWords(mark, 11, look.muted)}</Text> : null}</Text>
        </View>}
        <GameLine p={p} look={look} word={[styles.small, { color: look.muted }]} empty={official ? '' : plainLine(user)} />
        {items.length ? <Strip items={items} look={look} size={20} filled={filled} caps={look.plain} even={PROFILE_POLISH} /> : null}
      </SwipePressable>
    );
  }

  // The iPhone draws a counting number (a text box) high in its line, where a browser centres it: the rating sat 13pt
  // above "NTRP", nearly on the photo. Drawn that much lower (measured on the Simulator, at the normal and the largest
  // text), so their tops are level; only the figure moves, nothing under it does (sweep, Dec 14).
  const figureDown = Platform.OS === 'ios' ? { transform: [{ translateY: 13 + 8.7 * (Math.min(fontScale, 1.3) - 1) }] } : null;
  const items = stripItems(user, 4, week);
  const facts = factsList(p, items);
  // Clean's full card wears the banner's own wash (BANNER_POP A or D), so the Tennis profile page matches the Profile tab.
  const fullPop = look.plain && theme === 'clean' && (BANNER_POP === 'A' || BANNER_POP === 'D');
  // How they play, said in one go ("All-court player, hard court, right-handed, two-handed backhand."): only what they picked.
  const surface = surfaceOf(p);
  const game = [styleWord(p), surface ? surfaceWord[surface].toLowerCase() : '', handWord(p).toLowerCase(), backhandWord(p).toLowerCase()].filter(Boolean).join(', ');
  const hands = handsLine(p);
  const spoken = [
    `${user.name},${rated}.`,
    game ? `${game}.` : '',
    facts.length ? `${facts.join(', ')}.` : '',
    items.length ? `${items.map((i) => i.spoken).join(', ')}.` : '',
  ].filter(Boolean).join(' ');
  return (
    <View accessible accessibilityRole="summary" accessibilityLabel={spoken} style={[styles.card, { backgroundColor: look.fill, borderColor: look.border }, look.dark && styles.bordered, fullPop && [{ borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, borderRadius: corner(16) }, lift, styles.popLift]]}>
      <CardWash look={look} radius={fullPop ? corner(16) : corner(20)} />
      {/* Clean: the same soft wash as the Profile tab's banner, so the two cards match (Oct 29, owner). */}
      {fullPop ? <LinearGradient pointerEvents="none" colors={[look.tint ?? colors.brandDim, colors.surface]} locations={[0, 0.75]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: corner(16) }]} /> : null}
      <View style={styles.identity}>
        {/* The brand disc their profile page gives them, so the same person wears one colour; on a filled card,
            a deeper shade of the card instead (a brand disc would vanish into it). */}
        <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={52} ring={user.isCoach} style={{ backgroundColor: filled ? mixHex(look.fill, colors.text, 0.35) : user.id === myId ? selfTint(user.avatarSeed) : colors.brand }} />
        <View style={styles.identityWords}>
          <View style={styles.nameLine}><Text numberOfLines={1} style={[styles.name, styles.shrink, { color: look.ink }]}>{user.name}</Text><OfficialCheck userId={user.id} size={17} /></View>
          <Text numberOfLines={1} style={[styles.small, { color: look.muted }]}>@{user.handle}{user.location ? ` · ${cityOf(user.location)}` : ''}{user.isCoach ? ' · Coach' : ''}</Text>
        </View>
        {LESS_AI ? null : <View style={styles.mark}><BrandMark size={22} color={ratingInk} /></View>}
      </View>

      {noFigure ? null : <View style={[styles.heroRow, styles.hero]}>
        <CountUp value={Number(ratingText(p))} part={system === 'ITF' ? 'int' : 'dec1'} play={play} duration={700} maxFontSizeMultiplier={1.3} style={[styles.figure, { color: ratingInk }, figureDown]} />
        <Text maxFontSizeMultiplier={1.3} style={[styles.system, styles.heroSystem, { color: systemInk }]}>{system}{mark ? <Text style={[styles.claimMark, { color: look.muted }]}>{'  ·  '}{markWords(mark, 13, look.muted)}</Text> : null}</Text>
      </View>}

      {/* With nothing picked and nothing else to say, no block at all (not an empty gap under the rating). */}
      {game || facts.length ? (
        <View style={styles.play}>
          <GameLine p={p} look={look} word={[styles.style, { color: look.ink }]} courtStyle={styles.surface} />
          {hands ? <Text style={[styles.small, { color: look.muted }]}>{hands}</Text> : null}
          {/* One phrase to a piece, so a line only breaks between two of them, never inside one. */}
          {facts.length ? (
            <View style={styles.facts}>
              {facts.map((f, i) => <Text key={f} style={[styles.small, { color: look.muted }]}>{f}{i < facts.length - 1 ? ' · ' : ''}</Text>)}
            </View>
          ) : null}
        </View>
      ) : null}

      {items.length ? <Strip items={items} look={look} size={24} filled={filled} caps={fullPop} /> : null}
    </View>
  );
}

/**
 * The sign-up's live card (ONBOARDING_V2, Oct 29, owner: "3 and 5 specifically need to push more for ppl to put in
 * information"): the player's own card building as they type, in the Profile tab banner's look on every court
 * (boxLook, CardWash, Clean's soft wash and lift), so what they fill in is visibly what other players will see.
 * Display only: nothing here saves. A part not answered yet shows as a faint stand-in at the same size, so the card
 * never changes height as it fills. Every piece changes softly as they type or tap, in its own slot so nothing
 * beside it jumps (owner, Oct 29: "update the card when you type or select something, it should be smooth and nice
 * animations"; SetupMotion): the name's letters fade in, the initials swap, the town and level cross-dissolve, the
 * rating rolls to each new number, the style, surface and hand change in place and the swatch eases to its colour.
 */
function SetupCard({ user, draft }: { user: User; draft: SetupDraft }) {
  const { theme } = useTheme();
  // Chosen as the banner's is, so it is the Profile tab's card on every court.
  const look = LESS_AI_ROUND2 || quietBox(theme) ? boxLook(theme) : cardLook(theme);
  const ratingInk = look.plain ? look.touch ?? colors.brand : look.figure;
  const pop = look.plain ? BANNER_POP : 'now';
  const cleanGlow = theme === 'clean' && !pageIsDark() && (pop === 'A' || pop === 'D');
  const p = user.profile;
  const system = p.skillSystem === 'UTR' ? 'UTR' : 'NTRP';
  const name = user.name.trim();
  const town = user.location ? cityOf(user.location) : '';
  const rating = draft.rated ? ratingText(p) : '';
  const scale = SCALES[system];
  const level = draft.rated ? (scale.bands.find((b) => p.rating <= b.upTo) ?? scale.bands[scale.bands.length - 1]).label : '';
  const years = draft.years === null ? '' : draft.years === 0 ? '<1 yr' : `${draft.years} ${draft.years === 1 ? 'yr' : 'yrs'}`;
  const filled = look.filled;
  // The avatar's disc: a deeper shade of a filled card; else your own picture's colour (SELF_AVATAR_COLOR) once there is a name, the card's lines before.
  const disc = filled ? mixHex(look.fill, colors.text, 0.35) : name ? selfTint(user.avatarSeed) : look.lines;
  const face = draft.roomy ? 52 : 44;
  // A photo covers the disc (Avatar's own lookup): then the initials are never drawn.
  const users = useUsers();
  const photo = !!(user.avatarUrl ?? byFace(users).get(user.avatarSeed)?.avatarUrl);
  // How they play, as picked so far. One not picked yet is a faint stand-in, as the name and town are ("Style",
  // "Surface", "Hand", "Backhand": the words over the switches under the card), never a guess (Dec 15, owner).
  const style = styleWord(p);
  const court = surfaceOf(p);
  const surface = court ? surfaceWord[court] : '';
  const cut = surface.lastIndexOf(' ');
  const surfaceKind = !court ? 'Surface' : cut > 0 ? surface.slice(0, cut) : surface;
  const surfaceTail = court && cut > 0 ? `\u00A0${surface.slice(cut + 1)}` : '';
  // ' court' comes in with the first court picked, rising with its kind; a court there from the start just shows.
  const reduced = useReducedMotion();
  const tailAtStart = useRef(surfaceTail !== '').current;
  const hand = handWord(p);
  const backhand = backhandWord(p);
  const spoken = `Your card: ${name || 'no name yet'}, ${town || 'no town yet'}, ${rating ? `${system} ${rating}` : 'no rating yet'}${draft.years === null ? '' : `, playing ${draft.years === 0 ? 'less than a year' : `${draft.years} ${draft.years === 1 ? 'year' : 'years'}`}`}.`;
  return (
    <View accessible accessibilityRole="summary" accessibilityLabel={spoken} style={[styles.setupCard, draft.roomy && styles.setupRoomy, { backgroundColor: look.fill, borderColor: look.border }, look.dark && styles.bordered, (pop === 'A' || pop === 'D') && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, (pop === 'C' || pop === 'D') && [lift, styles.popLift]]}>
      <CardWash look={look} radius={corner(16)} />
      {/* Dec 22 polish: on Clean's light page the card wears the Court glow (clay low-left, green high-right), as the
          Profile tab's Tennis profile it previews does, not the soft mint veil from the top corner, which the owner
          ruled out that day ("All gradients like this should never exist"). The card clips it to its corners. Other
          courts keep their own pale-accent wash. */}
      {cleanGlow ? <CornerGlow /> : pop === 'A' || pop === 'D' ? <LinearGradient pointerEvents="none" colors={[look.tint ?? colors.brandDim, colors.surface]} locations={[0, 0.75]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: corner(16) }]} /> : null}
      <View style={styles.setupTop}>
        {/* The disc and its initials change apart: a new disc colour grows in over the old; new initials swap on the same disc. */}
        <View>
          <SoftSwap token={disc}>
            <Avatar plain={!photo} name={name || ' '} seed={user.avatarSeed} uri={user.avatarUrl} size={face} style={{ backgroundColor: disc }} />
          </SoftSwap>
          {photo ? null : (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.setupInitials]}>
              <SoftText whole text={initials(name)} color={inkOn(disc)} maxFontSizeMultiplier={TextScale.CHROME} style={[styles.setupInitial, { fontSize: face * 0.38 }]} slot={{ alignSelf: 'center', width: face }} />
            </View>
          )}
        </View>
        <View style={styles.identityWords}>
          <SoftText text={name || 'Your name'} color={name ? look.ink : look.faint} maxFontSizeMultiplier={1.3} style={styles.setupName} />
          <View style={styles.setupHandleLine}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.small, styles.setupHandle, { color: look.muted }]}>@{user.handle}{'\u00A0·\u00A0'}</Text>
            <SoftText text={town || 'Your town'} color={town ? look.muted : look.faint} maxFontSizeMultiplier={1.3} style={styles.small} slot={styles.setupTownSlot} />
          </View>
        </View>
        <View style={styles.setupRating}>
          {/* Not rated yet: the same '–.–' drawn light, so it reads as an empty rating, not a glyph (round 2 review). */}
          <RollRating rated={!!rating} value={p.rating} wide={system === 'UTR'} figure={styles.setupFigure} empty={styles.setupFigureEmpty} color={ratingInk} faint={look.faint} maxFontSizeMultiplier={1.2} />
          <Text maxFontSizeMultiplier={1.2} style={[styles.setupSystem, { color: look.eyebrow }]}>{system}</Text>
        </View>
      </View>
      {draft.game ? (
        <View style={[styles.setupGame, draft.roomy && styles.setupGameRoomy]}>
          <View style={styles.inline}>
            <GlideText text={style || 'Style'} color={style ? look.muted : look.faint} style={styles.small} />
            <Text style={[styles.small, { color: look.muted }]}> · </Text>
            {/* No court yet: the square in the card's faint lines (on a filled card a faint ring), easing to the court's colour once one is picked. */}
            {filled ? <Swatch surface={court} look={court ? look : { filled: true, ink: look.faint }} /> : <EaseSwatch color={court ? colors[surfaceSlot(court)] : look.lines} style={styles.setupSwatch} />}
            {/* Only the kind changes ('Hard' to 'Clay'); ' court' stays and glides with it. */}
            <GlideText text={surfaceKind} color={court ? look.muted : look.faint} style={styles.small} />
            <InText key={surfaceTail ? 'tail' : 'none'} way={surfaceTail && !tailAtStart && !reduced ? 'rise' : null} numberOfLines={1} style={[styles.small, styles.shrink, { color: look.muted }]}>{surfaceTail}</InText>
          </View>
          {/* The hand and the backhand change apart: a new hand glides what follows, a new backhand swaps only itself. */}
          <View style={styles.setupLine}>
            <GlideText text={hand || 'Hand'} color={hand ? look.muted : look.faint} style={styles.small} />
            <Text numberOfLines={1} style={[styles.small, styles.setupHandle, { color: look.muted }]}>{'\u00A0·\u00A0'}</Text>
            <SoftText text={backhand || 'Backhand'} color={backhand ? look.muted : look.faint} style={styles.small} slot={styles.setupTownSlot} />
          </View>
        </View>
      ) : null}
      <SetupFacts look={look} roomy={draft.roomy} cells={[{ key: 'years', figure: years, empty: '– yrs', label: 'Playing' }, { key: 'level', figure: level, empty: '–', label: 'Level', wide: true }]} />
    </View>
  );
}

/** The setup card's two facts on a hairline, Strip's look: two by two never needed (there are only two). */
function SetupFacts({ look, cells, roomy }: { look: CardLook; cells: { key: string; figure: string; empty: string; label: string; wide?: boolean }[]; roomy?: boolean }) {
  return (
    <View style={[styles.setupFacts, roomy && styles.setupFactsRoomy, { borderTopColor: look.lines }]}>
      {cells.map((c, i) => (
        <View key={c.key} style={[styles.cell, c.wide ? styles.setupWide : styles.setupNarrow, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: look.lines, paddingLeft: 12 }]}>
          <SoftText text={c.figure || c.empty} color={c.figure ? look.figure : look.faint} maxFontSizeMultiplier={1.25} style={[styles.setupFact, styles.tabular]} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, look.plain && styles.capsLabel, { color: look.muted }]}>{c.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** A player's tournaments still to come, soonest first. Whatever the data layer shares: other players' only reach here when they may be seen. */
export function upcoming(user: Pick<User, 'profile'>, now = new Date()) {
  return user.profile.tournaments.filter((t) => daysUntil(t.startsAt, now) >= 0).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/**
 * The banner's countdown to the next tournament: "50 days" over the
 * tournament's name with a trophy before it, so it reads as a tournament
 * and not as a word of its own ("50d" over "Rrc" did not). "Today" on the
 * day, and from 100 days out the date itself.
 */
function nextItem(t: User['profile']['tournaments'][number]): StripItem {
  const days = daysUntil(t.startsAt);
  const name = tournamentName(t.name);
  const when = days === 0 ? 'today' : days >= 100 ? `on ${shortDate(t.startsAt)}` : `in ${days} ${days === 1 ? 'day' : 'days'}`;
  const spoken = `Next tournament, ${name}, ${when}`;
  if (days === 0) return { key: 'next', figure: 'Today', label: name, word: true, spoken };
  if (days >= 100) return { key: 'next', figure: shortDate(t.startsAt), label: name, word: true, spoken };
  return { key: 'next', figure: String(days), unit: days === 1 ? 'day' : 'days', label: name, spoken };
}

/** The banner as said aloud: "Alex's tennis profile. NTRP 4.0. All-court player, Hard court. …", how they play only as they picked it. */
/** The banner's strip: their numbers, their next tournament last. With none at all, the month they joined (joinedItem). */
function bannerItems(user: User, next: ReturnType<typeof upcoming>[number] | undefined, week: Parameters<typeof stripItems>[2]): StripItem[] {
  const items = next ? [...stripItems(user, 2, week), nextItem(next)] : stripItems(user, 3, week);
  const joined = items.length ? null : joinedItem(user.joinedAt);
  return joined ? [joined] : items;
}

function bannerSaid(user: User, rated: string, items: StripItem[]): string {
  const game = gameSaid(user.profile) || (isOfficial(user.id) ? '' : plainLine(user));
  return `${user.name}'s tennis profile.${rated ? `${rated}.` : ''}${game ? ` ${game}.` : ''} ${items.map((i) => i.spoken).join(', ')}`;
}

/**
 * How they play on a card's line: their style, then their court's swatch and name ("All-court player · ■ Hard court").
 * Only what they picked (Dec 15, owner: "Start with nothing picked"): either one alone, with no dot beside it, and no
 * line at all, nor its room, when they picked neither, but on the banner: `empty` is said there instead (plainLine), and
 * its room kept even with nothing to say, so every player's banner is the same height (Dec 28).
 */
function GameLine({ p, look, word, courtStyle, max, line, empty }: {
  p: Pick<PlayerProfile, 'playStyle' | 'preferredSurface'>;
  look: Pick<CardLook, 'filled' | 'ink'>;
  /** The words' type and ink. */
  word: StyleProp<TextStyle>;
  /** The court's name, on top of `word` (the full card's, a step lighter than its style). */
  courtStyle?: StyleProp<TextStyle>;
  max?: number;
  line?: StyleProp<ViewStyle>;
  empty?: string;
}) {
  const style = styleWord(p);
  const surface = surfaceOf(p);
  if (!style && !surface) return empty === undefined ? null : <View style={[styles.inline, line]}><Text maxFontSizeMultiplier={max} numberOfLines={1} style={word}>{empty || ' '}</Text></View>;
  return (
    <View style={[styles.inline, line]}>
      {style ? <Text maxFontSizeMultiplier={max} style={word}>{surface ? `${style} · ` : style}</Text> : null}
      {surface ? (
        <>
          <Swatch surface={surface} look={look} />
          <Text maxFontSizeMultiplier={max} numberOfLines={1} style={[word, courtStyle, styles.shrink]}>{surfaceWord[surface]}</Text>
        </>
      ) : null}
    </View>
  );
}

/** A court surface's colour as a small square; on a filled card, a ring in the card's own ink (the surface colours would fight the fill). */
export function Swatch({ surface, look, size = 9 }: {
  /** None (the setup card's stand-in, on a filled card only): the ring alone, in the ink given. */
  surface?: SurfacePreference;
  look: Pick<CardLook, 'filled' | 'ink'>;
  size?: number;
}) {
  const ring = look.filled || !surface;
  return <View style={{ width: size, height: size, borderRadius: 2, marginRight: 5, backgroundColor: ring || !surface ? 'transparent' : colors[surfaceSlot(surface)], borderWidth: ring ? 1.5 : 0, borderColor: look.ink }} />;
}

/**
 * The card's numbers, side by side on hairlines: figures in the card's figure
 * colour (a unit after one set small, on its baseline), labels small under
 * them. With text set very large (past 1.3×) four no longer fit across, so
 * they sit two by two.
 */
function Strip({ items, look, size, filled, caps = false, even = false, quiet = false }: { items: StripItem[]; look: CardLook; size: number; filled: boolean; /** The quieter Profile: no rule above or between the numbers, the figures at 500. */ quiet?: boolean; /** The labels in small grey capitals, as on the stats sheet (Clean's banner). */ caps?: boolean; /** The profile polish: numbers in equal columns, so the hairlines between them sit at even thirds (a tournament's name, which can run long, keeps the shared widths). */ even?: boolean }) {
  const { fontScale } = useWindowDimensions();
  const grid = items.length >= 4 && fontScale > 1.3;
  // Each a whole share of the width, the hairline and its 12 inside it, so the hairlines land on the thirds. Only at
  // ordinary text sizes: larger, a long record ("112–98") needs its own width or it would be cut ("11…").
  const equal = even && !grid && fontScale <= 1.15 && !items.some((i) => i.key === 'next');
  // A tournament's name gives way, never the numbers beside it: a long one cut the record to "1,0…" and the hours to "12…".
  const hasName = !grid && items.some((i) => i.key === 'next');
  return (
    <View style={[styles.strip, size < 24 && styles.stripSmall, grid && styles.stripGrid, { borderTopColor: look.lines }, quiet && styles.stripQuiet]}>
      {items.map((item, i) => {
        const divided = !quiet && (grid ? i % 2 === 1 : i > 0);
        return (
          <View key={item.key} style={[styles.cell, hasName && item.key !== 'next' && styles.cellWhole, equal && { flexGrow: 0, flexShrink: 0, flexBasis: `${100 / items.length}%` }, grid && styles.cellGrid, grid && i >= 2 && styles.cellLower, divided && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: look.lines, paddingLeft: 12 }]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={[item.word ? { ...font('600'), fontSize: size - 4, lineHeight: Math.round(size * 1.15), letterSpacing: -0.2 } : { ...font(quiet ? '500' : '600'), fontSize: size, lineHeight: Math.round(size * 1.15), letterSpacing: -0.055 * size }, styles.tabular, { color: look.figure }]}>
              {item.figure}
              {item.unit ? <Text style={[styles.unit, { fontSize: Math.round(size * 0.62) }]}>{` ${item.unit}`}</Text> : null}
            </Text>
            <View style={styles.cellLabel}>
              {item.key === 'streak' ? <Ionicons name="flame" size={11} color={filled ? look.ink : colors.clay} /> : null}
              {item.key === 'next' ? <Ionicons name="trophy-outline" size={11} color={look.muted} /> : null}
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, caps && styles.capsLabel, styles.shrink, { color: look.muted }]}>{item.label}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: corner(20), padding: 20, overflow: 'hidden' },
  // The session box's edge: a 1-point line on a dark page, none on a light one.
  bordered: { borderWidth: 1 },
  popEdge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  popTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 3 },
  // No colour here: this sheet is made once, in the colours the app opened in; each use sets the live border colour.
  popLift: { borderWidth: StyleSheet.hairlineWidth, boxShadow: '0px 4px 16px rgba(42, 36, 24, 0.10)' },
  banner: { borderRadius: corner(16), paddingVertical: 14, paddingHorizontal: 16, overflow: 'hidden' },
  // The banner edge to edge (TENNIS_CARD_EDGE): the card's rhythm top and bottom, the words on the page's margin, and
  // nothing clipped, so its ground (CardGround) reaches past the margin to the screen's edges.
  bannerEdge: { paddingVertical: 14 },
  ground: { position: 'absolute', top: 0, bottom: 0 },
  pageFade: { position: 'absolute', left: 0, right: 0 },
  // The quieter Profile's section: on the page, a hairline over it, the page's own gutter.
  quiet: { paddingTop: 16, paddingBottom: 18, borderTopWidth: StyleSheet.hairlineWidth },
  quietPressed: { opacity: 0.6 },
  quietTitle: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  quietRating: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 10 },
  quietFigure: { ...font('500'), fontSize: 34, lineHeight: 38, letterSpacing: -1.1, fontVariant: ['tabular-nums'] },
  // mid3: the accent rating at the banner's weight, so the colour reads as the rating and not as a link.
  quietFigureAccent: { ...font('600') },
  quietSystem: { ...font('500'), fontSize: 13, lineHeight: 16, letterSpacing: 0.4 },
  quietPlay: { marginTop: 2 },
  quietSmall: { ...font('400'), fontSize: 14, lineHeight: 20 },
  stripQuiet: { marginTop: 16, paddingTop: 0, borderTopWidth: 0 },
  pressed: { transform: [{ scale: PRESS_SHRINK }] },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bannerTitle: { ...font('600'), fontSize: 17, letterSpacing: -0.2 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityWords: { flex: 1, minWidth: 0, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { ...font('500'), fontSize: 22, lineHeight: 27, letterSpacing: -0.4 },
  mark: { alignSelf: 'flex-start' },
  small: { ...font('400'), fontSize: 13, lineHeight: 19 },
  /*
   * The rating and its system as one lockup: the system set small in spaced
   * capitals beside the number, its capitals' tops on the number's (Inter's
   * capitals stand 0.727 of the size above the baseline, the line box centred
   * on 1.21 of it), so the pair reads as one mark with nothing hanging under it.
   */
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  hero: { marginTop: 20 },
  bannerHero: { marginTop: 6 },
  // The rating, set big and tight; its line box trimmed so the words under it sit close.
  figure: { ...font('600'), fontSize: 66, lineHeight: 66, letterSpacing: -2.2, marginVertical: -5, minWidth: 40 },
  bannerFigure: { ...font('600'), fontSize: 42, lineHeight: 46, letterSpacing: -1.3, fontVariant: ['tabular-nums'] },
  system: { ...font('600'), letterSpacing: 1.2 },
  heroSystem: { fontSize: 13, lineHeight: 16, marginTop: 1 },
  // Your own number's check (migration 241), after the system's name: sentence case, no tracking, quieter.
  claimMark: { ...font('500'), letterSpacing: 0 },
  bannerSystem: { fontSize: 11, lineHeight: 14, letterSpacing: 1, marginTop: 5 },
  // The profile polish: measured on the phone, the system's capitals stood 3pt below the rating's top; 2 puts the tops level.
  bannerSystemPolished: { marginTop: 2 },
  play: { marginTop: 14, gap: 2 },
  facts: { flexDirection: 'row', flexWrap: 'wrap' },
  inline: { flexDirection: 'row', alignItems: 'center', marginTop: 4, minWidth: 0 },
  style: { ...font('600'), fontSize: 15, lineHeight: 21, letterSpacing: -0.15 },
  surface: { ...font('500') },
  shrink: { flexShrink: 1 },
  strip: { flexDirection: 'row', marginTop: 18, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth },
  stripSmall: { marginTop: 14, paddingTop: 12 },
  // Columns share the width by what they hold (a record is wider than a streak), so none is cut short.
  cell: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, gap: 2 },
  // Beside a tournament's name, which gives way: the number keeps its own width, and a little room before the next.
  cellWhole: { flexShrink: 0, paddingRight: 12 },
  cellLabel: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  stripGrid: { flexWrap: 'wrap' },
  cellGrid: { flexGrow: 0, flexBasis: '50%', width: '50%' },
  cellLower: { marginTop: 12 },
  label: { ...font('400'), fontSize: 12, lineHeight: 16 },
  // The stats sheet's small capital label (SessionCard's capsLabel).
  capsLabel: { ...font('600'), fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 },
  // A unit after a figure ("50 days"): smaller and lighter, on the figure's baseline, in its colour.
  unit: { ...font('500'), letterSpacing: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  // The sign-up's live card (variant 'setup').
  setupCard: { borderRadius: corner(16), padding: 16, overflow: 'hidden' },
  setupTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  setupName: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  setupRating: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  // Dec 22 polish: the banner's own figure weight (600; it was 700, the one bold number left on the card).
  setupFigure: { ...font('600'), fontSize: 34, lineHeight: 40, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  setupSystem: { ...font('600'), fontSize: 13, letterSpacing: 1 },
  setupGame: { marginTop: 10, gap: 0 },
  setupFacts: { flexDirection: 'row', marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  setupFact: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  setupFigureEmpty: { ...font('400'), letterSpacing: 0 },
  setupRoomy: { padding: 20 },
  setupGameRoomy: { marginTop: 12 },
  setupFactsRoomy: { marginTop: 16, paddingTop: 16 },
  // Exactly 96pt: a long level is cut short in its own cell, never squeezing this one (round 4 review: the divider moved).
  setupNarrow: { flexGrow: 0, flexShrink: 0, flexBasis: 96 },
  // The handle and its dot, then the town in the rest of the line (cut short there, never the handle).
  setupHandleLine: { flexDirection: 'row', alignItems: 'baseline', minWidth: 0 },
  setupHandle: { flexShrink: 0 },
  setupTownSlot: { flex: 1, alignSelf: 'auto' },
  // Swatch's own square (9pt, a 2pt corner, 5pt before the word), its colour easing.
  setupSwatch: { width: 9, height: 9, borderRadius: 2, marginRight: 5 },
  setupWide: { flexGrow: 1 },
  // The hand line: the hand, its dot, then the backhand in the rest of the line.
  setupLine: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  // The initials over the disc, where Avatar draws its own.
  setupInitials: { alignItems: 'center', justifyContent: 'center' },
  setupInitial: { ...font('700'), textAlign: 'center' },
});
