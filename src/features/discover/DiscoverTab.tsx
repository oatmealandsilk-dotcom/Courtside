import React, { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, interpolateColor, runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { SectionPager } from '@/components/SectionPager';
import { Screen } from '@/components/ui';
import { TOP_FADE_NOW, isFloatVersion, useFloatRow, useTopFadeOn } from '@/features/topBar/topFade';
import { PaneScroller } from '@/components/ui/PaneScroller';
import { scrollMemory } from '@/components/ui/scrollMemory';
import { GALLERY } from '@/features/activity/feedLooks/ActivitiesList';
import { DiscussionsSection } from '@/features/community/DiscussionsSection';
import { WEB_DISCOVER } from '@/features/feed/webNewFeed';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import { slidePagesTo } from '@/features/navigation/pageSlide';
import { pressV2On } from '@/features/navigation/pressV2';
import { askedSection, reportSection, subscribeSectionRequest, takeAskedSection } from '@/features/navigation/swipeOrder';
import { asTabRoute, useOnShowNow } from '@/features/navigation/tabFocus';
import { sectionPan } from '@/features/navigation/swipeLock';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { requestScrollToTop } from '@/features/navigation/scrollToTop';
import { PillGlass, ROUND, ROUND_GAP, TopRoundIcon, clamp01, ease, useSlimRow } from '@/features/topBar/TopBar';
import { useTopBarSlim } from '@/features/topBar/topBarLook';
import { useAndroidBack } from '@/lib/androidBack';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { webHitArea } from '@/lib/webHitArea';
import { LAYOUT, useResponsive } from '@/lib/useResponsive';
import { usePostWide } from '@/features/feed/postWide';
import { simAction } from '@/lib/simDriver';
import { useSimTrace } from '@/lib/simTrace';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, oneLine, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DiscoverPosts } from './DiscoverPosts';
import { WebActivities } from './WebActivities';

/*
 * The bottom bar's second tab on the iPhone (communityMapLook's APP_LAYOUT 'discover', Nov 28, owner: "Discover tab and
 * full screen map"), in the Feed's place: Discover, with a row in the same style as Community's "Find Players |
 * Discussions" had: "Posts | Discussions" ("on the top there will be posts, dicussions, and we can maybe take out groups
 * for now"). Posts is the Instagram-style scroll of everyone's posts (DiscoverPosts); Discussions is Community's,
 * moved here whole (DiscussionsSection), so this tab never runs a second copy of Community. Each section is a page of
 * its own with its own place, side by side under a row that stays put, exactly as Community's two were.
 *
 * Which section shows: Posts when the bar brings you here, or a swipe from Community (the section next door); Discussions
 * when a swipe from Coaching brings you (next door on that side), or a page asks for it (a topic label, a thread's way
 * back, "Browse Community" in Saved: features/navigation/discussionsTab). The asks come on '/', as requestSection does
 * for Community on '/discuss'.
 */

/*
 * The website's Feed tab is this page too (features/feed/webNewFeed's WEB_DISCOVER, Dec 6, owner: "Website should look
 * like new feed"), with the website's Activities kept as a section of its own in front: "Activities | Posts |
 * Discussions" (a guest, with no friends to show: "Posts | Discussions"). In a phone-width browser each section is a
 * stop of the swipe strip (swipeOrder), as Community's two are there; on a computer the row and Discussions keep to the
 * page's column, the cards to the gallery's.
 */

/** The sections, left to right. Anything that is not one of them means Posts. */
type Section = 'activities' | 'posts' | 'discussions';
const PHONE_SECTIONS: readonly Section[] = ['posts', 'discussions'];
const WEB_SECTIONS: readonly Section[] = ['activities', 'posts', 'discussions'];
const WORDS: Record<Section, string> = { activities: 'Activities', posts: 'Posts', discussions: 'Discussions' };
/** The search glyph's 44 to a finger in a browser, which ignores hitSlop (webHitArea: nothing moves; null on a phone). */
const SEARCH_HIT = webHitArea(11);

/** One word of the row, its colour following the line: on at its own place, off a place either side. */
function SectionWord({ value, index, count, base, progress, style }: { value: Section; index: number; count: number; base: SharedValue<number>; progress: SharedValue<number>; style: object }) {
  const textOn = colors.text;
  const textOff = colors.textMuted;
  const word = useAnimatedStyle(() => {
    const at = Math.max(0, Math.min(count - 1, base.value + progress.value));
    return { color: interpolateColor(at, [index - 1, index, index + 1], [textOff, textOn, textOff]) };
  });
  return <Reanimated.Text {...oneLine(TextScale.TITLE, 0.75)} style={[style, word]}>{WORDS[value]}</Reanimated.Text>;
}

/** The slim top's pill (topBarLook 'slim'): its inside edge round each word, the room round the words, a chosen word's oval. */
const PILL_PAD = 5;
const SEG_PAD = 14;
const OVAL = 34;
/** A word's own row as today: the room above it, and below it to the row's end (the row's hairline kept as room). */
const ROW_TOP = 6;
const ROW_BELOW = 16 + 1;

