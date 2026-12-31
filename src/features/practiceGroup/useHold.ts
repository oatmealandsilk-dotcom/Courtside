import { useEffect, useRef, useState } from 'react';
import { Platform, type ViewStyle } from 'react-native';
import { Easing, ReduceMotion, cancelAnimation, useSharedValue, withTiming } from 'react-native-reanimated';

import * as haptics from '@/lib/haptics';
import { finishMs } from './PromiseMark';

/** How long it is held: a second for one day, up to 2.8 for seven. The auto-tester holds longer than this. */
const holdMs = (days: number) => 700 + days * 300;
/** How long "Promise made" stays before the page moves on: its finish, and a moment to read it. */
const doneMs = (days: number) => Math.max(1600, finishMs(days) + 700);

/**
 * The holding itself, whatever is drawn for it (HoldToPromise on your group's page, the whole screen in the groups
 * welcome): `fill` goes 0 to 1 as a finger stays down, `count` is the days filled so far, and letting go early empties it.
 */
export function useHold({ days, onPromise, onFinished }: {
  days: number;
  /** Saves it; false when it didn't (it has said why), and the circle empties. */
  onPromise: () => Promise<boolean>;
  /** A moment after it is made. */
  onFinished: () => void;
}) {
  const [state, setState] = useState<'idle' | 'holding' | 'saving' | 'made'>('idle');
  // The days filled so far, counted out in the circle.
  const [count, setCount] = useState(0);
  const [burst, setBurst] = useState(0);
  const [short, setShort] = useState(false);
  const fill = useSharedValue(0);
  const press = useSharedValue(1);
  const timers = useRef<{ full?: ReturnType<typeof setTimeout>; steps?: ReturnType<typeof setTimeout>[]; end?: ReturnType<typeof setTimeout> }>({});
  const busy = useRef(false);
  // Refs, not state: a quick tap lifts before the page has drawn again.
  const holding = useRef(false);
  const downAt = useRef(0);
  const alive = useRef(true);
  const stop = () => { clearTimeout(timers.current.full); timers.current.steps?.forEach(clearTimeout); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); clearTimeout(timers.current.end); }; }, []);

  const empty = () => { setCount(0); cancelAnimation(fill); fill.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.quad) }); };
  const make = async () => {
    if (busy.current) return;
    busy.current = true;
    holding.current = false;
    stop();
    setState('saving');
    fill.value = withTiming(1, { duration: 120 });
    setCount(days);
    const ok = await onPromise();
    if (!alive.current) return;
    if (!ok) { busy.current = false; setState('idle'); empty(); return; }
    haptics.promised(days);
    setState('made');
    setBurst((n) => n + 1);
    press.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) });
    timers.current.end = setTimeout(onFinished, doneMs(days));
  };
  const down = () => {
    if (busy.current) return;
    stop();
    const ms = holdMs(days);
    haptics.tap();
    holding.current = true;
    downAt.current = Date.now();
    setState('holding');
    setCount(0);
    press.value = withTiming(0.95, { duration: 160 });
    fill.value = withTiming(1, { duration: ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    // The last day is the finish itself.
    timers.current.steps = Array.from({ length: days - 1 }, (_, i) => setTimeout(() => { setCount(i + 1); haptics.promiseDay(i + 1); }, (ms * (i + 1)) / days));
    timers.current.full = setTimeout(() => { void make(); }, ms);
  };
  const up = () => {
    if (!busy.current) press.value = withTiming(1, { duration: 160 });
    if (busy.current || !holding.current) return;
    holding.current = false;
    stop();
    setState('idle');
    setShort(true);
    empty();
  };

  const handlers = {
    onPressIn: down,
    onPressOut: up,
    // A browser's screen reader sends a press with no finger down first: that is its double tap.
    onPress: () => { if (Date.now() - downAt.current > holdMs(days)) void make(); },
    // A long press of its own, so a phone's browser never takes the hold for one of its own.
    onLongPress: () => undefined,
    ...(Platform.OS === 'web' ? { onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() } : null),
  };
  return { state, count, burst, short, fill, press, make, handlers };
}

/** The browser's own answers to a held finger (selecting words, the callout, a scroll that ends the hold) stay out of it. */
export const WEB_HOLD = Platform.OS === 'web' ? ({ userSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none', cursor: 'pointer' } as unknown as ViewStyle) : undefined;
