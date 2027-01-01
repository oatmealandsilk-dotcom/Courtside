import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { foldOpened } from '@/lib/keyboardScroll';
import { useReducedMotion } from '@/lib/useReducedMotion';

/** The app's ease-out for things settling into place (the same curve as Collapse). */
const CURVE = Easing.bezier(0.22, 0.61, 0.36, 1);
/** Far taller than anything a fold holds: "no limit" while it is at rest. */
const NO_LIMIT = 100000;
/**
 * `bloom`: the room opens and shuts on springs with no bounce (an iPhone's own list rows), so what is under it glides
 * and settles rather than stopping on a curve. Perceptual lengths (the spring runs half as long again, its tail too small
 * to see): shutting quicker than opening.
 */
const BLOOM_OPEN = { duration: 360, dampingRatio: 1 } as const;
const BLOOM_SHUT = { duration: 300, dampingRatio: 1 } as const;
/** `bloom`: the card shows only once its room is this far open (and is gone before it is this far shut). */
const BLOOM_FROM = 0.4;
/** `bloom`: the card grows from this size as it comes in. */
const BLOOM_SCALE = 0.965;

/**
 * Folds that move as one (Schedule a hit's lines, Dec 28). An opening can only start once its contents are built and
 * measured, a frame or more after a close that began with the same tap has set off, so on its own the page shrinks and
 * then grows back. Folds given the same `together` wait for each other: all that changed in one tap start in the same
 * frame, once the last of them has its height.
 */
export type FoldTogether = {
  /** Starts with the others; `ready` false: still to be measured (call `ready` then). */
  join: (who: object, ready: boolean, start: () => void) => void;
  ready: (who: object) => void;
  leave: (who: object) => void;
};
/** The longest any fold waits for the others to be measured, should one never be. */
const TOGETHER_WAIT = 250;
/** The longest an opening waits for its contents' height, should it never come: it then opens without it. */
const MEASURE_WAIT = 600;

/**
 * How far open a fold is and how tall what it holds, for something else on the page that moves with it in the very same
 * frame (Schedule a hit's court gives a line exactly the room it takes, HitCourt's useCourtRoom). Now it takes
 * `progress * max(0, height)`.
 */
export type FoldTrack = { progress: SharedValue<number>; height: SharedValue<number> };
export function useFoldTrack(): FoldTrack {
  const progress = useSharedValue(0);
  const height = useSharedValue(-1);
  return useMemo(() => ({ progress, height }), [progress, height]);
}

export function useFoldTogether(): FoldTogether {
  const [group] = useState<FoldTogether>(() => {
    const starts = new Map<object, () => void>();
    const waiting = new Set<object>();
    let late: ReturnType<typeof setTimeout> | null = null;
    const go = () => {
      if (late) clearTimeout(late);
      late = null;
      waiting.clear();
      const all = [...starts.values()];
      starts.clear();
      all.forEach((start) => start());
    };
    const goIfAll = () => { if (starts.size && !waiting.size) go(); };
    return {
      join: (who, ready, start) => {
        starts.set(who, start);
        if (ready) waiting.delete(who);
        else waiting.add(who);
        if (!late) late = setTimeout(go, TOGETHER_WAIT);
        // After every fold of this draw has joined.
        queueMicrotask(goIfAll);
      },
      ready: (who) => { waiting.delete(who); goIfAll(); },
      leave: (who) => { starts.delete(who); waiting.delete(who); goIfAll(); },
    };
  });
  return group;
}

