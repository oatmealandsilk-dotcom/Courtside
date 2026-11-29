import React, { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Reanimated, { interpolateColor, useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SectionPager } from '@/components/SectionPager';
import { Screen } from '@/components/ui';
import { PaneScroller } from '@/components/ui/PaneScroller';
import { DiscussionsSection } from '@/features/community/DiscussionsSection';
import { pressV2On } from '@/features/navigation/pressV2';
import { askedSection, reportSection, subscribeSectionRequest, takeAskedSection } from '@/features/navigation/swipeOrder';
import { asTabRoute, useOnShowNow } from '@/features/navigation/tabFocus';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import { useAndroidBack } from '@/lib/androidBack';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { simAction } from '@/lib/simDriver';
import { useSimTrace } from '@/lib/simTrace';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, oneLine, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DiscoverPosts } from './DiscoverPosts';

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

/** The two sections, left to right. Anything that is not Discussions means Posts, the first. */
type Section = 'posts' | 'discussions';
const asSection = (value: string): Section => (value === 'discussions' ? 'discussions' : 'posts');

function Discover({ previewSection }: { previewSection?: string } = {}) {
  useSimTrace(previewSection ? 'DiscoverPreview' : 'Discover');
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  // The section lives here, as Community's did: other pages ask for one before navigating (requestSection on '/').
  const [localSection, setLocalSection] = useState<Section>(() => asSection((!previewSection && askedSection('/')) || 'posts'));
  const section = previewSection ? asSection(previewSection) : localSection;
  // A section asked for out of sight whose redraw is still on its way: the row and the line are already on it.
  const comingSection = useRef<Section | null>(null);
  if (comingSection.current === localSection) comingSection.current = null;
  const setSection = (value: string) => { comingSection.current = null; setLocalSection(asSection(value)); };
  const tapSection = (value: Section) => {
    if (value === (comingSection.current ?? section)) return;
    setSection(value);
  };
  const postsRef = useRef<ScrollView | null>(null);
  const threadsRef = useRef<ScrollView | null>(null);
  const postsY = useSharedValue(0);
  const threadsY = useSharedValue(0);
  // Whether each section sits in its pull strip (a pull held open): no section swipe starts then.
  const postsStrip = useSharedValue(false);
  const threadsStrip = useSharedValue(false);
  const shownIndex = useSharedValue(section === 'posts' ? 0 : 1);
  const swipeBlocked = useSharedValue(false);
  useAnimatedReaction(() => (shownIndex.value === 0 ? postsStrip.value : threadsStrip.value), (held) => { swipeBlocked.value = held; });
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
        jumpLine.current?.(next === 'posts' ? 0 : 1);
        jumpPages.current?.(next === 'posts' ? 0 : 1);
      }
      // Out of sight, as background work, so a tap goes first (with the quicker press feel only, as Community's).
      if ((background || outOfSight) && pressV2On()) {
        comingSection.current = next;
        startTransition(() => setLocalSection(next));
      } else {
        comingSection.current = null;
        setLocalSection(next);
      }
    });
    if (!previewSection) { const late = takeAskedSection('/'); if (late) setLocalSection(asSection(late)); }
    return off;
  }, [previewSection]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!previewSection) reportSection('/', section);
  useEffect(() => { shownIndex.value = section === 'posts' ? 0 : 1; }, [section, shownIndex]);
  // The underline under Posts / Discussions follows the finger; the two words take their colour from where it is.
  const sectionIndex = section === 'posts' ? 0 : 1;
  const [tabWidth, setTabWidth] = useState(0);
  const underline = useTabUnderline(sectionIndex, 2, tabWidth);
  jumpLine.current = underline.jump;
  const { base: lineBase, progress: lineProgress } = underline;
  const textOn = colors.text;
  const textOff = colors.textMuted;
  const postsWord = useAnimatedStyle(() => {
    const at = Math.max(0, Math.min(1, lineBase.value + lineProgress.value));
    return { color: interpolateColor(at, [0, 1], [textOn, textOff]) };
  });
  const threadsWord = useAnimatedStyle(() => {
    const at = Math.max(0, Math.min(1, lineBase.value + lineProgress.value));
    return { color: interpolateColor(at, [0, 1], [textOff, textOn]) };
  });
  // Android's Back: from Discussions to Posts, then as usual.
  useAndroidBack(() => {
    if (section !== 'posts') { setSection('posts'); return true; }
    return false;
  }, !previewSection);
  // The simulator's proof (demo builds only): "dsection to=discussions" or "to=posts", as a tap on the row would.
  useEffect(() => (previewSection ? undefined : simAction('dsection', (q) => { comingSection.current = null; setLocalSection(q.to === 'discussions' ? 'discussions' : 'posts'); })), [previewSection]);
  return (
    <Screen memoryKey="discover" wash scroll={false} scrollsInside padded={false} unconstrained
      title="Discover"
      right={
        // The search alone: the bell and the chats stay on Community, the page the app opens on.
        // A finger's 44 around the 23 glyph (it has no neighbour here to crowd).
        <Pressable accessibilityRole="link" accessibilityLabel={section === 'posts' ? 'Search' : 'Search discussions'} onPress={() => router.push('/search')} hitSlop={11}>
          <Ionicons name="search" size={23} color={colors.text} />
        </Pressable>
      }
    >
      {/* Under the header and out of every scroller, so it stays exactly where it is while either section scrolls or the two slide past each other. */}
      <View style={styles.sectionsColumn}>
        {/* A tab list to a screen reader ("Posts, tab, 1 of 2"). */}
        <View accessibilityRole="tablist" style={styles.sections} onLayout={(e) => { setTabWidth(e.nativeEvent.layout.width / 2); }}>
          {(['posts', 'discussions'] as const).map((value) => (
            <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: section === value }} onPress={() => tapSection(value)} style={styles.section}>
              <Reanimated.Text {...oneLine(TextScale.TITLE, 0.75)} style={[styles.sectionWord, value === 'posts' ? postsWord : threadsWord]}>{value === 'posts' ? 'Posts' : 'Discussions'}</Reanimated.Text>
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
        panes={[
          // A picture of the tab (a thread's swipe back shows Discussions): Posts is never in sight there, so it is an empty
          // page, never a second ranking of every post run in the middle of the thread opening.
          previewSection ? <View key="posts" style={styles.standIn} />
            : <DiscoverPosts key="posts" memoryKey="discover:posts" active={section === 'posts'} scrollRef={postsRef} offsetY={postsY} inStrip={postsStrip} onRefresh={refresh} paused={section !== 'posts'} preview={false} />,
          <PaneScroller key="discussions" memoryKey="discover:discussions" active={section === 'discussions'} scrollRef={threadsRef} offsetY={threadsY} inStrip={threadsStrip} onRefresh={refresh}>
            <DiscussionsSection tab="/" preview={!!previewSection} shown={section === 'discussions'} offsetY={threadsY} />
          </PaneScroller>,
        ]}
        progress={underline.progress}
        jumpRef={previewSection ? undefined : jumpPages}
        depth={1}
        delegateLeft
        delegateRight
        // A pull held open on the section on show: the page stays put until it lets go.
        blocked={swipeBlocked}
        slideChannel={previewSection ? undefined : '/'}
        onIndex={(i) => setSection(i === 0 ? 'posts' : 'discussions')}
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