/**
 * The sections' row in the slim top (topBarLook 'slim'). At the page's top: the words where they are today, the green
 * line as wide as the chosen word under it (no grey line across). As the page scrolls (p, 0 to 1), the words glide up
 * and in to one small glass pill at the top left, on the title's line, the chosen one in a soft oval that follows the
 * finger in a swipe between sections, as the line does. `Room` holds the row's height in the top; `Over` draws it.
 */
function SlimSectionsRoom({ wordH }: { wordH: number }) {
  return <View pointerEvents="none" style={{ height: ROW_TOP + wordH + ROW_BELOW }} />;
}

function SlimSectionsOver({ sections, section, base, progress, onTap, widths, wordH, styles }: {
  sections: readonly Section[]; section: Section; base: SharedValue<number>; progress: SharedValue<number>;
  onTap: (value: Section, slimmed: boolean) => void; widths: number[]; wordH: number; styles: ReturnType<typeof useThemedStyles<typeof styleDefinitions>>;
}) {
  const row = useSlimRow();
  const { width: screenW } = useResponsive();
  const n = sections.length;
  if (!row || widths.length !== n || widths.some((w) => !(w > 0))) return null;
  const { p, rowMid, rightW, belowY } = row;
  const side = spacing.lg;
  const tabW = (screenW - 2 * side) / n;
  const sumW = widths.reduce((a, b) => a + b, 0);
  // The pill keeps clear of the round buttons: less room round the words before it would reach them.
  const room = screenW - 2 * side - rightW - spacing.sm;
  const segPad = Math.max(6, Math.min(SEG_PAD, (room - 2 * PILL_PAD - sumW) / (2 * n)));
  // Still too wide at the least room (a 375-point phone at a large text size, three sections): the words shrink a
  // little into the pill, so it never runs into the search button.
  const fit = Math.min(1, Math.max(0.6, (room - 2 * PILL_PAD - 2 * n * segPad) / sumW));
  const slimW = widths.map((w) => w * fit);
  const segs = slimW.map((w) => w + 2 * segPad);
  const pillW = segs.reduce((a, b) => a + b, 0) + 2 * PILL_PAD;
  const from = widths.map((w, i) => side + tabW * (i + 0.5) - w / 2);
  const to = widths.map((_w, i) => side + PILL_PAD + segs.slice(0, i).reduce((a, b) => a + b, 0) + segPad);
  const top0 = belowY + ROW_TOP;
  const top1 = rowMid - wordH / 2;
  return (
    <>
      <PillGlass p={p} left={side} top={rowMid - ROUND / 2} width={pillW} />
      <SlimOval p={p} base={base} progress={progress} to={to} from={from} segs={segs} segPad={segPad} top={rowMid - OVAL / 2} style={styles.slimOval} />
      <SlimLine p={p} base={base} progress={progress} to={to} from={from} widths={widths} top0={top0} top1={top1} wordH={wordH} style={styles.slimLine} />
      <View accessibilityRole="tablist" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {sections.map((value, i) => (
          <SlimWord key={value} p={p} x0={from[i]} x1={to[i]} top0={top0} top1={top1} width={widths[i] + 2 * segPad} w0={widths[i]} w1={slimW[i]} wordH={wordH}
            slop={{ left: Math.max(0, (tabW - segs[i]) / 2), right: Math.max(0, (tabW - segs[i]) / 2), top: 8, bottom: 10 }}
            selected={section === value} label={WORDS[value]} onPress={() => onTap(value, p.value > 0.5)}>
            <SectionWord value={value} index={i} count={n} base={base} progress={progress} style={styles.sectionWord} />
          </SlimWord>
        ))}
      </View>
    </>
  );
}

/** Where along the sections the line (or oval) is drawn: between two of them in a swipe. */
function along(list: number[], at: number) {
  'worklet';
  const i = Math.max(0, Math.min(list.length - 1, Math.floor(at)));
  const j = Math.min(list.length - 1, i + 1);
  const f = Math.max(0, Math.min(1, at - i));
  return list[i] + (list[j] - list[i]) * f;
}

function SlimWord({ p, x0, x1, top0, top1, width, w0, w1, wordH, slop, selected, label, onPress, children }: {
  p: SharedValue<number>; x0: number; x1: number; top0: number; top1: number; width: number;
  /** The word's width at the page's top and in the pill (smaller only when it has to fit). */
  w0: number; w1: number; wordH: number;
  slop: { left: number; right: number; top: number; bottom: number }; selected: boolean; label: string; onPress: () => void; children: React.ReactNode;
}) {
  const place = useAnimatedStyle(() => {
    const v = p.value;
    const g = ease(v);
    // The word's middle, from its place in the row to its place in the pill; the box is centred on it.
    const mid = x0 + w0 / 2 + (x1 + w1 / 2 - x0 - w0 / 2) * g;
    const y = top0 + (top1 - top0) * v - (OVAL - wordH) / 2;
    const k = w0 > 0 ? 1 + (w1 / w0 - 1) * g : 1;
    return { transform: [{ translateX: mid - width / 2 }, { translateY: y }, { scale: k }] };
  });
  return (
    <Reanimated.View style={[{ position: 'absolute', left: 0, top: 0, width, height: OVAL }, place]}>
      <Press accessibilityRole="tab" accessibilityLabel={WEB_DISCOVER ? label : undefined} aria-selected={WEB_DISCOVER ? selected : undefined} accessibilityState={{ selected }} hitSlop={slop} onPress={onPress} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </Press>
    </Reanimated.View>
  );
}