/**
 * Something that comes and goes inside a page (a reply box, a folded reply,
 * more cards under "Further away"), opening and closing with a real height
 * change and a fade, so everything under it glides instead of jumping
 * (Oct 22 sweep: "nothing pops/frames in or out").
 *
 * Its contents are built only while open (and while closing), in the page's
 * own flow: at rest it is an ordinary box, so a reply box that grows as you
 * type, or a list that changes, simply grows. Only an open or a close moves.
 * While it opens, its contents are lifted out of the flow (laid out at their
 * own height on top of the box) and the box itself unfolds to that height, so
 * they are measured whole and the box grows from its first frame (Nov 28: on an
 * iPhone, contents built inside a box with no height were laid out at none, so
 * an opening measured 0, stayed shut for its whole unfold and then jumped open).
 * Once open they go back into the flow at the same height: nothing moves.
 * Already open when first drawn: simply there, no animation (a page opens
 * exactly as before). `appear` makes even the first showing unfold (a row
 * added after the page was drawn).
 *
 * `gap`: the parent's flex gap, when it has one. A closed fold takes its gap
 * with it as it shuts, so nothing jumps by that gap at the end, and one with
 * nothing in it takes no gap at all.
 *
 * Never put it round anything glass: it fades its contents (Oct 17 rule).
 * With Reduce Motion on, a plain fade.
 *
 * `bloom` (a card that comes and goes on its own, Community's "Add a photo to…"; Dec 19, owner: "the animation has to
 * be very very good"): never uncovered top-down by a clip. Its room opens on a spring with no bounce and the card sits
 * in the middle of it, coming in (a fade and a slight grow) only once the room is well open, and going while the room
 * is still more than half there: so it never shows cut, never lies over its neighbours, and the parts under it glide.
 * Shutting, it keeps its own height (lifted, as an opening is). With Reduce Motion on, a plain fade.
 */
