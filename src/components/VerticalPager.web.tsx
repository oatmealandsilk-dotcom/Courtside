import { barCompact, glideBar } from '@/features/navigation/barShrink';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { pagerStep } from '@/lib/pagerGesture';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { reduceMotionNow } from '@/lib/useReducedMotion';
import { PullDisc, usePullDisc } from '@/components/PullDisc';
import * as haptics from '@/lib/haptics';
import { PULL_DISARM, PULL_DISC, PULL_GAP, PULL_MIN_SPIN, PULL_RETURN, WEB_HOME_PULL_LINE, fingerFor, pullFetch, pullRowLift, pullRowOpacity, rubberBand } from '@/lib/pullRefresh';
import { colors } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { useTopRowHint } from '@/lib/topRowHint';
import { AT_REST, NO_DRAG, dragFrom, followRow, offPage, settleRow, showRow, type RowDrag } from '@/features/feed/topRowScroll';
import { PageKeyContext, PageLeavingContext, makePageLeaving } from '@/features/feed/pageLeaving';
import { endFollow, followHeld, followPage } from '@/features/feed/swipeFollow';

export interface VerticalPagerHandle { scrollToTop: () => void }

/** A page's own key when it has one, otherwise its place. */
function pageKey(child: React.ReactNode, index: number) {
  return React.isValidElement(child) && child.key != null ? `k:${child.key}` : `i:${index}`;
}

/** The ring round the logo in the Feed's corner. */
export const CORNER_RING = 44;

