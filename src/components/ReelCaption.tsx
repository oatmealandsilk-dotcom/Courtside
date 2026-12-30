import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { ShadeGradient } from '@/components/ui/ShadeGradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, { FadeOut } from 'react-native-reanimated';
import { router } from 'expo-router';

import { Avatar } from '@/components/ui';
import { LevelPill } from '@/components/LevelPill';
import { NewHereTag } from '@/components/NewHereTag';
import { StreakFlame } from '@/components/StreakFlame';
import { shownStreak, streakWords } from '@/features/practice/streakFlame';
import { isNewHere } from '@/features/feed/newHere';
import { PushedDownTag } from '@/components/PushedDownTag';
import { RichText } from '@/components/RichText';
import type { Post, User } from '@/data/types';
import { openCourt } from '@/features/players/courtLink';
import { hasSessionStats } from '@/features/activity/format';
import { StatsPill } from '@/components/session/StatsPill';
import { agoInWords, compactNumber, timeLeft } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { TipBubble } from '@/components/TipBubble';
import { learned, useTip } from '@/features/tips/tips';
import { useTourBusy } from '@/features/tour/tourStore';
import { font } from '@/theme';
import { tagsNotInCaption } from '@/features/feed/tags';
import { TextScale } from '@/theme/textScale';
import { OfficialCheck } from '@/components/OfficialCheck';
import { shownName } from '@/features/people/shownName';
import { cutWords } from '@/lib/cutWords';

/*
 * Every word over a clip or an Instant follows one set of rules, the ones
 * TikTok, Reels and Shorts share: white type in three weights (name, words,
 * the small line), a crisp dark edge on each letter rather than a soft glow,
 * and a shade behind them that is darkest exactly where they sit. Over video,
 * white with a shadow is the one exception to the theme's colours (DESIGN.md).
 */

/** The caption's line height. Two of these is a folded caption. */
const LINE = 19;
/**
 * The dark edge every word 14pt and up wears: dark and tight, so white still
 * reads on a white wall or a bright sky without looking smudged. (Darker
 * rather than wider: a wider blur spreads thin and draws no edge at all.)
 */