function SlimOval({ p, base, progress, to, from, segs, segPad, top, style }: { p: SharedValue<number>; base: SharedValue<number>; progress: SharedValue<number>; to: number[]; from: number[]; segs: number[]; segPad: number; top: number; style: object }) {
  const look = useAnimatedStyle(() => {
    const g = ease(p.value);
    const at = base.value + progress.value;
    const lefts = to.map((x, i) => from[i] + (x - from[i]) * g - segPad);
    return { opacity: ease((p.value - 0.7) / 0.3), width: along(segs, at), transform: [{ translateX: along(lefts, at) }] };
  });
  return <Reanimated.View pointerEvents="none" style={[style, { top, height: OVAL, borderRadius: OVAL / 2 }, look]} />;
}

function SlimLine({ p, base, progress, to, from, widths, top0, top1, wordH, style }: { p: SharedValue<number>; base: SharedValue<number>; progress: SharedValue<number>; to: number[]; from: number[]; widths: number[]; top0: number; top1: number; wordH: number; style: object }) {
  const look = useAnimatedStyle(() => {
    const v = p.value;
    const g = ease(v);
    const at = base.value + progress.value;
    const lefts = to.map((x, i) => from[i] + (x - from[i]) * g - 4);
    const y = top0 + (top1 - top0) * v + wordH + 6;
    return { opacity: 1 - ease(v / 0.6), width: along(widths, at) + 8, transform: [{ translateX: along(lefts, at) }, { translateY: y }] };
  });
  return <Reanimated.View pointerEvents="none" style={[style, look]} />;
}

/*
 * The floating top's row (topFade '7', Dec 15). At a section's top the words are exactly where they are today, under the
 * title, the green line under the chosen one, and they scroll away with the page. A short scroll back up (about 10
 * points) brings them down onto the round search button's line, packed into one frosted pill there, as the round
 * buttons have theirs, so they read over any photo or clip; the next scroll down takes them away again. In the pill they
 * are the same words in the same order, the green line under the chosen one as wide as the word; scrolling back to the
 * top carries them down to their place under the title, the pill going as they leave it.
 *
 * Why on the buttons' line and not on a line of their own under it: there they cost no room (the frost is there for the
 * search's line anyway, and the page under them is readable from the same place as on the other tabs), where a line of
 * their own would cover what today's top covers. One row, never two copies: where it is drawn is worked out from how far
 * down the page is and whether it is wanted (`shown`), so a swipe between two sections (each with its own place) carries
 * it along with the finger, as it does the green line.
 */
/** The room under a word, to the row's foot (today's row has its grey line there; the floating top has none). */
const FLOAT_ROW_BELOW = 16;
/** How much nearer the words the green line sits once the row is in the pill (just under the word there). */
const LINE_TUCK = 11;
/** How far a scroll down takes the words away, and a scroll back up brings them back (points). */
const WORDS_HIDE_AFTER = 8;
const WORDS_BACK_AFTER = 10;
/** Coming back they slow as they land; going away they start gently and speed up out of sight. */
const WORDS_SHOW = { duration: 240, easing: Easing.out(Easing.cubic) };
const WORDS_HIDE = { duration: 220, easing: Easing.in(Easing.cubic) };
/** Where the pill's plain fill starts to show (PillGlass: under this, nothing of it is there). */
const PILL_FILL_FROM = 0.62;
/**
 * A swipe between two sections carries the title and the words between the two sections' places as if the deeper one
 * were no further down than this: past it nothing of the top changes (the title gone, the words on the buttons' line or
 * away), so in a swipe to or from a section far down they move with the finger the whole way, never all in its first or
 * last few points. More than the words' way from their place under the title to away above the phone (about 195 at the
 * largest text), so words that are away are never left part way.
 */
const FLOAT_SWIPE_SPAN = 240;

type FloatSectionsProps = {
  sections: readonly Section[]; section: Section; base: SharedValue<number>; progress: SharedValue<number>;
  onTap: (value: Section, docked: boolean) => void; y: SharedValue<number>; shown: SharedValue<number>;
  want: SharedValue<number>; wordH: number; widths: number[]; styles: ReturnType<typeof useThemedStyles<typeof styleDefinitions>>;
};

/**
 * Drawn only once the top and the words are measured, and built then: a place worked out before that was the buttons'
 * line, so the first time the Feed opened its words lay over the title for two frames before they dropped under it.
 */
function FloatSections(props: FloatSectionsProps) {
  const row = useFloatRow();
  const { sections, widths } = props;
  if (!row || !(row.belowY > 0) || widths.length !== sections.length || widths.some((w) => !(w > 0))) return null;
  return <FloatSectionsPlaced {...props} />;
}