export function Fold({ open, children, appear = false, gap = 0, room = 0, duration = 240, closeDuration, together, track, bloom = false, style, onClosed }: {
  open: boolean;
  children: React.ReactNode;
  appear?: boolean;
  bloom?: boolean;
  gap?: number;
  /**
   * Room kept above and below the contents inside the fold (a card's soft shadow: Collapse's `unclip`),
   * given back with negative margins in step with the fold, so a shut fold takes no space at all.
   * The contents must bring the room themselves (padding). Different above and below: `{ top, bottom }`
   * (the thread's end reply box, drawn over the room the page keeps around it).
   */
  room?: number | { top: number; bottom: number };
  duration?: number;
  /** Folding shut, when it must keep step with another one opening (Schedule a hit's lines); else a little quicker than opening. */
  closeDuration?: number;
  /** Starts in the same frame as the other folds given this (useFoldTogether). */
  together?: FoldTogether;
  /** Its progress and height, kept where something else can read them (useFoldTrack). One fold each, shut when first drawn. */
  track?: FoldTrack;
  style?: StyleProp<ViewStyle>;
  /** Called once it has folded shut and taken its contents down. */
  onClosed?: () => void;
}) {
  const still = useReducedMotion();
  const roomTop = typeof room === 'number' ? room : room.top;
  const roomBottom = typeof room === 'number' ? room : room.bottom;
  const animateFirst = appear && open;
  const [mounted, setMounted] = useState(open);
  // The first draw of an opening: its contents are built in this very draw (so a parent can reach
  // them straight away), held at no height until the unfold takes over.
  const opening = open && !mounted;
  // Clipped only while it moves: at rest, shadows on cards inside it (a hit card's lift) show whole.
  const [busy, setBusy] = useState(animateFirst);
  // An opening's contents are out of the page's flow until it has unfolded (LIFTED): an iPhone lays out
  // contents in the flow of a box with no height at no height, so they could not be measured; lifted,
  // they keep their own height whatever the box's, and the box takes its height from the fold (`lift`).
  const [lifted, setLifted] = useState(animateFirst);
  const liftedNow = opening || lifted;
  // 1 while it opens or closes: its height follows the fold; 0 at rest: its own height.
  const moving = useSharedValue(animateFirst ? 1 : 0);
  const ownProgress = useSharedValue(open && !animateFirst ? 1 : 0);
  const progress = track?.progress ?? ownProgress;
  // Its contents' own height; -1 until first measured.
  const ownHeight = useSharedValue(-1);
  const height = track?.height ?? ownHeight;
  // 1 while its contents are lifted: the box is exactly as tall as the fold (they no longer give it height).
  const lift = useSharedValue(animateFirst ? 1 : 0);
  // Opening, built but not yet measured: the unfold starts on the first measure.
  const waiting = useRef(animateFirst);
  const first = useRef(true);
  // The same height as `height`, to read here; -1 until first measured.
  const lastHeight = useRef(-1);
  const closedRef = useRef(onClosed);
  closedRef.current = onClosed;
  const openRef = useRef(open);
  openRef.current = open;
  // Whether a measure of the contents can be trusted (read in onLayout): lifted, or at rest. In the flow
  // while it moves, the box squeezes them (to nothing at the end of a close), and that is not their height.
  const measurable = useRef(true);
  measurable.current = liftedNow || !busy;

  const settle = useCallback((opened: boolean) => {
    // A close that landed just as it was opened again: the open now under way settles it instead.
    if (!opened && openRef.current) return;
    setBusy(false);
    // Open: its contents go back into the flow (the box keeps their height until they are: see `lift`).
    setLifted(false);
    if (!opened) { setMounted(false); closedRef.current?.(); return; }
    // Now at its full height in the page: a box being typed in, in it or under it, is kept clear of the keyboard.
    if (Platform.OS !== 'web') foldOpened();
  }, []);
  const run = useCallback((to: 0 | 1) => {
    setBusy(true);
    moving.value = 1;
    if (bloom && !still) {
      // Shutting, the card is lifted out of the flow as an opening's is, so it keeps its own height (in a box getting
      // shorter, an iPhone lays it out shorter: its words drop to one line, cut).
      if (to === 0) {
        lift.value = 1;
        setLifted(true);
      }
      progress.value = withSpring(to, to ? BLOOM_OPEN : BLOOM_SHUT, (done) => {
        if (!done) return;
        if (to === 1) moving.value = 0;
        runOnJS(settle)(to === 1);
      });
      return;
    }
    const ms = still ? 160 : to ? duration : closeDuration ?? Math.max(140, duration - 50);
    progress.value = withTiming(to, { duration: ms, easing: CURVE }, (done) => {
      if (!done) return;
      // Open: back to its own height. Shut: it stays at none until it is taken down.
      if (to === 1) moving.value = 0;
      runOnJS(settle)(to === 1);
    });
  }, [bloom, closeDuration, duration, lift, moving, progress, settle, still]);

  // Who it is among the folds it moves with; taken down, it holds none of them up.
  const [who] = useState(() => ({}));
  useEffect(() => () => together?.leave(who), [together, who]);

  // Whether the draw before this one had its contents up (set after the opening below has looked at it).
  const up = useRef(open);
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(late.current), []);
  // Before the screen is drawn, so the opening's first frame is already at no height.
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    if (open) {
      // Opened again as it folded shut: it unfolds from where it is (or still waits for its height).
      if (mounted) { if (!waiting.current) { together?.leave(who); run(1); } return; }
      // Built now, lifted, in a box at no height; the unfold starts once their height is known (onLayout).
      progress.value = 0;
      moving.value = 1;
      lift.value = 1;
      waiting.current = true;
      setBusy(true);
      setLifted(true);
      setMounted(true);
      const start = () => { if (waiting.current) { waiting.current = false; run(1); } };
      // Its close had only just landed, and it was opened again before the draw that takes its contents down: they never
      // left, at the same size, so nothing measures them again. It waited for that for good, shut (a reply refused at
      // once came back into a box nobody could see, sweep Dec 30). Their height is known: it unfolds straight away.
      const kept = up.current && lastHeight.current >= 0;
      if (together) together.join(who, kept, start);
      else if (kept) start();
      else {
        clearTimeout(late.current);
        late.current = setTimeout(start, MEASURE_WAIT);
      }
    } else if (mounted) {
      if (waiting.current) { waiting.current = false; together?.leave(who); settle(false); return; }
      if (together) together.join(who, true, () => { if (!openRef.current) run(0); });
      else run(0);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { up.current = open || mounted; });

  // Its contents back in the flow (drawn): only now does the box stop following the fold, so it never
  // has a frame with neither their height nor the fold's.
  useLayoutEffect(() => {
    if (!lifted) lift.value = 0;
  }, [lifted, lift]);

  const onLayout = useCallback((e: { nativeEvent: { layout: { width: number; height: number } } }) => {
    if (!measurable.current) return;
    // A browser's page out of sight (another page open over it, display: none) measures everything at 0 by 0: that
    // is not the fold emptying, so it keeps its height and its gap, and the page comes back exactly as it was left.
    // (A fold that is really empty still has its width.)
    if (Platform.OS === 'web' && e.nativeEvent.layout.width === 0 && e.nativeEvent.layout.height === 0) return;
    lastHeight.current = e.nativeEvent.layout.height;
    height.value = e.nativeEvent.layout.height;
    if (!waiting.current) return;
    if (together && !animateFirst) { together.ready(who); return; }
    waiting.current = false;
    run(1);
  }, [animateFirst, height, run, together, who]);

  const animated = useAnimatedStyle(() => {
    // (Held to 0 and 1: a browser's first frame can be from just before the move began, and steps it the wrong way.)
    const p = opening ? 0 : Math.min(1, Math.max(0, progress.value));
    // Shutting, it takes its gap with it; empty (nothing to show), it takes none at all.
    const top = (!gap ? 0 : height.value === 0 ? -gap : -gap * (1 - p)) - roomTop * p;
    const full = Math.max(0, height.value);
    const lifting = lift.value === 1;
    const look = {
      // (`bloom`: the card itself fades, inside: bloomLook.)
      opacity: bloom && !still ? 1 : p,
      // With Reduce Motion on, only the fade: the height changes at once.
      maxHeight: (opening || moving.value || lifting) && !still ? full * p : NO_LIMIT,
      // Its contents lifted, they give it no height: it is as tall as the fold says.
      minHeight: lifting ? (still ? full : full * p) : 0,
      marginTop: top,
    };
    return roomBottom ? { ...look, marginBottom: -roomBottom * p } : look;
  }, [opening, still, gap, roomTop, roomBottom, bloom]);
  // `bloom`: the card in the middle of its room as the room opens or shuts (half what the room still lacks, up), seen
  // only once the room is BLOOM_FROM open, growing to its size as it comes in.
  const bloomLook = useAnimatedStyle(() => {
    if (!bloom || still) return {};
    const p = opening ? 0 : progress.value;
    const seen = Math.min(1, Math.max(0, (p - BLOOM_FROM) / (1 - BLOOM_FROM)));
    return {
      opacity: seen,
      transform: [{ translateY: (-(1 - p) * Math.max(0, height.value)) / 2 }, { scale: BLOOM_SCALE + (1 - BLOOM_SCALE) * seen }],
    };
  }, [bloom, still, opening]);

  // What it showed while open, kept as it folds shut (the list that emptied, the box that was cancelled).
  const lastShown = useRef(children);
  if (open) lastShown.current = children;
  if (!mounted && !open) return null;
  // Open and still, on a phone: its open look is said by a plain style as well, so a phone that drops
  // the settled animation values (Reanimated keeps the first frame's: shut and clear) can never fold
  // an open box away on a later re-render. Kept while it folds shut (the close's own values win over it
  // as they run), so the draw that starts a close never shows the first frame's look for a moment.
  const resting = Platform.OS !== 'web' && mounted && !opening && (open ? !busy : true);
  const restTop = (gap && lastHeight.current === 0 ? -gap : 0) - roomTop;
  // (`bloom` is never clipped: the card is only seen once its room is well open, and then lies within it and the gaps.)
  const clipped = (busy || opening) && !(bloom && !still);
  return (
    <Animated.View
      style={[clipped && { overflow: 'hidden' }, style, animated, resting && (roomBottom ? { opacity: 1, maxHeight: NO_LIMIT, minHeight: 0, marginTop: restTop, marginBottom: -roomBottom } : { opacity: 1, maxHeight: NO_LIMIT, minHeight: 0, marginTop: restTop })]}
      pointerEvents={open ? 'box-none' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
    >
      {bloom ? (
        <Animated.View pointerEvents="box-none" onLayout={onLayout} collapsable={false} style={[liftedNow ? LIFTED : undefined, bloomLook, resting && open && !busy && BLOOM_REST]}>{open ? children : lastShown.current}</Animated.View>
      ) : (
        <View pointerEvents="box-none" onLayout={onLayout} collapsable={false} style={liftedNow ? LIFTED : undefined}>{open ? children : lastShown.current}</View>
      )}
    </Animated.View>
  );
}