const EDGE = { textShadowColor: 'rgba(0, 0, 0, 0.62)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1.25 } as const;
/** Small words (13pt and under) and small icons get a slightly darker edge. */
export const EDGE_SMALL = { textShadowColor: 'rgba(0, 0, 0, 0.7)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1.25 } as const;
/** The rail's icons: a firm edge with a short halo, so a thin outline holds on a bright court. */
export const GLYPH_EDGE = { textShadowColor: 'rgba(0, 0, 0, 0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 } as const;
/**
 * The rail's counts sit high, where the shade is lightest, so they get the
 * darkest edge of all: a "3" under the heart still reads on a white wall or a
 * bright sky without darkening the court around it.
 */
export const COUNT_EDGE = { textShadowColor: 'rgba(0, 0, 0, 0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1.5 } as const;
/** How far very large accessibility text may grow these words: enough to help, never so much they climb into the picture. */
export const MAX_GROW = 1.2;
/**
 * The small line's ink: the time, the place, who with. One strength for its
 * words and its icons alike, and nearly full white: any fainter and a bright
 * frame takes back what the shade under it gives.
 */
const META_INK = 'rgba(255, 255, 255, 0.94)';
/**
 * "With" and an Instant's time are 16pt tall, so their tap area reaches past them:
 * further down, where only the tab bar's 16pt of air is, and a little less
 * up, so a tap on the caption's last line still opens the caption.
 */
const LINK_SLOP = { top: 8, bottom: 12, left: 6, right: 6 } as const;
/** The handle's tap area: a little above it, and only a little below, where the place starts. */
const NAME_SLOP = { top: 8, bottom: 2, left: 4, right: 4 } as const;
/** Follow beside the handle, leaving once tapped. */
const FOLLOW_OUT = FadeOut.duration(180);
/** The place line under the handle: a little more room, never so much it reaches the handle or the caption's first line. */
const PLACE_SLOP = { top: 2, bottom: 4, left: 6, right: 10 } as const;
/** The words' own tap area: a little above them, nothing below (the small line has its own buttons there). */
const WORDS_SLOP = { top: 6, bottom: 0, left: 0, right: 0 } as const;

/** A count on the rail: "1.2k" past a thousand, and nothing at all for none, so a new post is not a column of zeros. The space keeps the line, so the icons never jump when the first like lands. */
export const railCount = (n: number) => (n > 0 ? compactNumber(n) : ' ');

/**
 * The words over a clip, set the way Instagram and TikTok set them, so they
 * stay out of the picture's way and read at a glance:
 *   1. who: the face, the name (their real name, Dec 15) and their level,
 *      and under the name, where it was (Instagram's location line: the whole name on its own
 *      line, a tap opens the court's page);
 *   2. the caption, two lines at most, with its #tags in it and "… more"
 *      at the end of the second line, never on a line of its own;
 *   3. who with, when someone is tagged ("Mira", a tap opens them).
 * Nothing else stacks up over the video. No posted-at time until the caption
 * is opened, as on Reels and TikTok: a tap on the words opens them in place,
 * the whole caption with "24 minutes ago" under it, and a second tap folds
 * them again. The name, the place, "with" and each #tag keep their own taps.
 */
/** Clips that have come on screen this visit, for the double-tap tip. */
let clipsSeen = 0;

export function ReelCaption({ post, author, onAuthor, onOpenComments, onOpenStats, active = false }: { post: Post; author: User; onAuthor: () => void; /** The comments, opened from the rail and from a tap on the words. */ onOpenComments?: (from?: unknown) => void; onOpenStats?: () => void; active?: boolean }) {
  const { users, blockedIds, isGuest } = useApp();
  // Tips (features/tips): the stats pill the first time one shows; double-tap on the third clip seen.
  const statsTip = useTip('see-stats', active && !!post.session && hasSessionStats(post.session));
  useEffect(() => { if (active) clipsSeen += 1; }, [active]);
  // Never for a guest: their double-tap only opens the sign-up wall.
  const likeTip = useTip('double-tap', !isGuest && active && post.kind === 'clip' && clipsSeen >= 3 && !(post.session && hasSessionStats(post.session)));
  const touring = useTourBusy();
  const { height: screenH } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  // A clip scrolled away folds its words again, so the next time it comes round it is as it was.
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  // Only the tags the caption does not already say (a challenge entry has its #tag in both).
  const tags = tagsNotInCaption(post.body, post.tags).map((t) => `#${t}`).join(' ');
  const text = [post.body?.trim(), tags].filter(Boolean).join(' ');
  const tagged = (post.taggedUserIds ?? []).filter((id) => !blockedIds.includes(id)).map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u);
  const first = (name: string) => name.split(' ')[0];
  // Three or more is "Mira +2", not "Mira and 2 others". The full names are in the label.
  const withWho = tagged.length === 1 ? first(tagged[0].name) : tagged.length === 2 ? `${first(tagged[0].name)} and ${first(tagged[1].name)}` : tagged.length ? `${first(tagged[0].name)} +${tagged.length - 1}` : '';
  const place = post.court?.name ?? post.location ?? '';
  return (
    <View style={styles.wrap}>
      {/* An opened caption gets a deeper shade behind it, reaching up past its top line, so long words read on any frame. */}
      {/* expo's gradient, not ShadeGradient: iOS's own drew this one up to 5 shades in 255 apart from it (Nov 3, Simulator
          look check, Clean and Night). It only shows with the caption opened in place, which the Feed does not do (a caption
          tap opens the comments), so it costs nothing as a page opens. */}
      {open ? <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.42)', 'rgba(0, 0, 0, 0.42)']} locations={[0, 0.2, 1]} style={styles.openShade} /> : null}
      <Who author={author} onAuthor={onAuthor} newHere={isNewHere(post)} place={place} court={post.court} />
      {/* Admins only: pushed to the bottom of feeds (migration 152), on a line of its own under the name. Nothing at all for anyone else. */}
      <PushedDownTag post={post} onMedia />
      {text ? (
        open ? (
          <ScrollView style={{ maxHeight: Math.round(screenH * 0.4) }} nestedScrollEnabled showsVerticalScrollIndicator={false} bounces={false}>
            <Pressable
              disabled={touring}
              onPress={(e) => { e?.stopPropagation?.(); setOpen(false); }}
              accessibilityRole="button"
              accessibilityLabel={`${text}. ${spokenWhen(post.createdAt)}`}
              accessibilityHint="Folds the caption again"
              style={({ pressed }) => [styles.wordsButton, pressed && styles.pressed]}
            >
              <RichText style={styles.caption} hashtagStyle={styles.tag} mentionStyle={styles.tag} maxFontSizeMultiplier={MAX_GROW}>{text}</RichText>
              <Text style={[styles.metaText, styles.when]} maxFontSizeMultiplier={MAX_GROW}>{agoInWords(post.createdAt)}</Text>
            </Pressable>
          </ScrollView>
        ) : (
          // A tap on the words opens the comments, the whole caption at their top, as on Instagram
          // (Oct 12, owner: "when yoiu click the cpation, instead of popping up the date, bring up the comment section").
          <FoldedWords text={text} onPress={onOpenComments ? (from) => onOpenComments(from) : () => setOpen(true)} hint={onOpenComments ? 'Opens the comments, with the whole caption' : 'Shows the whole caption and when it was posted'} />
        )
      ) : null}
      {withWho ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`With ${tagged.map((u) => u.name).join(', ')}`}
          hitSlop={LINK_SLOP}
          onPress={(e) => { e?.stopPropagation?.(); if (tagged.length === 1) router.push(`/user/${tagged[0].id}`); else router.push({ pathname: '/likes', params: { id: post.id, set: 'tagged' } }); }}
          style={({ pressed }) => [styles.metaItem, styles.withLine, pressed && styles.pressed]}
        >
          <Ionicons name="person-sharp" size={11} color={META_INK} style={EDGE_SMALL} />
          <Text style={styles.metaText} numberOfLines={1} maxFontSizeMultiplier={MAX_GROW}>{withWho}</Text>
        </Pressable>
      ) : null}
      {/* A clip with a session attached: one glass pill under the words, "1h 24m · Won · 171 bpm | See stats".
          A tap raises the stats with the clip still playing above them (session-stats); the names are in there, not here. */}
      {post.session && hasSessionStats(post.session) ? (
        <View style={styles.pill}>
          <TipBubble tip="see-stats" shown={statsTip.shown} onClose={statsTip.close} style={styles.tipAbove} />
          <StatsPill session={post.session} hidden={blockedIds} onPress={onOpenStats ? () => { learned('see-stats'); onOpenStats(); } : undefined} active={active} />
        </View>
      ) : null}
      <TipBubble tip="double-tap" shown={likeTip.shown} onClose={likeTip.close} style={styles.tipTop} />
    </View>
  );
}

/** "Posted 2 hours ago", for a screen reader: the opened caption's time said as a sentence. */
function spokenWhen(iso: string): string {
  const words = agoInWords(iso);
  return /ago$|^Just now$/.test(words) ? `Posted ${words.toLowerCase()}` : `Posted on ${words}`;
}

/**
 * The who-line: the face, the name (their real name, as everywhere since
 * Dec 15: the @handle is on their profile), the level and, on a first post, a
 * short "New", with where it was on a small line under the name, the way
 * Instagram sets a post's location under the username. The name's line is
 * always one line, so the name sits in the same place on every clip.
 * The name is never what gives way to a badge: a hidden copy of the row,
 * allowed to wrap, tells whether "New" fits beside the level, and when it
 * does not, the clip leaves it off (the profile still shows it). The place
 * has the whole width under the handle and only shortens at its very end.
 */
function Who({ author, onAuthor, newHere = false, place = '', court }: { author: User; onAuthor: () => void; newHere?: boolean; place?: string; court?: Post['court'] }) {
  const { currentUserId, followingIds, followRequests, actions } = useApp();
  // The streak flame after the handle, white number over the clip (3 days or more).
  const streak = shownStreak(author, currentUserId);
  // Instagram's Follow beside the name, for someone you do not follow yet (Oct 4); asked once, it steps away.
  const canFollow = !!currentUserId && author.id !== currentUserId && !followingIds.includes(author.id)
    && !followRequests.some((r) => r.fromId === currentUserId && r.toId === author.id);
  // On the narrowest phones Follow and the level together left the name three letters ("De…"): there the level steps
  // aside while Follow is up (the profile still says it).
  const levelToo = !(useWindowDimensions().width < 350 && canFollow);
  // Unknown until measured, and the tag stays out of sight until then, so it never flashes in the wrong place.
  // The copy lays itself out again whenever the handle or the width changes, so the answer stays current.
  const [tagFits, setTagFits] = useState<boolean | null>(null);
  return (
    <>
      <View style={styles.who}>
        {/* The face opens the profile too; the handle beside it is the one a screen reader hears. */}
        <Pressable accessible={false} tabIndex={-1} importantForAccessibility="no" onPress={onAuthor} hitSlop={6} style={({ pressed }) => [styles.avatarRing, pressed && styles.pressed]}>
          <Avatar name={author.name} seed={author.avatarSeed} uri={author.avatarUrl} size={32} />
        </Pressable>
        <View style={styles.whoWords}>
          <Pressable accessibilityRole="link" accessibilityLabel={`${author.name}${newHere ? ', new to CourtSide' : ''}${streakWords(streak)}, open profile`} onPress={onAuthor} style={({ pressed }) => [styles.nameRow, pressed && styles.pressed]} hitSlop={NAME_SLOP}>
            <Text style={styles.handle} numberOfLines={1} maxFontSizeMultiplier={MAX_GROW}>{shownName(author)}</Text><OfficialCheck userId={author.id} size={13} onMedia style={styles.flame} />
            <StreakFlame days={streak} onMedia textStyle={EDGE_SMALL} maxFontSizeMultiplier={MAX_GROW} style={styles.flame} />
            {levelToo ? <LevelPill profile={author.profile} userId={author.id} small onMedia style={styles.badge} /> : null}
            {newHere && tagFits ? <View style={styles.badge}><NewHereTag onMedia short /></View> : null}
            {canFollow ? (
              // Tapped, it fades out (180 ms) rather than vanishing under the finger (Oct 22 sweep, item 26).
              <Animated.View exiting={FOLLOW_OUT} style={styles.followWrap}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Follow ${shownName(author)}`} hitSlop={10} onPress={(e) => { e?.stopPropagation?.(); actions.toggleFollow(author.id); }} style={({ pressed }) => [styles.follow, pressed && styles.pressed]}>
                  <Text style={styles.followText} maxFontSizeMultiplier={MAX_GROW}>Follow</Text>
                </Pressable>
              </Animated.View>
            ) : null}
          </Pressable>
          {place ? (
            <Pressable
              accessibilityRole={court ? 'link' : 'text'}
              accessibilityLabel={court ? `${place}, see posts from here` : place}
              disabled={!court}
              hitSlop={PLACE_SLOP}
              onPress={(e) => { e?.stopPropagation?.(); if (court) openCourt(court); }}
              style={({ pressed }) => [styles.placeRow, pressed && styles.pressed]}
            >
              <Ionicons name="location-sharp" size={10} color={META_INK} style={EDGE_SMALL} />
              <Text style={styles.placeText} numberOfLines={1} maxFontSizeMultiplier={MAX_GROW}>{place}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {newHere ? (
        <View
          pointerEvents="none"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={styles.whoMeasure}
          onLayout={(e) => setTagFits(e.nativeEvent.layout.height < 40)}
        >
          <View style={styles.avatarSpace} />
          <Text style={[styles.handle, styles.keep]} numberOfLines={1} maxFontSizeMultiplier={MAX_GROW}>{shownName(author)}</Text><OfficialCheck userId={author.id} size={13} onMedia style={styles.flame} />
          <StreakFlame days={streak} onMedia textStyle={EDGE_SMALL} maxFontSizeMultiplier={MAX_GROW} style={styles.flame} />
          {levelToo ? <LevelPill profile={author.profile} userId={author.id} small onMedia style={styles.badge} /> : null}
          <View style={styles.badge}><NewHereTag onMedia short /></View>
        </View>
      ) : null}
    </>
  );
}

/** The fold's tail, as TikTok sets it: the "…" in the caption's own weight, only "more" in the name's. */
const MORE_TAIL = <><Text style={{ ...font('400') }}>…</Text>{' more'}</>;

/**
 * Two lines, then "… more" on the end of the second, the way the big apps
 * fold a caption. A hidden copy finds, by halving, the most of the caption
 * that fits two lines with "… more" after it. The whole block is one button:
 * it opens the comments, where the whole caption is at the top (it no longer
 * unfolds over the picture). "… more" stays as the visible cue and does the same.
 * It sits only as wide as its words, so the air beside a short line does nothing.
 */
export function FoldedWords({ text, onPress, hint = 'Opens the comments, with the whole caption' }: { text: string; onPress?: (from?: unknown) => void; /** What a tap does, for a screen reader. */ hint?: string }) {
  // The tutorial is teaching the swipes: the words stay still under it.
  const touring = useTourBusy();
  const button = useRef<View>(null);
  const press = () => onPress?.(button.current);
  const [fullH, setFullH] = useState(0);
  // The search for the cut: lo fits, hi does not; trial is what is being measured.
  const [cut, setCut] = useState<{ lo: number; hi: number; trial: number } | null>(null);
  const folds = fullH > LINE * 2 + 2;
  useEffect(() => { setCut(null); setFullH(0); }, [text]);
  useEffect(() => { if (folds && !cut) setCut({ lo: 0, hi: text.length, trial: Math.floor(text.length / 2) }); }, [folds, cut, text.length]);
  const settled = cut && cut.hi - cut.lo <= 1;
  const shown = useMemo(() => {
    if (!folds) return text;
    const at = settled ? cut!.lo : Math.min(text.length, Math.round(text.length * 0.55));
    // End on a whole word when one is close, and never on a comma, a dash or a full stop right before the "…" ("shoulder.…" read as four dots).
    const space = text.lastIndexOf(' ', at);
    return cutWords(text, space > at - 14 && space > 0 ? space : at).trimEnd().replace(/[\s,;:.–—-]+$/u, '');
  }, [folds, settled, cut, text]);
  const more = <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.more} onPress={onPress && !touring ? press : undefined}>{MORE_TAIL}</Text>;
  return (
    <View>
      <Pressable
        ref={button}
        disabled={!onPress || touring}
        onPress={press}
        hitSlop={WORDS_SLOP}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={text}
        accessibilityHint={onPress ? hint : undefined}
        // Feedback at once and nothing more: no shrink, no buzz, no wait.
        style={({ pressed }) => [styles.wordsButton, pressed && styles.pressed]}
      >
        <RichText style={styles.caption} hashtagStyle={styles.tag} mentionStyle={styles.tag} numberOfLines={2} maxFontSizeMultiplier={MAX_GROW} after={folds ? more : null}>{shown}</RichText>
      </Pressable>
      {/* Measuring, out of sight, across the words' whole column (not the button, which is only as wide as
          what it shows): the full height, and each trial cut with "… more" after it. */}
      <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.measure}>
        <Text style={styles.caption} maxFontSizeMultiplier={MAX_GROW} onLayout={(e) => setFullH(e.nativeEvent.layout.height)}>{text}</Text>
        {cut && !settled ? (
          <Text
            key={cut.trial}
            style={styles.caption}
            maxFontSizeMultiplier={MAX_GROW}
            onLayout={(e) => {
              const fits = e.nativeEvent.layout.height <= LINE * 2 + 2;
              setCut((c) => {
                if (!c || c.trial !== cut.trial) return c;
                const lo = fits ? c.trial : c.lo;
                const hi = fits ? c.hi : c.trial;
                return { lo, hi, trial: Math.floor((lo + hi) / 2) };
              });
            }}
          >
            {cutWords(text, cut.trial).trimEnd()}<Text style={styles.more}>{MORE_TAIL}</Text>
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** The who-line on its own, for an Instant: the same face, name and level as a clip's. */
export function ReelWho({ author, onAuthor }: { author: User; onAuthor: () => void }) {
  return <Who author={author} onAuthor={onAuthor} />;
}

/**
 * An Instant's small line, set like a clip's: that it is an Instant and how
 * long it has left. No posted-at time beside it: an Instant lasts a day, so
 * "4h" next to "20h left" would say the same thing twice. Ticks once a minute.
 * Like a clip's time, it opens the comments.
 */
export function InstantMeta({ expiresAt, onPress }: { expiresAt: string; onPress?: (from?: unknown) => void }) {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 60_000); return () => clearInterval(id); }, []);
  const touring = useTourBusy();
  const button = useRef<View>(null);
  const left = timeLeft(expiresAt);
  return (
    <View style={styles.meta}>
      <Pressable
        ref={button}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`Instant, ${left}. ${onPress ? 'Opens the comments' : ''}`.trim()}
        disabled={!onPress || touring}
        hitSlop={LINK_SLOP}
        onPress={() => onPress?.(button.current)}
        style={({ pressed }) => [styles.metaItem, styles.metaKeep, pressed && styles.pressed]}
      >
        <Ionicons name="time-outline" size={12} color={META_INK} style={EDGE_SMALL} />
        <Text style={styles.metaText} numberOfLines={1} maxFontSizeMultiplier={MAX_GROW}>{`Instant · ${left}`}</Text>
      </Pressable>
    </View>
  );
}

/**
 * How dark the shade behind the words is, as [points above the words' bottom
 * line, darkness]. Nothing up in the picture, easing in so there is no band
 * where it starts (its top 80pt stay at 0.12 or less), darkest where the words
 * sit: about 0.40 behind the name, 0.46 behind the caption, 0.52 behind the
 * time. That holds white words above 3:1 on a white wall or a bright sky. It
 * starts high enough to reach the bottom of the rail too. It is measured from
 * the words, not the screen, so it sits right on every phone.
 */
// About two thirds of what it was (Oct 4, owner: Instagram's clips look brighter): the words still hold, the picture stays lit.
const SHADE: readonly (readonly [number, number])[] = [[300, 0], [260, 0.04], [220, 0.09], [180, 0.15], [140, 0.21], [100, 0.26], [70, 0.3], [40, 0.33], [0, 0.36]];
/** Below the words, down to the screen's edge, behind the tab bar. */
const SHADE_FLOOR = 0.38;

/**
 * A light shade down from the top edge of a clip in the feed, under the mark,
 * the sound disc, the back arrow and the phone's clock, so they hold on a
 * bright sky or a white ceiling (Instagram's is 0.35 at the edge). It reaches
 * `below` points under the safe area and is gone well before the picture's
 * middle. The player draws it, between the video and the sound disc, so it
 * darkens the picture and never the disc.
 */
export const TOP_SHADE = {
  colors: ['rgba(0, 0, 0, 0.24)', 'rgba(0, 0, 0, 0.15)', 'rgba(0, 0, 0, 0.07)', 'rgba(0, 0, 0, 0.02)', 'rgba(0, 0, 0, 0)'],
  locations: [0, 0.3, 0.6, 0.85, 1],
  below: 150,
} as const;

/**
 * The shade behind the words, pure black (a tint reads muddy over a blue
 * court). `bottom` is where the words' bottom line sits above the screen's
 * bottom edge.
 */
export function ReelScrim({ bottom }: { bottom: number }) {
  const shade = useMemo(() => {
    const height = bottom + SHADE[0][0];
    const colors = [...SHADE.map(([, a]) => `rgba(0, 0, 0, ${a})`), `rgba(0, 0, 0, ${SHADE_FLOOR})`] as unknown as readonly [string, string, ...string[]];
    const locations = [...SHADE.map(([d]) => (SHADE[0][0] - d) / height), 1] as unknown as readonly [number, number, ...number[]];
    return { height, colors, locations };
  }, [bottom]);
  return <ShadeGradient pointerEvents="none" colors={shade.colors} locations={shade.locations} style={[styles.scrim, { height: shade.height }]} />;
}

/**
 * A soft dark glow behind the top of the rail, as [how far out from its
 * centre, darkness]. The shade behind the words is gone by the height of the
 * heart and the bubble, so on a bright court they had nothing behind them.
 */
const RAIL_SHADE = [[0, 0.3], [0.35, 0.22], [0.65, 0.09], [1, 0]] as const;

/**
 * The rail's own shade: half an oval, 112pt wide and 340pt tall, centred on
 * the screen's right edge about 40pt below the heart, darkest there and gone
 * by its rim, so it never reads as a band or a box. It goes first inside the
 * rail, so it slides, tucks and hides with the buttons. (The oval is a circle
 * in a stretched 100 x 200 box: browsers ignore an oval gradient's two radii.)
 */
export function RailShade() {
  const id = `rail${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View pointerEvents="none" style={styles.railShade}>
      <Svg width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="100" cy="100" r="100" gradientUnits="userSpaceOnUse">
            {RAIL_SHADE.map(([at, alpha]) => <Stop key={at} offset={at} stopColor="black" stopOpacity={alpha} />)}
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="200" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const HINT_KEY = 'courtside-swipe-hint-shows';
/** Set once the person has swiped to another clip: from then on the hint never shows again on this device (Nov 27). */
const HINT_DONE_KEY = 'courtside-swipe-hint-done';
/** Before Nov 27 the hint showed on the first 3 opens; someone who saw all 3 has been taught already. */
const HINT_OPENS = 3;
/** Known once per launch: whether this device still teaches the swipe. */
let hintTeach: Promise<boolean> | null = null;
let hintDone = false;
const hintHiders = new Set<() => void>();
/** A browser with a mouse (a computer): nothing there swipes, so the hint never shows (Nov 27). */
const NO_SWIPES = Platform.OS === 'web' && typeof window !== 'undefined' && !window.matchMedia?.('(pointer: coarse)').matches;

/** The person swiped to another clip: the hint goes and is remembered on the device, never to come back. */
export function swipedPastHint() {
  if (hintDone) return;
  hintDone = true;
  hintTeach = Promise.resolve(false);
  hintHiders.forEach((hide) => hide());
  void AsyncStorage.setItem(HINT_DONE_KEY, '1').catch(() => {});
}

/**
 * "Swipe up for the next clip" (Nov 27: one clear white line, from a faint
 * "↑ Next moment · → Community") just above the first clip's words, until the
 * person swipes once (owner, Nov 27: "it should dissapear after swiping once");
 * then it is gone for good on that device, like the other one-time tips. None on
 * a computer. It floats rather than taking a line, so nothing jumps when it
 * appears or goes.
 */
export function SwipeHint() {
  const [shown, setShown] = useState(false);
  // The first-run tour teaches the same swipes; the hint keeps out of its way, and out from under it.
  const touring = useTourBusy();
  useEffect(() => {
    if (NO_SWIPES || hintDone) return undefined;
    let on = true;
    const hide = () => { if (on) setShown(false); };
    hintHiders.add(hide);
    hintTeach ??= (async () => {
      try {
        const [done, opens] = await Promise.all([AsyncStorage.getItem(HINT_DONE_KEY), AsyncStorage.getItem(HINT_KEY)]);
        return !done && (Number(opens) || 0) < HINT_OPENS;
      } catch { return false; }
    })();
    void hintTeach.then((teach) => { if (on && teach && !hintDone) setShown(true); });
    return () => { on = false; hintHiders.delete(hide); };
  }, []);
  if (!shown || touring) return null;
  return <Animated.Text exiting={FadeOut.duration(400)} style={styles.hint} maxFontSizeMultiplier={MAX_GROW}>Swipe up for the next clip</Animated.Text>;
}

const styles = StyleSheet.create({
  tipAbove: { bottom: '100%', left: 0, marginBottom: 6, alignItems: 'flex-start' },
  tipTop: { bottom: '100%', left: 0, right: 0, marginBottom: 12 },
  // The caption sits close under the name (one post's words); the small line keeps a little more air.
  wrap: { gap: 6 },
  // The face, then the handle's line with the place under it, both lines centred on the face.
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' },
  whoWords: { flex: 1, minWidth: 0, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', maxWidth: '100%' },
  // Instagram's location line: small, the whole width under the handle, shortening only at its end.
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start', maxWidth: '100%' },
  placeText: { color: META_INK, fontSize: 12.5, lineHeight: 16, ...font('500'), letterSpacing: 0, opacity: 0.9, flexShrink: 1, ...EDGE_SMALL },
  // Instagram's outlined Follow: white hairline, white words, no fill.
  followWrap: { flexShrink: 0 },
  follow: { minHeight: 24, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.75)', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  followText: { color: '#fff', fontSize: 13, ...font('600'), letterSpacing: -0.1, ...EDGE_SMALL },
  // The time under an opened caption, 4 below its last line.
  when: { marginTop: 4 },
  // Who with: its own small line under the caption, only as wide as its words.
  withLine: { alignSelf: 'flex-start', maxWidth: '100%', marginTop: 2 },
  // Behind an opened caption: from 48 above it down past the tab bar to the screen's foot, edge to edge (the column stands 16 in, 72 from the right).
  openShade: { position: 'absolute', left: -16, right: -72, top: -48, bottom: -200 },
  // No ring: the photo sits on the clip as it is (the owner's call, Oct 1).
  avatarRing: { borderRadius: 16 },
  avatarSpace: { width: 34, height: 34 },
  // The level and the welcome tag never shrink and sit centred on the name's line, 6 apart.
  badge: { alignSelf: 'center', flexShrink: 0, marginLeft: -2 },
  // The flame sits close after the handle, as it does after a name on the page.
  flame: { alignSelf: 'center', marginLeft: -3 },
  // A copy of the who-line that may wrap: one line tall means "New" fits beside the level.
  whoMeasure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  keep: { flexShrink: 0 },
  handle: { color: '#fff', fontSize: 16, lineHeight: 20, ...font('600'), letterSpacing: -0.1, flexShrink: 1, ...EDGE },
  caption: { color: '#fff', fontSize: 15, lineHeight: LINE, ...font('400'), ...EDGE },
  tag: { color: '#fff', ...font('600') },
  // The one tappable word in the caption: as white as the rest, set in the name's weight.
  more: { color: '#fff', ...font('600') },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0, marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1, minWidth: 0 },
  metaKeep: { flexShrink: 0 },
  metaText: { color: META_INK, fontSize: 13, lineHeight: 16, ...font('500'), letterSpacing: 0.1, fontVariant: ['tabular-nums'], flexShrink: 1, ...EDGE_SMALL },
  // A player's handle in the stats line: the line's own ink, a step bolder, so it reads as a name to tap.
  metaHandle: { color: META_INK, ...font('600') },
  // The session's pill: 10 under the small line.
  pill: { marginTop: 10 },
  // Out of the words' layout, 10 above the name, in the words' column (16 in from the left, clear of the rail).
  hint: { position: 'absolute', left: 16, right: 72, bottom: '100%', marginBottom: 10, color: '#fff', fontSize: 13.5, lineHeight: 17, ...font('600'), letterSpacing: -0.05, ...EDGE },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // From the rail's top, up past the heart and down past the bookmark, to the screen's right edge (the rail stands 12 in).
  railShade: { position: 'absolute', top: -115, right: -12, width: 112, height: 340 },
  // The words as a button: only as wide as they are.
  wordsButton: { alignSelf: 'flex-start', maxWidth: '100%' },
  pressed: { opacity: PRESS_DIM },
});