function FloatSectionsPlaced({ sections, section, base, progress, onTap, y, shown, want, wordH, widths, styles }: FloatSectionsProps) {
  const row = useFloatRow();
  const { width: screenW } = useResponsive();
  const n = sections.length;
  const side = spacing.lg;
  // As wide as today's row at the page's top, each word in its own equal share.
  const W0 = screenW - 2 * side;
  const B = W0 / n;
  const rowH = ROW_TOP + wordH + FLOAT_ROW_BELOW;
  // The pill on the buttons' line, short of the round buttons: the words packed as the slim top's pill packs them (less
  // room round them before it would reach the buttons; at a large text size they shrink a little to fit).
  const room = W0 - (row?.rightW ?? ROUND) - ROUND_GAP;
  const sumW = widths.reduce((a, b) => a + b, 0);
  const segPad = Math.max(6, Math.min(SEG_PAD, (room - 2 * PILL_PAD - sumW) / (2 * n)));
  const fit = sumW > 0 ? Math.min(1, Math.max(0.6, (room - 2 * PILL_PAD - 2 * n * segPad) / sumW)) : 1;
  const segs = widths.map((w) => w * fit + 2 * segPad);
  const pillW = segs.reduce((a, b) => a + b, 0) + 2 * PILL_PAD;
  // Each word's middle (from the row's left) at the page's top and in the pill; the green line's width at each.
  const mid0 = sections.map((_v, i) => B * (i + 0.5));
  const mid1 = segs.map((w, i) => PILL_PAD + segs.slice(0, i).reduce((a, b) => a + b, 0) + w / 2);
  const line0 = sections.map(() => B);
  const line1 = widths.map((w) => w * fit + 8);
  // Its place under the title; on the buttons' line (the words' middle on it); and away, above the top of the phone.
  const restTop = row?.belowY ?? 0;
  const rowMid = row?.rowMid ?? 0;
  const dockTop = rowMid - ROW_TOP - wordH / 2;
  const awayTop = -rowH - 8;
  const status = row?.status ?? 0;
  const top = useDerivedValue(() => Math.max(restTop - Math.max(0, y.value), awayTop + (dockTop - awayTop) * shown.value));
  // 0 at its place under the title, 1 on the buttons' line (and above it).
  const k = useDerivedValue(() => clamp01((restTop - top.value) / Math.max(1, restTop - dockTop)));
  // The pill: round the words wherever they are (it moves with them), there while they are wanted on the buttons' line.
  // It keeps the words' own clock: wanted back, it fades in round them as they come down onto the line, and goes with
  // them as they leave it (fading as they do); words passing the line on their way out (a scroll down from the page's
  // top) never had it and never get it. Carried down to their place under the title (a scroll back to the page's top),
  // it goes as they leave the line. (PillGlass: the glass only ever jumps in or out, under a plain fill that fades;
  // nothing over the glass fades.)
  const pillOn = useSharedValue(1);
  useAnimatedReaction(() => want.value, (now, was) => {
    if (was === null || now === was) return;
    if (now) pillOn.value = withTiming(1, WORDS_SHOW);
    else pillOn.value = k.value * pillOn.value >= PILL_FILL_FROM ? withTiming(0, WORDS_HIDE) : 0;
  });
  const pillP = useDerivedValue(() => k.value * pillOn.value);
  const pillMove = useAnimatedStyle(() => ({ transform: [{ translateY: top.value - dockTop }] }));
  // Words are plain words: going up past the clock they fade out (into the frost), coming down they fade in.
  const fadeFrom = status - 24;
  const place = useAnimatedStyle(() => {
    const mid = top.value + ROW_TOP + wordH / 2;
    return { opacity: clamp01((mid - fadeFrom) / 44), transform: [{ translateY: top.value }] };
  });
  // Faded out, they take no tap (they sit up by the clock then) and a screen reader passes them by.
  const [unseen, setUnseen] = useState(false);
  useAnimatedReaction(() => top.value + ROW_TOP + wordH / 2 <= fadeFrom, (now, was) => { if (now !== was) runOnJS(setUnseen)(now); });
  const line = useAnimatedStyle(() => {
    const g = k.value;
    const at = Math.max(0, Math.min(n - 1, base.value + progress.value));
    const mids = mid0.map((m, i) => m + (mid1[i] - m) * g);
    const ws = line0.map((w, i) => w + (line1[i] - w) * g);
    return { transform: [{ translateX: along(mids, at) - B / 2 }, { translateY: rowH - 1 - LINE_TUCK * g }, { scaleX: along(ws, at) / B }] };
  });
  // Touch: at the page's top each word's whole share of the row (today's); in the pill, its own part of the pill.
  const [docked, setDocked] = useState(false);
  useAnimatedReaction(() => k.value > 0.5, (now, was) => { if (now !== was) runOnJS(setDocked)(now); });
  return (
    <>
      <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, pillMove]}>
        <PillGlass p={pillP} left={side} top={rowMid - ROUND / 2} width={pillW} />
      </Reanimated.View>
      <Reanimated.View testID="float-words" accessibilityRole="tablist" pointerEvents={unseen ? 'none' : 'box-none'} aria-hidden={unseen} accessibilityElementsHidden={unseen} importantForAccessibility={unseen ? 'no-hide-descendants' : 'auto'}
        style={[styles.floatRow, { left: side, width: W0, height: rowH }, place]}>
        {sections.map((value, i) => (
          <FloatWord key={value} k={k} mid0={mid0[i]} mid1={mid1[i]} width={segs[i]} scale1={fit} rowH={rowH} slop={docked ? 0 : Math.max(0, (B - segs[i]) / 2)}
            selected={section === value} label={WORDS[value]} onPress={() => onTap(value, top.value < restTop - 4)} style={styles.section}>
            <SectionWord value={value} index={i} count={n} base={base} progress={progress} style={styles.sectionWord} />
          </FloatWord>
        ))}
        <Reanimated.View pointerEvents="none" style={[styles.floatLine, { width: B }, line]} />
      </Reanimated.View>
    </>
  );
}

