import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { Easing as REasing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCreateMenuState } from '@/features/compose/createMenu';
import { useBelowBanner } from '@/features/messages/bannerSpace';
import { goTo } from '@/features/notifications/goTo';
import { popUp } from '@/features/notifications/whereTo';
import { cancelUpload, holdPosted, offersTrim, useUploads, type UploadJob } from '@/lib/uploads';
import { useActions } from '@/store/AppContext';
import { colors, radius, spacing, typography } from '@/theme';
import { Press } from '@/components/Press';

/**
 * A post that failed and is waiting for its Try again. Its strip stays up on the two pages you look for a post on, Feed
 * and your own profile, and is back each time one of them opens. Anywhere else it goes by itself after a while, as any
 * failed strip does: up there it sits over Back, Share and Community's buttons.
 */
const LOOKED_FOR = new Set(['/', '/profile']);
/** What a tap on "Posted" does, for a screen reader: it opens the very thing that just went up. */
const SEE_IT = { post: 'See your post', instant: 'See your Instant', 'coach-question': 'See your question', photos: 'See your post', thread: 'See your thread' } as const;
/** The pages of the bottom bar: going from one to another is opening it; closing a sheet or a page over the same one is not. */
const TABS = new Set(['/', '/discuss', '/coaches', '/profile']);
/** Long enough to read it and tap, as the trim's is (finishUpload). */
const READ_MS = 12_000;
/**
 * Pages where something is half made, with their own button at the top (‹ and Next, ×, Save), right where the strip comes
 * in: it lay over New post's for as long as the post before was going up, and once it said "Posted" the same tap opened
 * that one (sweep Dec 30). There one going up, or just up, waits, and slides in on the way out. A failure still shows:
 * under the bar on a page that fills the screen (true), as ever over a sheet.
 */
const OWN_TOP: Record<string, boolean> = {
  '/compose': true, '/ask-coach': true, '/post-photos': true, '/pick-location': true, '/edit-profile': true, '/coach-apply': true, '/messages/new': true,
  '/ask': false, '/edit-post': false, '/hit-request/new': false, '/edit-hit': false, '/schedule-practice': false, '/group-form': false, '/group-invite': false,
  '/log-session': false, '/session-tag': false, '/start-session': false, '/hit-sheet': false, '/new-session': false, '/who-played': false, '/tennis-sheet': false,
  '/pick-court': false, '/set-court': false, '/pick-group': false, '/pick-session': false, '/pick-photo': false, '/bank-photo': false, '/player-photo': false, '/court-report': false, '/review-request': false,
};
/** How far down that puts it: clear of a page's own bar. */
const OWN_BAR_H = 56;
/** Follows the page for that, so the strip is drawn again only when one of those opens or goes. The + menu is not one: it opens from the foot. */
function Tops({ onChange }: { onChange: (top: boolean | undefined) => void }) {
  const path = usePathname();
  const menu = useCreateMenuState();
  const top = path === '/compose' && menu !== 'closed' ? undefined : OWN_TOP[path];
  useEffect(() => { onChange(top); holdPosted(top !== undefined); }, [top, onChange]);
  return null;
}

/** Follows the page and the clock only while a post is waiting, so the strip is not drawn again at every page the rest of the time. */
function Waiting({ onChange, onOpen }: { onChange: (up: boolean) => void; onOpen: () => void }) {
  const path = usePathname();
  const here = LOOKED_FOR.has(path);
  const [read, setRead] = useState(false);
  useEffect(() => { const t = setTimeout(() => setRead(true), READ_MS); return () => clearTimeout(t); }, []);
  useEffect(() => { onChange(here || !read); }, [here, read, onChange]);
  // The last of the bar's pages that was on show: a strip swiped away stays away when comments, likes or a menu close over it.
  const tab = useRef<string | null>(TABS.has(path) ? path : null);
  useEffect(() => {
    if (!TABS.has(path) || tab.current === path) return;
    tab.current = path;
    if (here) onOpen();
  }, [path, here, onOpen]);
  useEffect(() => () => onChange(true), [onChange]);
  return null;
}

/**
 * Instagram's posting strip: slides in across the top while a post goes up,
 * a small picture of it on the left, the percentage on the right and a thin
 * line filling underneath. Turns into a tick when it lands, then lifts away.
 */