/** `bloom`, open and still on a phone: its card's open look said plainly as well (as the box's `resting`). */
const BLOOM_REST: ViewStyle = { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };

/** An opening's contents, out of the flow at their own height and the box's width, on top of the box. */
const LIFTED: ViewStyle = { position: 'absolute', top: 0, left: 0, right: 0 };

/**
 * A list whose rows fold in when they are added and fold out when they go
 * (a hit called off, a recent search removed), so the rows under them glide
 * up rather than jumping. The rows there when the list is first drawn are
 * simply there. A row that goes is kept, folding shut, where it was.
 */
export function FoldList<T>({ items, keyOf, render, gap = 0, duration, empty = null }: {
  items: readonly T[];
  keyOf: (item: T) => string;
  render: (item: T, index: number) => React.ReactNode;
  gap?: number;
  duration?: number;
  /** Shown once the last row has folded away (or straight off, for a list that starts with none): "Nobody blocked". */
  empty?: React.ReactNode;
}) {
  const [leaving, setLeaving] = useState<Map<string, { item: T; at: number }>>(() => new Map());
  // The rows the last drawn list had, in order (kept after each draw, never during one).
  const shown = useRef<{ key: string; item: T }[]>([]);
  const drawn = useRef(false);
  const now = items.map((item) => ({ key: keyOf(item), item }));
  const nowKeys = new Set(now.map((x) => x.key));
  // Rows shown last time and gone now, plus those already folding shut: kept where they were.
  const pending = new Map(leaving);
  shown.current.forEach((x, at) => { if (!nowKeys.has(x.key) && !pending.has(x.key)) pending.set(x.key, { item: x.item, at }); });
  const merged: { key: string; item: T; going: boolean }[] = now.map((x) => ({ ...x, going: false }));
  // (A row that came back while it was folding shut is simply a row again.)
  [...pending.entries()]
    .filter(([key]) => !nowKeys.has(key))
    .sort((a, b) => a[1].at - b[1].at)
    .forEach(([key, { item, at }]) => merged.splice(Math.min(at, merged.length), 0, { key, item, going: true }));
  const goingKey = merged.filter((x) => x.going).map((x) => x.key).join('|');
  useEffect(() => {
    // Only the rows really there: those folding shut are tracked by `leaving` until they are gone.
    shown.current = merged.flatMap(({ key, item, going }) => (going ? [] : [{ key, item }]));
    drawn.current = true;
  });
  useEffect(() => {
    setLeaving((m) => {
      const next = new Map<string, { item: T; at: number }>();
      merged.forEach((x, at) => { if (x.going) next.set(x.key, m.get(x.key) ?? { item: x.item, at }); });
      return next.size === m.size && [...next.keys()].every((k) => m.has(k)) ? m : next;
    });
  }, [goingKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const drop = useCallback((key: string) => setLeaving((m) => { if (!m.has(key)) return m; const next = new Map(m); next.delete(key); return next; }), []);
  if (!merged.length) return <>{empty}</>;
  return (
    <>
      {merged.map(({ key, item, going }, index) => (
        <Fold key={key} open={!going} appear={drawn.current} gap={gap} duration={duration} onClosed={() => drop(key)}>
          {render(item, index)}
        </Fold>
      ))}
    </>
  );
}

/**
 * A small menu that grows out of the button that opened it and shrinks back
 * into it (Discussions' Sort, Oct 22 sweep, item 12): a fade with a slight
 * scale from `origin`, quick both ways, instead of popping in and out. Kept
 * built while it closes. With Reduce Motion on, a plain fade.
 */
export function Pop({ open, children, style, origin = 'top right' }: {
  open: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  origin?: string;
}) {
  const still = useReducedMotion();
  const [mounted, setMounted] = useState(open);
  const progress = useSharedValue(0);
  // Open and still: see `resting` below.
  const [rested, setRested] = useState(false);
  const lastShown = useRef(children);
  if (open) lastShown.current = children;
  // Taken down once shut, and only then not at rest: the draw that starts a close keeps the plain open look.
  const gone = useCallback(() => { setMounted(false); setRested(false); }, []);
  useEffect(() => {
    if (open) {
      setMounted(true);
      progress.value = withTiming(1, { duration: 200, easing: CURVE }, (done) => { if (done) runOnJS(setRested)(true); });
    } else {
      progress.value = withTiming(0, { duration: 140, easing: Easing.in(Easing.quad) }, (done) => { if (done) runOnJS(gone)(); });
    }
  }, [open, progress, gone]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: still ? 1 : 0.92 + 0.08 * progress.value }, { translateY: still ? 0 : -4 * (1 - progress.value) }],
  }));
  if (!mounted && !open) return null;
  // Open and still, on a phone: its open look is said by a plain style as well (as Fold's), so a dropped
  // settled animation value can never leave an open menu invisible on a later re-render.
  // Kept through a close (the close's own values win over it as they run).
  const resting = Platform.OS !== 'web' && rested;
  return (
    <Animated.View style={[style, { transformOrigin: origin } as ViewStyle, animated, resting && POP_REST]} pointerEvents={open ? 'auto' : 'none'}>
      {open ? children : lastShown.current}
    </Animated.View>
  );
}

const POP_REST = { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] };