function FloatWord({ k, mid0, mid1, width, scale1, rowH, slop, selected, label, onPress, style, children }: {
  k: SharedValue<number>; mid0: number; mid1: number; width: number; scale1: number; rowH: number; slop: number;
  selected: boolean; label: string; onPress: () => void; style: object; children: React.ReactNode;
}) {
  const place = useAnimatedStyle(() => {
    const g = k.value;
    return { transform: [{ translateX: mid0 + (mid1 - mid0) * g - width / 2 }, { scale: 1 + (scale1 - 1) * g }] };
  });
  return (
    <Reanimated.View style={[{ position: 'absolute', left: 0, top: 0, width, height: rowH }, place]}>
      <Press accessibilityRole="tab" accessibilityLabel={WEB_DISCOVER ? label : undefined} aria-selected={WEB_DISCOVER ? selected : undefined} accessibilityState={{ selected }} hitSlop={{ left: slop, right: slop }} onPress={onPress} style={style}>
        {children}
      </Press>
    </Reanimated.View>
  );
}

/** How long after the Feed is first drawn (the website) its other two sections are built: the fade in from another tab, and a little over. */
const BESIDE_AFTER_MS = 200;

function Discover({ previewSection }: { previewSection?: string } = {}) {
  useSimTrace(previewSection ? 'DiscoverPreview' : 'Discover');
  const styles = useThemedStyles(styleDefinitions);
  const { actions, isGuest } = useApp();
  const { isPhone, width: screenW } = useResponsive();
  // The slim top (topBarLook 'slim', on a phone): the row is drawn in the top (SlimSectionsOver), from each word's
  // measured width; the sheet that keeps the open top readable follows a swipe between a section at its top and one
  // further down (each section's own place, along the line's way).
  const topBarSlim = useTopBarSlim();
  const slimTop = topBarSlim && isPhone;
  // The faded top (topFade): the row goes into the top, over the posts, which run up under it.
  const fade = useTopFadeOn() && isPhone && !slimTop;
  // The floating top (topFade '7'): the row is drawn over the frost (FloatSections), where the page and `wordsShown` say.
  const float = fade && isFloatVersion(TOP_FADE_NOW);
  // The website's Feed (WEB_DISCOVER): Activities first, for someone signed in.
  const sections = WEB_DISCOVER && !isGuest ? WEB_SECTIONS : PHONE_SECTIONS;
  const asSection = (value: string): Section => (sections.includes(value as Section) ? value as Section : 'posts');
  // The section lives here, as Community's did: other pages ask for one before navigating (requestSection on '/').
  const [localSection, setLocalSection] = useState<Section>(() => asSection((!previewSection && askedSection('/')) || 'posts'));
  const section = previewSection ? asSection(previewSection) : asSection(localSection);
  // A section asked for out of sight whose redraw is still on its way: the row and the line are already on it.
  const comingSection = useRef<Section | null>(null);
  if (comingSection.current === localSection) comingSection.current = null;
  const setSection = (value: string) => { comingSection.current = null; setLocalSection(asSection(value)); };
  // The search: on Discussions it opens on threads (its Threads tab once you type), as Coaching's opens on coaches and
  // Community's players on people; it opened everything, with threads last and under the bar (sweep Dec 15).
  const openSearch = () => router.push(section === 'discussions' ? { pathname: '/search', params: { scope: 'threads' } } : '/search');
  // In a phone-width browser a tapped section plays the swipe's own slide, as Community's does there.
  const tapSection = (value: Section) => {
    if (value === (comingSection.current ?? section)) return;
    if (WEB_DISCOVER && isPhone && !previewSection) { slidePagesTo('/', { pathname: '/', section: value }); return; }
    setSection(value);
  };
  const postsRef = useRef<ScrollView | null>(null);
  const threadsRef = useRef<ScrollView | null>(null);
  const actsRef = useRef<ScrollView | null>(null);
  // (The floating top: from where each was left, so the title and the words are in their places from the first frame.)
  const postsY = useSharedValue(float ? scrollMemory.get('discover:posts') ?? 0 : 0);
  const threadsY = useSharedValue(float ? scrollMemory.get('discover:discussions') ?? 0 : 0);
  const actsY = useSharedValue(float ? scrollMemory.get('discover:activities') ?? 0 : 0);
  // Whether each section sits in its pull strip (a pull held open): no section swipe starts then.
  const postsStrip = useSharedValue(false);
  const threadsStrip = useSharedValue(false);
  const actsStrip = useSharedValue(false);
  const sectionIndex = Math.max(0, sections.indexOf(section));
  const postsAt = sections.indexOf('posts');
  const threadsAt = sections.indexOf('discussions');
  const shownIndex = useSharedValue(sectionIndex);
  const swipeBlocked = useSharedValue(false);
  useAnimatedReaction(() => (shownIndex.value === postsAt ? postsStrip.value : shownIndex.value === threadsAt ? threadsStrip.value : actsStrip.value), (held) => { swipeBlocked.value = held; });
  // Pull down on either section to refresh (never in a picture of this tab): the posts and the threads, and the
  // Question of the week, as Community's pull did.
  const { loadPinnedQuestion, refresh: refreshApp } = actions;
  const refreshPage = useCallback(() => { void loadPinnedQuestion(); return refreshApp(); }, [loadPinnedQuestion, refreshApp]);
  const refresh = previewSection === undefined && !isDesktopBrowser() ? refreshPage : undefined;
  const onShowNow = useOnShowNow();
  // Filled in below, once the line and the pager are made.
  const jumpLine = useRef<((pane: number) => void) | null>(null);
  const jumpPages = useRef<((pane: number) => void) | null>(null);
  useEffect(() => {
    const off = subscribeSectionRequest('/', (value, background) => {
      if (!previewSection) takeAskedSection('/');
      const next = asSection(value);
      // Asked while this tab is out of sight: the line and the pages are set straight there, so they are in place as
      // the page shows, never gliding across after Discover has slid in.
      const outOfSight = !previewSection && !onShowNow();
      if (outOfSight) {
        jumpLine.current?.(Math.max(0, sections.indexOf(next)));
        jumpPages.current?.(Math.max(0, sections.indexOf(next)));
      }
      // Out of sight, as background work, so a tap goes first (with the quicker press feel only, as Community's). A browser
      // draws its pages by the section itself, so there the section left would show for a moment as the Feed slid in: only
      // an ask made once it has been left (`background`) waits there.
      if ((background || (outOfSight && Platform.OS !== 'web')) && pressV2On()) {
        comingSection.current = next;
        startTransition(() => setLocalSection(next));
      } else {
        comingSection.current = null;
        setLocalSection(next);
      }
    });
    if (!previewSection) { const late = takeAskedSection('/'); if (late) setLocalSection(asSection(late)); }
    return off;
  }, [previewSection, sections]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!previewSection) reportSection('/', section);
  useEffect(() => { shownIndex.value = sectionIndex; }, [sectionIndex, shownIndex]);
  // The underline under the words follows the finger; each word takes its colour from where it is (SectionWord).
  const [rowWidth, setRowWidth] = useState(0);
  const tabWidth = rowWidth / sections.length;
  const underline = useTabUnderline(sectionIndex, sections.length, tabWidth);
  jumpLine.current = underline.jump;
  const { base: lineBase, progress: lineProgress } = underline;
  const [wordWidths, setWordWidths] = useState<Record<string, number>>({});
  const [wordH, setWordH] = useState(20);
  const widths = sections.map((v) => wordWidths[v] ?? 0);
  const ysAll = sections.map((v) => (v === 'posts' ? postsY : v === 'discussions' ? threadsY : actsY));
  const slimCover = useDerivedValue(() => {
    const at = Math.max(0, Math.min(ysAll.length - 1, lineBase.value + lineProgress.value));
    const i = Math.floor(at);
    const j = Math.min(ysAll.length - 1, i + 1);
    const f = at - i;
    return clamp01(ysAll[i].value / 8) * (1 - f) + clamp01(ysAll[j].value / 8) * f;
  });
  // A tap on the chosen section once the top is slim: back to its top (the pill as one button); any other, as today.
  // (The floating top's words on the buttons' line do the same.)
  const slimTap = (value: Section, slimmed: boolean) => {
    if (slimmed && value === (comingSection.current ?? section)) { requestScrollToTop('/'); return; }
    tapSection(value);
  };
  // The floating top: how far down the page is, as the title and the words see it: the section on show's place, and in
  // a swipe between two sections, between their two places along the line's way (with the finger; a place further down
  // than FLOAT_SWIPE_SPAN counts as that far, where the top no longer changes).
  const floatY = useDerivedValue(() => {
    const at = Math.max(0, Math.min(ysAll.length - 1, lineBase.value + lineProgress.value));
    const i = Math.floor(at);
    const j = Math.min(ysAll.length - 1, i + 1);
    const f = at - i;
    const placeOf = (v: number) => Math.min(FLOAT_SWIPE_SPAN, Math.max(0, v));
    return placeOf(ysAll[i].value) * (1 - f) + placeOf(ysAll[j].value) * f;
  });
  // Whether the words are wanted on the buttons' line (1) or away (0), as they slide: a scroll down of the section on
  // show takes them away, a short scroll back up brings them; its top always has them. Never moved by a swipe between
  // sections (no section scrolls then), nor by a section coming on show.
  const wordsShown = useSharedValue(1);
  const wordsWant = useSharedValue(1);
  const wordsTurn = useSharedValue(0);
  useAnimatedReaction(() => {
    const i = Math.max(0, Math.min(ysAll.length - 1, shownIndex.value));
    return { i, y: ysAll[i].value };
  }, (now, prev) => {
    if (!float || !prev) return;
    if (now.i !== prev.i || sectionPan.value) { wordsTurn.value = 0; return; }
    const dy = now.y - prev.y;
    if (dy === 0) return;
    let want = wordsWant.value;
    if (now.y <= 1) { wordsTurn.value = 0; want = 1; }
    else {
      if ((dy > 0) !== (wordsTurn.value > 0)) wordsTurn.value = 0;
      wordsTurn.value += dy;
      if (wordsTurn.value > WORDS_HIDE_AFTER) want = 0;
      else if (wordsTurn.value < -WORDS_BACK_AFTER) want = 1;
    }
    if (want !== wordsWant.value) { wordsWant.value = want; wordsShown.value = withTiming(want, want ? WORDS_SHOW : WORDS_HIDE); }
  }, [float, sections.length]);
  const measureWords = (
    <View pointerEvents="none" style={styles.measure} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {sections.map((value) => (
        <Text key={value} {...oneLine(TextScale.TITLE, 0.75)} style={styles.sectionWord} onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setWordWidths((was) => (Math.abs((was[value] ?? 0) - w) < 0.5 ? was : { ...was, [value]: w }));
          if (h > 0 && Math.abs(h - wordH) >= 0.5) setWordH(h);
        }}>{WORDS[value]}</Text>
      ))}
    </View>
  );
  // On a computer (the website's Feed) the row and Discussions keep to the page's column, as Community's do.
  const column = WEB_DISCOVER && !isPhone ? LAYOUT.soloColumn : undefined;
  // Posts' own head ("Your groups") keeps to the cards' column there, so it lines up with the cards under it.
  // (The website's wide looks, features/feed/postWide: the posts take the window's width.)
  const wideNow = usePostWide();
  const cardColumn = WEB_DISCOVER && screenW >= GALLERY.phoneUnder ? wideNow.column || GALLERY.column : undefined;
  // Android's Back: from Discussions to Posts, then as usual.
  useAndroidBack(() => {
    if (section !== 'posts') { setSection('posts'); return true; }
    return false;
  }, !previewSection);
  // The simulator's proof (demo builds only): "dsection to=discussions" or "to=posts", as a tap on the row would.
  useEffect(() => (previewSection ? undefined : simAction('dsection', (q) => { comingSection.current = null; setLocalSection(q.to === 'discussions' ? 'discussions' : 'posts'); })), [previewSection]);
  // A picture of the tab (a thread's swipe back shows Discussions): Posts is never in sight there, so it is an empty
  // page, never a second ranking of every post run in the middle of the thread opening. In a browser a picture of the
  // tab is what slides in under a finger (or the tutorial's slide), built as the finger starts to move: the section it
  // lands on is drawn (Posts as it was last dealt, `picture`), the two out of sight beside it are empty pages.
  // The website's Feed, first opened by a tap: the section on show is drawn with the tap, the two beside it just after, as
  // background work (all three in one go held the tap up for most of a second on a mid-range phone).
  const [besideIn, setBesideIn] = useState(!WEB_DISCOVER || !!previewSection);
  useEffect(() => {
    if (besideIn) return undefined;
    const t = setTimeout(() => startTransition(() => setBesideIn(true)), BESIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [besideIn]);
  const standIn = (value: Section) => (!!previewSection && (WEB_DISCOVER ? value !== section : value === 'posts')) || (!besideIn && value !== section);
  const sectionPanes: Record<Section, React.ReactNode> = {
    posts: standIn('posts') ? <View key="posts" style={styles.standIn} />
      : <DiscoverPosts key="posts" memoryKey="discover:posts" active={section === 'posts'} scrollRef={postsRef} offsetY={postsY} inStrip={postsStrip} onRefresh={refresh} column={cardColumn} paused={!!previewSection || section !== 'posts'} preview={false} picture={!!previewSection} />,
    discussions: standIn('discussions') ? <View key="discussions" style={styles.standIn} /> : (
      <PaneScroller key="discussions" memoryKey="discover:discussions" active={section === 'discussions'} scrollRef={threadsRef} offsetY={threadsY} inStrip={threadsStrip} onRefresh={refresh} column={column}>
        <DiscussionsSection tab="/" preview={!!previewSection} shown={section === 'discussions'} offsetY={threadsY} />
      </PaneScroller>
    ),
    activities: standIn('activities') ? <View key="activities" style={styles.standIn} />
      : <WebActivities key="activities" memoryKey="discover:activities" active={section === 'activities'} scrollRef={actsRef} offsetY={actsY} inStrip={actsStrip} onRefresh={refresh} paused={!!previewSection || section !== 'activities'} picture={!!previewSection} />,
  };
  const sectionsRow = (
      <View style={[styles.sectionsColumn, cardColumn ? { maxWidth: cardColumn } : null]}>
        {/* A tab list to a screen reader ("Posts, tab, 1 of 2"). */}
        <View accessibilityRole="tablist" style={[styles.sections, fade ? styles.sectionsFaded : null]} onLayout={(e) => { setRowWidth(e.nativeEvent.layout.width); }}>
          {sections.map((value, i) => (
            // (On the website its word is its label too, as the Feed's top row's words were: what the auto-tester taps; and
            // the browser is told which one is on show, which accessibilityState alone does not reach there.)
            <Press key={value} accessibilityRole="tab" accessibilityLabel={WEB_DISCOVER ? WORDS[value] : undefined} aria-selected={WEB_DISCOVER ? section === value : undefined} accessibilityState={{ selected: section === value }} onPress={() => tapSection(value)} style={styles.section}>
              <SectionWord value={value} index={i} count={sections.length} base={lineBase} progress={lineProgress} style={styles.sectionWord} />
            </Press>
          ))}
          {tabWidth > 0 && <Reanimated.View pointerEvents="none" style={[styles.sectionUnderline, { width: tabWidth }, underline.style]} />}
        </View>
      </View>
  );
  return (
    <Screen memoryKey="discover" wash scroll={false} scrollsInside padded={false} unconstrained
      // (The website's Feed keeps its own name, the one its side menu and bar give it.)
      title={WEB_DISCOVER ? 'Feed' : 'Discover'}
      // On a computer the title and the row line up with the cards under them (postWide).
      column={cardColumn}
      slimTop={topBarSlim}
      fadeTop={fade}
      // (The floating top: only the row's room here, under the title; the row itself is drawn over the frost.)
      fadeRow={float ? <View style={{ height: ROW_TOP + wordH + FLOAT_ROW_BELOW }}>{measureWords}</View> : fade ? sectionsRow : undefined}
      floatY={float ? floatY : undefined}
      floatOver={float ? <FloatSections sections={sections} section={comingSection.current ?? section} base={lineBase} progress={lineProgress} onTap={slimTap} y={floatY} shown={wordsShown} want={wordsWant} wordH={wordH} widths={widths} styles={styles} /> : undefined}
      topBelow={slimTop ? <><SlimSectionsRoom wordH={wordH} />{measureWords}</> : undefined}
      topOver={slimTop ? <SlimSectionsOver sections={sections} section={comingSection.current ?? section} base={lineBase} progress={lineProgress} onTap={slimTap} widths={widths} wordH={wordH} styles={styles} /> : undefined}
      topCover={slimTop ? slimCover : undefined}
      right={
        // A guest on the website: one quiet way in, as on Community.
        isGuest && WEB_DISCOVER ? <GuestSignIn floating={float} /> :
        // The slim top (topBarLook 'slim', on a phone), and the floating top: the search in a round glass button.
        slimTop || float ? <TopRoundIcon icon="search" label={section === 'discussions' ? 'Search discussions' : 'Search'} onPress={openSearch} /> :
        // The search alone: the bell and the chats stay on Community, the page the app opens on.
        // A finger's 44 around the 23 glyph (it has no neighbour here to crowd): hitSlop on a phone, padding in a browser
        // (which ignores hitSlop; webHitArea, nothing moves). It dims a little while held, as icons do (theme/press).
        <Press reach={false} accessibilityRole="link" accessibilityLabel={section === 'discussions' ? 'Search discussions' : 'Search'} onPress={openSearch} hitSlop={11} style={SEARCH_HIT}>
          <Ionicons name="search" size={23} color={colors.text} />
        </Press>
      }
    >
      {/* Under the header and out of every scroller, so it stays exactly where it is while either section scrolls or the two slide past each other (with the faded top, in the top itself). */}
      {slimTop || fade ? null : sectionsRow}
      {/* Posts on the left, Discussions on the right, each its own page. A swipe right from Posts goes on to Community; a
          swipe left from Discussions goes on to Coaching. */}
      <SectionPager
        fill
        keepMounted
        index={sectionIndex}
        panes={sections.map((value) => sectionPanes[value])}
        progress={underline.progress}
        jumpRef={previewSection ? undefined : jumpPages}
        depth={1}
        delegateLeft
        delegateRight
        // A pull held open on the section on show: the page stays put until it lets go.
        blocked={swipeBlocked}
        slideChannel={previewSection ? undefined : '/'}
        onIndex={(i) => setSection(sections[i] ?? 'posts')}
      />
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  // The row: Community's "Find Players | Discussions" exactly (app/(tabs)/discuss.tsx), in the page's side margins.
  sectionsColumn: { alignSelf: 'center', width: '100%', paddingHorizontal: spacing.lg },
  sections: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  // (The faded top: no grey line under the row; the green line stays.)
  sectionsFaded: { borderBottomWidth: 0 },
  sectionWord: { ...typography.bodyStrong, fontSize: 16 },
  section: { flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 16 },
  sectionUnderline: { position: 'absolute', left: 0, bottom: -1, height: 2, backgroundColor: colors.brand, borderRadius: 1 },
  standIn: { flex: 1 },
  // The slim top (topBarLook 'slim'): the chosen word's oval in the pill, the short green line under it at the top, and
  // the words measured out of sight.
  slimOval: { position: 'absolute', left: 0, backgroundColor: colors.surfaceAlt },
  slimLine: { position: 'absolute', left: 0, top: 0, height: 2, borderRadius: 1, backgroundColor: colors.brand },
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0, flexDirection: 'row' },
  // The floating top's row (topFade '7'): over the frost, placed by FloatSections; its green line, as wide as a word's
  // place and moved (never resized) along with the finger.
  floatRow: { position: 'absolute', top: 0 },
  floatLine: { position: 'absolute', left: 0, top: 0, height: 2, borderRadius: 1, backgroundColor: colors.brand },
});

/** Discover, as a tab of the phone's tab row (TabsPager puts it in the Feed's place), or a picture of it (a thread's swipe back). */
export const DiscoverTab = asTabRoute<{ previewSection?: string }>(Discover, '/');

/** Discover itself, for the website's Feed tab (WEB_DISCOVER), which is already a tab route (app/(tabs)/index). */
export const DiscoverPage = Discover;
