import React, { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Reanimated, { interpolateColor, useAnimatedReaction, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SectionPager } from '@/components/SectionPager';
import { Screen } from '@/components/ui';
import { PaneScroller } from '@/components/ui/PaneScroller';
import { GALLERY } from '@/features/activity/feedLooks/ActivitiesList';
import { DiscussionsSection } from '@/features/community/DiscussionsSection';
import { WEB_DISCOVER } from '@/features/feed/webNewFeed';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import { slidePagesTo } from '@/features/navigation/pageSlide';
import { pressV2On } from '@/features/navigation/pressV2';
import { askedSection, reportSection, subscribeSectionRequest, takeAskedSection } from '@/features/navigation/swipeOrder';
import { asTabRoute, useOnShowNow } from '@/features/navigation/tabFocus';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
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
  return (
    <Screen memoryKey="discover" wash scroll={false} scrollsInside padded={false} unconstrained
      // (The website's Feed keeps its own name, the one its side menu and bar give it.)
      title={WEB_DISCOVER ? 'Feed' : 'Discover'}
      right={
        // A guest on the website: one quiet way in, as on Community.
        isGuest && WEB_DISCOVER ? <GuestSignIn /> :
        // The search alone: the bell and the chats stay on Community, the page the app opens on.
        // A finger's 44 around the 23 glyph (it has no neighbour here to crowd).
        <Pressable accessibilityRole="link" accessibilityLabel={section === 'discussions' ? 'Search discussions' : 'Search'} onPress={() => router.push('/search')} hitSlop={11}>
          <Ionicons name="search" size={23} color={colors.text} />
        </Pressable>
      }
    >
      {/* Under the header and out of every scroller, so it stays exactly where it is while either section scrolls or the two slide past each other. */}
      <View style={[styles.sectionsColumn, column ? { maxWidth: column } : null]}>
        {/* A tab list to a screen reader ("Posts, tab, 1 of 2"). */}
        <View accessibilityRole="tablist" style={styles.sections} onLayout={(e) => { setRowWidth(e.nativeEvent.layout.width); }}>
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
  sectionWord: { ...typography.bodyStrong, fontSize: 16 },
  section: { flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 16 },
  sectionUnderline: { position: 'absolute', left: 0, bottom: -1, height: 2, backgroundColor: colors.brand, borderRadius: 1 },
  standIn: { flex: 1 },
});

/** Discover, as a tab of the phone's tab row (TabsPager puts it in the Feed's place), or a picture of it (a thread's swipe back). */
export const DiscoverTab = asTabRoute<{ previewSection?: string }>(Discover, '/');

/** Discover itself, for the website's Feed tab (WEB_DISCOVER), which is already a tab route (app/(tabs)/index). */
export const DiscoverPage = Discover;