export const VerticalPager = forwardRef<VerticalPagerHandle, {
  children: React.ReactNode[];
  onIndex: (index: number) => void;
  /** The page the scroll came to rest on. */
  onSettled?: (index: number) => void;
  /** A swipe (a finger, the wheel, the keys) landed on a new page; never a jump made in code (back to the top, a restored place). */
  onSwiped?: (index: number) => void;
  /** Feed item to open on, so returning from a thread keeps your place. */
  initialIndex?: number;
  /** Pulling down past the first page fetches what is new. */
  onRefresh?: () => Promise<void>;
  /** Shown in the gap the pull opens, beside the disc. */
  pullHeader?: React.ReactNode;
  pullTop?: number;
  pullAlign?: 'center' | 'left';
  /** How far the Feed's top row is away (0 shown, 1 gone): the feed's own movement drives it, a hold or the first page brings it back (features/feed/topRowScroll). Given only to the feed on show. */
  row?: SharedValue<number>;
  /** The swipe followed (features/feed/swipeFollow): each page's look (1 a picture, 0 written), and the look under a swipe is shared frame by frame with the bar and the top row. Given only to the feed on show. */
  looks?: SharedValue<number[]>;
  /** The swipe followed: the page a decided swipe heads for counts as the one on screen for its clip (pageLeaving's `heading`) from that moment. */
  startEarly?: boolean;
  /** The swipe followed: told the page a decided swipe heads for, and null once it has landed or turned back. */
  onHead?: (index: number | null) => void;
  /** Told the page the feed will rest on as soon as that is known: as a swipe is let go (the page it heads for), and again where it lands. Only when it changes. The Feed builds ahead of it (features/feed/feedReach). */
  onReach?: (index: number) => void;
}>(function VerticalPager({ children, onIndex, onSettled, onSwiped, initialIndex = 0, onRefresh, pullHeader, pullTop = 0, pullAlign = 'center', row, looks, startEarly = false, onHead, onReach }, ref) {
  // The scrollbar is part of the design too: reading the theme here is what
  // redraws it when the palette changes.
  useTheme();
  // Pull-to-refresh, the same as on the phone (numbers in lib/pullRefresh):
  // the feed comes down with the finger against a growing give, the disc
  // draws round in step and closes at the line, letting go past it holds the
  // feed a little way down while the fetch runs, then it springs back up.
  // `gap` is how far the feed is down; everything follows it, frame by frame,
  // without re-drawing the feed.
  const refreshRef = useRef(onRefresh); refreshRef.current = onRefresh;
  const refreshingRef = useRef(false);
  const gap = useSharedValue(0);
  const disc = usePullDisc();
  const fireRefresh = async () => {
    if (refreshingRef.current) return;
    // Nothing to fetch after all: straight back up.
    if (!refreshRef.current) { gap.value = withSpring(0, PULL_RETURN, (done) => { if (done) disc.rest(); }); return; }
    refreshingRef.current = true;
    const began = Date.now();
    // A fetch that fails leaves the feed as it was; one that hangs is let go
    // of after a few seconds and finishes behind.
    await pullFetch(refreshRef.current);
    // A quick fetch still shows the disc turning for a moment.
    const left = PULL_MIN_SPIN - (Date.now() - began);
    if (left > 0) await new Promise<void>((resolve) => setTimeout(resolve, left));
    refreshingRef.current = false;
    gap.value = withSpring(0, PULL_RETURN, (done) => { if (done) disc.rest(); });
  };
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: gap.value }], borderTopLeftRadius: gap.value > 2 ? 22 : 0, borderTopRightRadius: gap.value > 2 ? 22 : 0 }));
  const rowStyle = useAnimatedStyle(() => ({ opacity: pullRowOpacity(gap.value), transform: [{ translateY: pullRowLift(gap.value) }] }));
  const cornerStyle = useAnimatedStyle(() => ({ opacity: pullRowOpacity(gap.value) }));
  // The top row, the same as on the phone: a finger held still brings it back (lib/topRowHint); the scroll below moves it.
  const pager = useRef<HTMLDivElement>(null);
  const rowRef = useRef(row); rowRef.current = row;
  // Only with the feed resting on a page: held part way through a drag, the next page's name is right under it.
  const hint = useTopRowHint(row ? () => {
    const el = pager.current;
    if (el && !gliding.current && offPage(el.scrollTop, el.clientHeight) < AT_REST) showRow(rowRef.current);
  } : undefined);
  // Where the finger's drag started (see features/feed/topRowScroll): a spring back to that page leaves the row as it was.
  const rowDrag = useRef<RowDrag>(NO_DRAG);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Position as a fraction of a page: the bar ducking changes this box's
  // height, which shifts the pixel position by itself; fractions stay put,
  // so that shift never reads as a swipe (which would lift the bar again).
  const lastFrac = useRef(-1);
  // Which way the bar was last sent (1 tucked, -1 up, 0 not yet); cleared once a page lands.
  const barDir = useRef(0);
  const lastHeight = useRef(0);
  // Someone moved the feed themselves since it last landed (a drag, the wheel, a key): where it lands is a swipe (onSwiped).
  const userMoved = useRef(false);
  // A move made in code (back to the top) is never followed (features/feed/swipeFollow), even begun while
  // someone's own swipe still glides: the bar and the top row go back to the Feed's own look as it begins.
  useImperativeHandle(ref, () => ({ scrollToTop: () => { userMoved.current = false; if (looksRef.current) endFollow(); if (pager.current) settle(pager.current, 0); } }), []);
  const drag = useRef<{y:number;x:number;top:number;active:boolean;target:HTMLElement;scroll?:HTMLElement;scrollTop?:number;lastY:number;lastTime:number;velocity:number;landing:number|null} | null>(null);
  const suppressClick = useRef(false);
  const animation = useRef(0);
  // A landing glide is under way (settle): the page it heads for is not on yet.
  const gliding = useRef(false);
  // The page that glide heads for: a finger down stops it, and a tap (or anything but a swipe) lets it land there after all.
  const headed = useRef(0);
  const stop = () => {
    cancelAnimationFrame(animation.current);
    gliding.current = false;
  };
  const landAfterAll = (el: HTMLDivElement, page: number | null | undefined) => { if (page !== null && page !== undefined) settle(el, page * el.clientHeight); };
  // The page a decided swipe is leaving (features/feed/pageLeaving): its clip stops as the finger
  // lifts, not once the feed has landed (Oct 25, owner: "it waits until the screen fully lands"),
  // while the page itself stays the active one until then. Pages by their own keys.
  const [leaving] = useState(makePageLeaving);
  const keys = useRef<string[]>([]);
  keys.current = children.map((child, index) => pageKey(child, index));
  // Where the feed will rest, told once per change (onReach): the page a swipe heads for as it is
  // let go, then the page it lands on (the phone's VerticalPager says the same).
  const reachSay = useRef(onReach);
  reachSay.current = onReach;
  const reachLast = useRef(initialIndex);
  const reachTo = (index: number) => {
    if (reachLast.current === index) return;
    reachLast.current = index;
    reachSay.current?.(index);
  };
  // The swipe followed (features/feed/swipeFollow): the page a decided swipe heads for, told to its
  // clip (pageLeaving's `heading`) and to the Feed's clock (onHead).
  const early = useRef({ startEarly, onHead });
  early.current = { startEarly, onHead };
  const setHeading = (key: string | null, index: number | null) => {
    if (leaving.heading() === key) return;
    leaving.setHeading(key);
    early.current.onHead?.(key === null ? null : index);
  };
  // Heading for `index`: the page it leaves is the one it was resting on, unless it is heading
  // straight back there (a spring back), which leaves nothing. Followed, the page someone's own
  // swipe heads for starts in the same moment; a move made in code (back to the top) starts its
  // last page as it lands, as before.
  const headFor = (index: number, byUser: boolean) => {
    reachTo(index);
    const here = reported.current;
    leaving.set(index !== here ? keys.current[here] ?? null : null);
    if (early.current.startEarly) setHeading(byUser && index !== here ? keys.current[index] ?? null : null, index);
  };
  // Landed on another page: the page left goes on counting as left until the Feed has drawn the
  // new page as the active one (the render this landing starts), never a moment before, or its
  // clip would start again for a moment. The page headed for goes on counting as headed for until
  // then too, so its clip never stops for a moment in between.
  const letGoAfterDraw = useRef<{ left: string | null; head: string | null }>({ left: null, head: null });
  const [, drawn] = useState(0);
  useEffect(() => {
    const { left, head } = letGoAfterDraw.current;
    if (left === null && head === null) return;
    letGoAfterDraw.current = { left: null, head: null };
    if (left !== null && leaving.get() === left) leaving.set(null);
    if (head !== null && leaving.heading() === head) setHeading(null, null);
  });
  // The swipe followed: the look under the feed where it stands now, shared with the bar and the
  // top row, while someone moves it themselves (a drag, the wheel, the keys) and as that lands.
  // A move made in code (back to the top) is not followed: it changes on landing, as before.
  const looksRef = useRef(looks);
  looksRef.current = looks;
  const shareLook = (el: HTMLDivElement) => {
    const l = looksRef.current;
    if (!l || !el.clientHeight || !userMoved.current) return;
    // Moving until it lands (commit): nothing hands the look back to the Feed's own meanwhile.
    if (!followHeld.value) followHeld.value = 1;
    followPage(l.value, el.scrollTop / el.clientHeight);
  };
  // No longer the feed on show (or gone) part way through a followed swipe: the bar and the top row
  // are let go of, and take the look of whatever is on show now, as before.
  useEffect(() => (looks ? endFollow : undefined), [looks]);
  // Gone (or no longer followed) while a decided swipe still headed somewhere: nothing keeps playing for it.
  useEffect(() => (startEarly ? () => { if (leaving.heading() !== null) { leaving.setHeading(null); early.current.onHead?.(null); } } : undefined), [startEarly, leaving]);
  // The page in view becomes the active one only once the feed has landed on
  // it, the way Instagram Reels and TikTok do: while you drag, the clip you
  // are leaving keeps playing and the next one shows its first frame (owner,
  // Oct 19: "push 3 only if it's what Instagram does"). Once the finger has
  // let go towards another page, the clip being left has stopped (headFor),
  // and with the swipe followed (features/feed/swipeFollow) the clip it heads
  // for has started.
  const commit = (el: HTMLDivElement) => {
    if (!el.clientHeight) return;
    const index = Math.round(el.scrollTop / el.clientHeight);
    reachTo(index);
    // Landed: the look at rest, exactly (followed).
    shareLook(el);
    if (looksRef.current) followHeld.value = 0;
    // Back on the page the swipe left (it turned round): its clip carries on at once. On to
    // another: the page left is let go of once the Feed has drawn the landing (above), and so is
    // the page headed for if this is it; landed anywhere else, that page's clip stops now.
    const leftKey = leaving.get();
    let wait = false;
    if (leftKey !== null) {
      if (leftKey === keys.current[index]) leaving.set(null);
      else { letGoAfterDraw.current.left = leftKey; wait = true; }
    }
    const headKey = leaving.heading();
    if (headKey !== null) {
      if (headKey === keys.current[index]) { letGoAfterDraw.current.head = headKey; wait = true; }
      else setHeading(null, null);
    }
    if (wait) drawn((n) => n + 1);
    const byUser = userMoved.current;
    userMoved.current = false;
    if (index === reported.current) return;
    reported.current = index;
    onIndexRef.current(index);
    if (byUser) onSwipedRef.current?.(index);
  };
  const onIndexRef = useRef(onIndex); onIndexRef.current = onIndex;
  const onSwipedRef = useRef(onSwiped); onSwipedRef.current = onSwiped;
  const settle = (el: HTMLDivElement, target = Math.round(el.scrollTop / el.clientHeight) * el.clientHeight) => {
    stop();
    const from = el.scrollTop;
    const to = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, target));
    // Where it will rest is decided here (a finger let go, a jump made in code): the clip being left stops now.
    if (el.clientHeight) headFor(headed.current = Math.round(to / el.clientHeight), userMoved.current);
    // (Reduce Motion: the app's own answer, lib/useReducedMotion, since Oct 5 the same motion for everyone; not the browser's.)
    if (reduceMotionNow()) { el.scrollTop = to; el.style.scrollSnapType = 'y mandatory'; commit(el); return; }
    const started = performance.now();
    const desktop = isDesktopBrowser();
    const duration = desktop ? 350 : 290;
    const frame = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      // A short, slow glide grows into the snap, then eases into its landing.
      const eased = desktop
        ? 0.18 * t + 0.82 * (t * t * t * (10 - 15 * t + 6 * t * t))
        : 1 - Math.pow(1 - t, 2.5);
      el.scrollTop = from + (to - from) * eased;
      shareLook(el);
      if (t < 1) animation.current = requestAnimationFrame(frame);
      // Landed: now the page it came to is the active one.
      else { gliding.current = false; el.style.scrollSnapType = 'y mandatory'; commit(el); }
    };
    gliding.current = true;
    animation.current = requestAnimationFrame(frame);
  };
  useEffect(() => () => stop(), []);

  // Restore the caller's position once the children have laid out. Runs on
  // mount only: later index changes are the user scrolling, not a restore.
  const restored = useRef(false);
  // The page last reported as active (see commit).
  const reported = useRef(initialIndex);
  useEffect(() => {
    const el = pager.current;
    if (restored.current || !el || !initialIndex || !el.clientHeight) return;
    restored.current = true;
    el.scrollTop = initialIndex * el.clientHeight;
  }, [initialIndex, children.length]);

  useEffect(() => {
    const el = pager.current;
    if (!el) return;
    // On a computer, one wheel or trackpad gesture moves exactly one clip, as TikTok's web player does
    // (Nov 27): left to the browser, a mouse wheel's notch (100 px) or a short trackpad swipe snapped
    // straight back to the clip it started on, so a laptop visitor could never get past the first one.
    // The gesture is added up until it says which way (30 px), the feed glides one page that way, and
    // the rest of the gesture (a trackpad's momentum) is spent until it has been quiet for 200 ms.
    let wheelSum = 0;
    let wheelSpent = false;
    let wheelQuiet: ReturnType<typeof setTimeout> | null = null;
    const page = () => Math.round(el.scrollTop / Math.max(1, el.clientHeight));
    const goTo = (index: number) => {
      const last = Math.max(0, Math.round(el.scrollHeight / Math.max(1, el.clientHeight)) - 1);
      const to = Math.max(0, Math.min(last, index));
      drag.current = null;
      userMoved.current = true;
      rowDrag.current = NO_DRAG;
      el.style.scrollSnapType = 'none';
      settle(el, to * el.clientHeight);
    };
    // Something inside a page that scrolls itself (opened words, a list) keeps the wheel while it can.
    const innerScrolls = (from: EventTarget | null, dy: number) => {
      let node = from instanceof HTMLElement ? from : null;
      while (node && node !== el) {
        const oy = getComputedStyle(node).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 1
          && (dy > 0 ? node.scrollTop + node.clientHeight < node.scrollHeight - 1 : node.scrollTop > 1)) return true;
        node = node.parentElement;
      }
      return false;
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.5) return;
      if (drag.current?.active || innerScrolls(event.target, event.deltaY)) return;
      // Pulling down on the first page is the pull-to-refresh (pullWheel, below).
      if (el.scrollTop <= 0 && (event.deltaY < 0 || gap.value > 0)) return;
      event.preventDefault();
      if (wheelQuiet) clearTimeout(wheelQuiet);
      wheelQuiet = setTimeout(() => { wheelSum = 0; wheelSpent = false; }, 200);
      if (wheelSpent) return;
      wheelSum += event.deltaMode === 1 ? event.deltaY * 40 : event.deltaMode === 2 ? event.deltaY * el.clientHeight : event.deltaY;
      if (Math.abs(wheelSum) < 30) return;
      wheelSpent = true;
      const dir = wheelSum > 0 ? 1 : -1;
      wheelSum = 0;
      goTo(page() + dir);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    // The arrow keys, Page Up/Down, Home/End and Space move it a clip at a time too (from the feed or anything in it
    // that has focus; Space only from the feed itself, so it still presses a focused button).
    const keyFrom = (event: KeyboardEvent, target: HTMLElement | null) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (target && target !== el && target.closest('input,textarea,select,[contenteditable="true"]')) return;
      const step = event.key === 'ArrowDown' || event.key === 'PageDown' || (event.key === ' ' && target === el && !event.shiftKey) ? 1
        : event.key === 'ArrowUp' || event.key === 'PageUp' || (event.key === ' ' && target === el && event.shiftKey) ? -1 : 0;
      if (step) { event.preventDefault(); if (!gliding.current) goTo(page() + step); return; }
      if (event.key === 'Home') { event.preventDefault(); goTo(0); }
      else if (event.key === 'End') { event.preventDefault(); goTo(Number.MAX_SAFE_INTEGER); }
    };
    const key = (event: KeyboardEvent) => keyFrom(event, event.target as HTMLElement | null);
    el.addEventListener('keydown', key);
    // With the focus elsewhere (nothing, or a tab button just clicked), the keys reach the feed that is on top in
    // the middle of the window, unless a text box or slider has them. Never focused for that: a ring round the
    // whole feed would show.
    const looseKey = (event: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      if (event.defaultPrevented || (active && active !== document.body && (el.contains(active) || active.closest('input,textarea,select,[contenteditable="true"],[role="slider"]')))) return;
      // Space presses a focused button; it pages only with nothing focused.
      if (event.key === ' ' && active && active !== document.body) return;
      const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      if (!hit || !el.contains(hit)) return;
      keyFrom(event, el);
    };
    window.addEventListener('keydown', looseKey);
    // Pull-to-refresh on the first page, by finger or wheel. The finger's
    // travel goes through the same give the phone has, so the feed moves about
    // half as far at first and less after; the line ticks once on the way
    // past, and only letting go past it fetches.
    let finger = 0;
    let armed = false;
    let idle: ReturnType<typeof setTimeout> | null = null;
    let touchStart: number | null = null;
    const follow = (amount: number) => {
      finger = Math.max(0, amount);
      gap.value = rubberBand(finger, el.clientHeight);
      if (!armed && gap.value >= WEB_HOME_PULL_LINE) { armed = true; disc.arm(); haptics.tap(); }
      else if (armed && gap.value < WEB_HOME_PULL_LINE - PULL_DISARM) { armed = false; disc.disarm(); }
    };
    // Picks the feed up wherever it is, even part way back.
    const pickUp = () => { cancelAnimation(gap); finger = fingerFor(gap.value, el.clientHeight); if (!refreshingRef.current) disc.rest(); };
    const letGo = () => {
      if (idle) { clearTimeout(idle); idle = null; }
      if (armed) {
        armed = false;
        disc.start();
        gap.value = withSpring(PULL_GAP, PULL_RETURN);
        void fireRefresh();
      } else if (gap.value > 0) gap.value = withSpring(0, PULL_RETURN);
      finger = 0;
    };
    const pullWheel = (e: WheelEvent) => {
      if (!refreshRef.current || refreshingRef.current) return;
      if (el.scrollTop > 0 || (e.deltaY >= 0 && finger <= 0)) return;
      if (finger <= 0 && gap.value > 0) pickUp();
      follow(finger - e.deltaY);
      if (idle) clearTimeout(idle);
      idle = setTimeout(letGo, 220);
    };
    const touchS = (e: TouchEvent) => {
      touchStart = el.scrollTop <= 0 && refreshRef.current && !refreshingRef.current ? e.touches[0].clientY : null;
      if (touchStart !== null) { pickUp(); touchStart -= finger; }
    };
    const touchM = (e: TouchEvent) => { if (touchStart === null) return; follow(e.touches[0].clientY - touchStart); };
    const touchE = () => { if (touchStart === null) return; touchStart = null; letGo(); };
    el.addEventListener('wheel', pullWheel, { passive: true });
    el.addEventListener('touchstart', touchS, { passive: true });
    el.addEventListener('touchmove', touchM, { passive: true });
    el.addEventListener('touchend', touchE);
    el.addEventListener('touchcancel', touchE);
    return () => { stop(); if (idle) clearTimeout(idle); if (wheelQuiet) clearTimeout(wheelQuiet); el.removeEventListener('wheel', wheel); el.removeEventListener('keydown', key); window.removeEventListener('keydown', looseKey); el.removeEventListener('wheel', pullWheel); el.removeEventListener('touchstart', touchS); el.removeEventListener('touchmove', touchM); el.removeEventListener('touchend', touchE); el.removeEventListener('touchcancel', touchE); };
  }, [children.length]);

  return <PageLeavingContext.Provider value={leaving}><div style={{ position: 'relative', height: '100%', width: '100%' }}>
    {/* Behind the feed, in the gap the pull opens: the greeting and the disc, riding in its middle. */}
    {onRefresh && pullAlign === 'left' ? (
      // In the Feed's corner, level with its words (Oct 4): the ring draws round the logo.
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: pullTop, left: 14, width: CORNER_RING, height: CORNER_RING, alignItems: 'center', justifyContent: 'center', zIndex: 0 }, cornerStyle]}>
        {pullHeader}
        <View style={StyleSheet.absoluteFill}><PullDisc gap={gap} disc={disc} line={WEB_HOME_PULL_LINE} size={CORNER_RING} /></View>
      </Animated.View>
    ) : onRefresh ? (
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: pullTop, left: 0, right: 0, height: PULL_DISC, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, zIndex: 0 }, rowStyle]}>
        {pullHeader}
        <PullDisc gap={gap} disc={disc} line={WEB_HOME_PULL_LINE} />
      </Animated.View>
    ) : null}
  <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', zIndex: 1 }, sheetStyle]}>
  <div ref={pager} tabIndex={0} role="region" aria-label="Clips feed"
    onPointerDown={event=>{
      if(event.button!==0 || !event.isPrimary || (event.target as HTMLElement).closest('input,textarea,select')) return;
      const landing=gliding.current?headed.current:null;
      stop();
      suppressClick.current=false;
      hint.down(event.clientY);
      drag.current={x:event.clientX,y:event.clientY,top:event.currentTarget.scrollTop,active:false,target:event.target as HTMLElement,lastY:event.clientY,lastTime:performance.now(),velocity:0,landing};
    }}
    onPointerMove={event=>{
      const point=drag.current;
      if(!point)return;
      hint.move(event.clientY);
      const dy=event.clientY-point.y;
      if(!point.active){
        if(Math.abs(event.clientX-point.x)>Math.abs(dy)+10){drag.current=null;landAfterAll(event.currentTarget,point.landing);return;}
        if(Math.abs(dy)<10)return;
        let target:HTMLElement|null=point.target;
        while(target && target!==event.currentTarget){
          if(['auto','scroll'].includes(getComputedStyle(target).overflowY) && target.scrollHeight>target.clientHeight+1 && (dy<0 ? target.scrollTop+target.clientHeight<target.scrollHeight-1 : target.scrollTop>1)){
            point.scroll=target;point.scrollTop=target.scrollTop;break;
          }
          target=target.parentElement;
        }
        point.active=true;
        if(!point.scroll){userMoved.current=true;if(rowRef.current&&event.currentTarget.clientHeight)rowDrag.current=dragFrom(rowRef.current,Math.round(point.top/event.currentTarget.clientHeight));}
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.style.scrollSnapType='none';
      }
      event.preventDefault();
      const now=performance.now();
      point.velocity=(point.lastY-event.clientY)/Math.max(1,now-point.lastTime);
      point.lastY=event.clientY;point.lastTime=now;
      if(point.scroll)point.scroll.scrollTop=(point.scrollTop ?? 0)-dy;
      else{event.currentTarget.scrollTop=point.top-Math.max(-event.currentTarget.clientHeight,Math.min(event.currentTarget.clientHeight,dy));shareLook(event.currentTarget);}
    }}
    onPointerUp={event=>{
      hint.up();
      const point=drag.current;drag.current=null;
      if(!point?.active){landAfterAll(event.currentTarget,point?.landing);return;}
      suppressClick.current=true;
      if(point.scroll){landAfterAll(event.currentTarget,point.landing);return;}
      const el=event.currentTarget;
      const distance = point.y - event.clientY;
      const speed = performance.now()-point.lastTime < 100 ? point.velocity : 0;
      const step = pagerStep(distance, speed, el.clientHeight);
      if(rowDrag.current.page>=0)rowDrag.current={...rowDrag.current,net:distance,lifted:true};
      settle(el, (Math.round(point.top / el.clientHeight) + step) * el.clientHeight);
    }}
    onPointerCancel={event=>{
      hint.up();
      const point=drag.current;drag.current=null;
      if(point?.active && !point.scroll)settle(event.currentTarget,point.top);
      else landAfterAll(event.currentTarget,point?.landing);
    }}
    onClickCapture={event=>{if(suppressClick.current){event.preventDefault();event.stopPropagation();suppressClick.current=false;}}}
    onScroll={e => {
      const el = e.currentTarget;
      if (!el.clientHeight) return;
      shareLook(el);
      // The bar follows the scroll: down tucks it, up lifts it — as on the other tabs.
      const frac = el.scrollTop / el.clientHeight;
      const resized = lastHeight.current !== 0 && lastHeight.current !== el.clientHeight;
      lastHeight.current = el.clientHeight;
      if (lastFrac.current >= 0 && !resized) {
        const dy = (frac - lastFrac.current) * el.clientHeight;
        // One glide per swipe and direction, as on the phone (see glideBar).
        const dir = Math.abs(dy) > 0.3 ? (dy > 0 ? 1 : -1) : 0;
        if (dir !== 0 && dir !== barDir.current) { barDir.current = dir; glideBar(dir > 0); }
        // The Feed's top row moves with the feed: forward takes it out, back brings it in (a jump of half a page at once is code, not a finger).
        if (rowRef.current && Math.abs(dy) < el.clientHeight / 2) followRow(rowRef.current, dy, el.scrollTop, el.clientHeight, rowDrag.current);
      }
      lastFrac.current = frac;
      // Quiet for a beat after the last movement means the page has landed
      // (a wheel, a trackpad or the keys, where the browser does the snap).
      // A finger held still part way, or a glide still going, has not.
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => {
        settleTimer.current = null;
        if (drag.current?.active || gliding.current) return;
        barDir.current = 0;
        commit(el);
        // At rest the row is all the way in or out, and always in on the first page; back on
        // the page a finger started from, it is as it was then (or in, if the finger pulled back).
        const page = Math.round(el.scrollTop / el.clientHeight);
        const back = rowDrag.current.page >= 0 && rowDrag.current.page === page ? rowDrag.current : null;
        rowDrag.current = NO_DRAG;
        settleRow(rowRef.current, page === 0, back);
        onSettled?.(Math.round(el.scrollTop / Math.max(1, el.clientHeight)));
      }, 160);
    }}
    style={{ height: '100%', width: '100%', overflowY: 'auto', scrollSnapType: 'y mandatory', touchAction:'none', userSelect:'none',
      overscrollBehaviorY: 'contain', scrollbarWidth: 'thin', scrollbarColor: `${colors.borderStrong} ${colors.bgElevated}` }}>
    {/* Under each page's own key, not its place: a page a refresh moves keeps its buffered video. */}
    {children.map((child, index) => <div key={pageKey(child, index)} style={{ display: 'flex', flexDirection: 'column',
      height: '100%', width: '100%', scrollSnapAlign: 'start', scrollSnapStop: 'always',
      position: 'relative', overflow: 'hidden' }}><PageKeyContext.Provider value={pageKey(child, index)}>{child}</PageKeyContext.Provider></div>)}
  </div>
  </Animated.View>
  </div></PageLeavingContext.Provider>;
});