export function UploadBar() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const jobs = useUploads();
  const actions = useActions();
  // Whether one waiting to be tried again is up just now (Waiting).
  const [up, setUp] = useState(true);
  const waiting = jobs.filter((j) => j.state === 'failed' && !!j.retry).pop()?.id;
  // Whether a page with its own button at the top is in front (Tops).
  const [top, setTop] = useState<boolean | undefined>(undefined);
  // The newest, unless its own page is up and says how it is going (UploadJob.aside); a failure always shows.
  const job = jobs.filter((j) => (j.state === 'failed' ? up || !j.retry : !j.aside && top === undefined)).pop();
  // The strip stays mounted for the exit animation after the job is gone.
  const [shown, setShown] = useState<UploadJob | null>(null);
  // The strip's place, kept on the animation thread so a swipe never waits on the busy JS thread.
  const slide = useSharedValue(-110);
  // Clear of the top of the screen: further up for one with Try again hanging under it.
  const upFor = (j?: UploadJob | null) => (j?.retry ? -(insets.top + 130) : -110);
  // A message banner on the same strip: the posting strip sits just under it, never hidden behind it.
  const below = Math.max(useBelowBanner(spacing.xs), top ? OWN_BAR_H : 0);
  const underBanner = useSharedValue(below);
  useEffect(() => { underBanner.value = withTiming(below, { duration: 260, easing: REasing.out(REasing.cubic) }); }, [below, underBanner]);
  // Hidden above the screen it is clear of the banner anyway, so that move fades out as it slides away.
  const slideStyle = useAnimatedStyle(() => ({ transform: [{ translateY: slide.value + underBanner.value * Math.max(0, 1 + slide.value / 110) }] }));
  const fill = useSharedValue(0);
  // Scaled, not resized: a transform each frame, never a layout.
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  const pop = useRef(new Animated.Value(0)).current;

  // Swiped away: hidden for this job in this state; it returns once the post
  // lands or fails, so the end is never missed.
  const [away, setAway] = useState<string | null>(null);
  const awayKey = job ? `${job.id}:${job.state}` : null;
  // One waiting to be tried again is only moved out of the way: it is back when Feed or your profile opens, and its × lets it go.
  const putAway = () => setAway(awayRef.current);
  const bringBack = useCallback(() => setAway((was) => (was ? 'back' : was)), []);
  const off = upFor(shown);
  const swipe = Gesture.Pan()
    .activeOffsetY(-6)
    .failOffsetX([-14, 14])
    .onUpdate((e) => { if (e.translationY < 0) slide.value = e.translationY; })
    .onEnd((e) => {
      if (e.translationY < -24 || e.velocityY < -500) {
        slide.value = withTiming(off, { duration: 180, easing: REasing.in(REasing.cubic) }, (finished) => { if (finished) runOnJS(putAway)(); });
      } else {
        slide.value = withTiming(0, { duration: 220, easing: REasing.out(REasing.cubic) });
      }
    });
  const awayRef = useRef<string | null>(null);
  awayRef.current = awayKey;

  const hide = () => setShown(null);
  const [displayed, setDisplayed] = useState(0);
  // The line's exact place; the number (displayed) is only redrawn when its whole percent changes.
  const shownFrac = useRef(0);
  const target = useRef(0);
  useEffect(() => {
    if (job && awayKey === away) return;
    if (job) {
      if (!shown || away) { setAway(null); }
      // Going up again (or the next post, over one that failed and is still waiting): counted from the start.
      else if (shown.state === 'failed' && job.state === 'uploading') { fill.value = 0; shownFrac.current = 0; pop.setValue(0); setDisplayed(0); }
      // From where it has got to: one that waited for a page to go is half way by then.
      if (!shown || away) { fill.value = job.fraction; shownFrac.current = job.fraction; pop.setValue(0); setDisplayed(job.fraction); slide.value = upFor(job); slide.value = withTiming(0, { duration: 340, easing: REasing.out(REasing.cubic) }); }
      setShown(job);
      target.current = job.state === 'uploading' ? job.fraction : 1;
      if (job.state !== 'uploading') Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 0 }).start();
    } else if (shown) {
      slide.value = withTiming(upFor(shown), { duration: 240, easing: REasing.in(REasing.cubic) }, (finished) => { if (finished) runOnJS(hide)(); });
    }
  }, [job, shown, slide, fill, pop, away, awayKey]);
  // The number eases toward the latest report and keeps creeping a touch
  // ahead of it (never past 97% until it truly lands), so it is always moving.
  useEffect(() => {
    if (!shown) return;
    const uploading = shown.state === 'uploading';
    // Thirty times a second: a slow approach toward the latest report plus a
    // creep that shrinks the higher it gets — quick out of the gate, patient
    // near the end, never standing still, never past 98% until it truly lands.
    // The line moves every tick on the animation thread; React redraws only when the percent shown changes.
    const tick = setInterval(() => {
      const d = shownFrac.current;
      const goal = target.current;
      const cap = uploading ? Math.min(0.985, goal + 0.08) : 1;
      const creep = uploading ? 0.0035 * Math.pow(1 - d, 2.2) + 0.00015 : 0.03;
      const next = Math.min(cap, d + Math.max(0, goal - d) * 0.06 + creep);
      if (next <= d) return;
      shownFrac.current = next;
      fill.value = withTiming(next, { duration: 60, easing: REasing.linear });
      if (next === 1 || Math.round(next * 100) !== Math.round(d * 100)) setDisplayed(next);
    }, 33);
    return () => clearInterval(tick);
  }, [shown, fill]);

  const watch = <><Tops onChange={setTop} />{waiting ? <Waiting key={waiting} onChange={setUp} onOpen={bringBack} /> : null}</>;
  if (!shown || (job && awayKey === away)) return <>{watch}</>;
  const pct = Math.round(displayed * 100);
  // The percent is drawn once, on the right; a screen reader still hears it with the words.
  // Photos added to a post already up (features/posts/postMedia): said as that, never as a new post.
  // A thread whose photo or video did not go up is posted without it, so it is only the upload that failed.
  const adding = shown.what === 'photos';
  const title = shown.state === 'done' ? (adding ? 'Added to your post' : 'Posted') : shown.state === 'failed' ? (adding ? 'Couldn’t add to your post' : shown.what === 'thread' ? 'Couldn’t upload it' : 'Couldn’t post') : adding ? 'Adding to your post…' : 'Posting…';
  const spoken = shown.state === 'uploading' ? `${adding ? 'Adding to your post…' : 'Posting…'} ${pct}%` : title;
  // A clip too big to send, on an iPhone: not a dead end. Apple's trimmer cuts it to under a minute, then it posts.
  const trimOffer = shown.state === 'failed' && offersTrim(shown.reason);
  // A post that failed on its way, still held as it was shared (the store's retryPost).
  const retryOffer = shown.state === 'failed' && !!shown.retry;
  const trim = () => { cancelUpload(shown.id); router.push('/compose?trim=1'); };
  return (
    <>
    {watch}
    <GestureDetector gesture={swipe}>
    <Reanimated.View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + spacing.xs }, slideStyle]}>
      <Press accessibilityRole={shown.state === 'done' ? 'link' : 'text'} accessibilityLabel={shown.state === 'done' ? SEE_IT[shown.what ?? 'post'] : spoken} disabled={shown.state !== 'done'} onPress={() => goTo(popUp.strip(shown))} style={styles.card}>
        <View style={styles.row}>
          {shown.thumb ? <Image accessibilityIgnoresInvertColors source={{ uri: shown.thumb }} style={styles.thumb} /> : <View style={[styles.thumb, styles.thumbBlank]}><Ionicons name="cloud-upload-outline" size={18} color={colors.brand} /></View>}
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <Text style={styles.body} numberOfLines={2}>{shown.state === 'done' ? 'Tap to see it.' : shown.state === 'failed' ? (shown.reason ?? 'Check your connection and try again.') : shown.label}</Text>
          </View>
          {shown.state === 'uploading'
            ? <Text style={styles.pct}>{pct}%</Text>
            : <Animated.View style={{ transform: [{ scale: pop }] }}><Ionicons name={shown.state === 'done' ? 'checkmark-circle' : 'alert-circle'} size={24} color={shown.state === 'done' ? colors.brand : colors.danger} /></Animated.View>}
        </View>
        <View style={styles.track}>
          <Reanimated.View style={[styles.fill, shown.state === 'failed' && { backgroundColor: colors.danger }, fillStyle]} />
        </View>
      </Press>
      {trimOffer ? (
        <Press accessibilityRole="button" accessibilityLabel="Trim to under a minute" onPress={trim} hitSlop={6} style={styles.trim}>
          <Ionicons name="cut-outline" size={16} color={colors.brandInk} />
          <Text style={styles.trimLabel}>Trim to under a minute</Text>
        </Press>
      ) : null}
      {/* Kept as it was shared (the photo, the words, who was tagged): sent again with one tap, or let go. */}
      {retryOffer ? (
        <View style={styles.again}>
          <Press accessibilityRole="button" accessibilityLabel="Try again" onPress={() => actions.retryPost(shown.id)} hitSlop={6} style={[styles.trim, styles.inRow]}>
            <Ionicons name="refresh" size={16} color={colors.brandInk} />
            <Text style={styles.trimLabel}>Try again</Text>
          </Press>
          <Press accessibilityRole="button" accessibilityLabel="Close" onPress={() => cancelUpload(shown.id)} hitSlop={6} style={styles.close}>
            <Ionicons name="close" size={18} color={colors.text} />
          </Press>
        </View>
      ) : null}
    </Reanimated.View>
    </GestureDetector>
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.md, zIndex: 40 },
  // A CSS-style shadow: an iPhone cuts the older kind off with overflow: 'hidden', which the bar at its foot needs.
  card: { width: '100%', maxWidth: 520, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', boxShadow: '0px 6px 14px rgba(0, 0, 0, 0.12)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, paddingRight: spacing.md },
  thumb: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
  thumbBlank: { alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.smallStrong, color: colors.text },
  body: { ...typography.caption, color: colors.textMuted, letterSpacing: 0, marginTop: 1 },
  pct: { ...typography.smallStrong, color: colors.brand, fontVariant: ['tabular-nums'] },
  track: { height: 3, backgroundColor: colors.surfaceAlt },
  fill: { height: 3, width: '100%', transformOrigin: 'left', backgroundColor: colors.brand },
  trim: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.brand, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  again: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  inRow: { marginTop: 0 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  trimLabel: { ...typography.smallStrong, color: colors.brandInk },
});
