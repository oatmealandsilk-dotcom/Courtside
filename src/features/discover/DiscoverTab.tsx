import React, { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Reanimated, { interpolateColor, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SectionPager } from '@/components/SectionPager';
import { Screen } from '@/components/ui';
import { TOP_FADE_SCROLLED, fadeShown, useTopFadeOn } from '@/features/topBar/topFade';
import { PaneScroller, paneStrip } from '@/components/ui/PaneScroller';
import { scrollMemory } from '@/components/ui/scrollMemory';
import { GALLERY } from '@/features/activity/feedLooks/ActivitiesList';
import { DiscussionsSection } from '@/features/community/DiscussionsSection';
import { WEB_DISCOVER } from '@/features/feed/webNewFeed';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import { slidePagesTo } from '@/features/navigation/pageSlide';
import { pressV2On } from '@/features/navigation/pressV2';
import { askedSection, reportSection, subscribeSectionRequest, takeAskedSection } from '@/features/navigation/swipeOrder';
import { asTabRoute, useOnShowNow } from '@/features/navigation/tabFocus';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { requestScrollToTop } from '@/features/navigation/scrollToTop';
import { PillGlass, ROUND, TopRoundIcon, clamp01, ease, useSlimRow } from '@/features/topBar/TopBar';
import { useTopBarSlim } from '@/features/topBar/topBarLook';
import { useAndroidBack } from '@/lib/androidBack';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { LAYOUT, useResponsive } from '@/lib/useResponsive';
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
      <Pressable accessibilityRole="tab" accessibilityLabel={WEB_DISCOVER ? label : undefined} aria-selected={WEB_DISCOVER ? selected : undefined} accessibilityState={{ selected }} hitSlop={slop} onPress={onPress} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </Pressable>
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

function Discover({ previewSection }: { previewSection?: string } = {}) {
  useSimTrace(previewSection ? 'DiscoverPreview' : 'Discover');
  const styles = useThemedStyles(styleDefinitions);
  const { actions, isGuest } = useApp();
  const { isPhone, width: screenW } = useResponsive();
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
  // In a phone-width browser a tapped section plays the swipe's own slide, as Community's does there.
  const tapSection = (value: Section) => {
    if (value === (comingSection.current ?? section)) return;
    if (WEB_DISCOVER && isPhone && !previewSection) { slidePagesTo('/', { pathname: '/', section: value }); return; }
    setSection(value);
  };
  const postsRef = useRef<ScrollView | null>(null);
  const threadsRef = useRef<ScrollView | null>(null);
  const actsRef = useRef<ScrollView | null>(null);
  const postsY = useSharedValue(0);
  const threadsY = useSharedValue(0);
  const actsY = useSharedValue(0);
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
  // The slim top (topBarLook 'slim', on a phone): the row is drawn in the top (SlimSectionsOver), from each word's
  // measured width; the sheet that keeps the open top readable follows a swipe between a section at its top and one
  // further down (each section's own place, along the line's way).
  const topBarSlim = useTopBarSlim();
  const slimTop = topBarSlim && isPhone;
  // The faded top (topFade): the row goes into the top, over the posts, which run up under it.
  const fade = useTopFadeOn() && isPhone && !slimTop;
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
  // The faded top's fade under its foot, for a version that draws it only once the page has moved ('6'): as far as the
  // section on show has moved, following a swipe between a section at its top and one further down along the line's way
  // (the slim top's sheet above, the same way), so nothing in the top changes at the end of a swipe.
  // (Each section's pull strip, as its scroller has it: every section here refreshes, or none does.)
  const placeStrip = paneStrip(!!refresh);
  const postsPlace = useFadePlace(postsY, 'discover:posts', placeStrip);
  const threadsPlace = useFadePlace(threadsY, 'discover:discussions', placeStrip);
  const actsPlace = useFadePlace(actsY, 'discover:activities', placeStrip);
  const placesAll = sections.map((v) => (v === 'posts' ? postsPlace : v === 'discussions' ? threadsPlace : actsPlace));
  const fadeShow = useDerivedValue(() => {
    if (!TOP_FADE_SCROLLED) return 0;
    const at = Math.max(0, Math.min(placesAll.length - 1, lineBase.value + lineProgress.value));
    const i = Math.floor(at);
    const j = Math.min(placesAll.length - 1, i + 1);
    const f = at - i;
    return fadeShown(placesAll[i].value) * (1 - f) + fadeShown(placesAll[j].value) * f;
  });
  // A tap on the chosen section once the top is slim: back to its top (the pill as one button); any other, as today.
  const slimTap = (value: Section, slimmed: boolean) => {
    if (slimmed && value === (comingSection.current ?? section)) { requestScrollToTop('/'); return; }
    tapSection(value);
  };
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
  const cardColumn = WEB_DISCOVER && screenW >= GALLERY.phoneUnder ? GALLERY.column : undefined;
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
  const standIn = (value: Section) => !!previewSection && (WEB_DISCOVER ? value !== section : value === 'posts');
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
      <View style={[styles.sectionsColumn, column ? { maxWidth: column } : null]}>
        {/* A tab list to a screen reader ("Posts, tab, 1 of 2"). */}
        <View accessibilityRole="tablist" style={[styles.sections, fade ? styles.sectionsFaded : null]} onLayout={(e) => { setRowWidth(e.nativeEvent.layout.width); }}>
          {sections.map((value, i) => (
            // (On the website its word is its label too, as the Feed's top row's words were: what the auto-tester taps; and
            // the browser is told which one is on show, which accessibilityState alone does not reach there.)
            <Pressable key={value} accessibilityRole="tab" accessibilityLabel={WEB_DISCOVER ? WORDS[value] : undefined} aria-selected={WEB_DISCOVER ? section === value : undefined} accessibilityState={{ selected: section === value }} onPress={() => tapSection(value)} style={styles.section}>
              <SectionWord value={value} index={i} count={sections.length} base={lineBase} progress={lineProgress} style={styles.sectionWord} />
            </Pressable>
          ))}
          {tabWidth > 0 && <Reanimated.View pointerEvents="none" style={[styles.sectionUnderline, { width: tabWidth }, underline.style]} />}
        </View>
      </View>
  );
  return (
    <Screen memoryKey="discover" wash scroll={false} scrollsInside padded={false} unconstrained
      // (The website's Feed keeps its own name, the one its side menu and bar give it.)
      title={WEB_DISCOVER ? 'Feed' : 'Discover'}
      slimTop={topBarSlim}
      fadeTop={fade}
      fadeRow={fade ? sectionsRow : undefined}
      fadeShow={fade ? fadeShow : undefined}
      topBelow={slimTop ? <><SlimSectionsRoom wordH={wordH} />{measureWords}</> : undefined}
      topOver={slimTop ? <SlimSectionsOver sections={sections} section={comingSection.current ?? section} base={lineBase} progress={lineProgress} onTap={slimTap} widths={widths} wordH={wordH} styles={styles} /> : undefined}
      topCover={slimTop ? slimCover : undefined}
      right={
        // A guest on the website: one quiet way in, as on Community.
        isGuest && WEB_DISCOVER ? <GuestSignIn /> :
        // The slim top (topBarLook 'slim', on a phone): the search in a round glass button.
        slimTop ? <TopRoundIcon icon="search" label={section === 'discussions' ? 'Search discussions' : 'Search'} onPress={() => router.push('/search')} /> :
        // The search alone: the bell and the chats stay on Community, the page the app opens on.
        // A finger's 44 around the 23 glyph (it has no neighbour here to crowd).
        <Pressable accessibilityRole="link" accessibilityLabel={section === 'discussions' ? 'Search discussions' : 'Search'} onPress={() => router.push('/search')} hitSlop={11}>
          <Ionicons name="search" size={23} color={colors.text} />
        </Pressable>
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
});

/**
 * How far one of Discover's sections has moved under the top, in points, for the faded top ('6'): where it was left
 * (scrollMemory) as the page is built, so a picture of the tab starts as the tab was, then as its scroller reports
 * (`offsetY`, its place with its pull strip, which stays at 0 until the first report).
 */
function useFadePlace(offsetY: SharedValue<number>, memoryKey: string, strip: number): SharedValue<number> {
  const place = useSharedValue(scrollMemory.get(memoryKey) ?? 0);
  // (Only a version that draws its fade once the page has moved listens at all.)
  useAnimatedReaction(() => (TOP_FADE_SCROLLED ? offsetY.value : 0), (y, was) => { if (was !== null) place.value = y - strip; }, [strip]);
  return place;
}

/** Discover, as a tab of the phone's tab row (TabsPager puts it in the Feed's place), or a picture of it (a thread's swipe back). */
export const DiscoverTab = asTabRoute<{ previewSection?: string }>(Discover, '/');

/** Discover itself, for the website's Feed tab (WEB_DISCOVER), which is already a tab route (app/(tabs)/index). */
export const DiscoverPage = Discover;
