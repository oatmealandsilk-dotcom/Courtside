import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Reanimated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { MentionRow } from '@/components/MentionSuggestions';
import type { MentionCandidate } from '@/features/mentions/useMentionCandidates';
import * as haptics from '@/lib/haptics';
import { useRevealOnFocus, type Measurable } from '@/lib/keyboardScroll';
import { colors, spacing, withAlpha } from '@/theme';
import { EASE_IN, EASE_OUT } from '@/theme/motion';

/**
 * The @ names on New post (owner, Dec 26: "@ here should drop down not go over"): they open under the words being
 * typed, on the page itself, and what is below moves down for them, so they cover neither the words nor the photo. The
 * page scrolls the line being typed up first, far enough for the list to fit above the keyboard; where there is less
 * room, the list is shorter and scrolls. It folds open, each name settling in just after the one above, and folds shut
 * once one is picked.
 */
const WEB = Platform.OS === 'web';
/** Four names and part of a fifth, so it is plain there are more. */
const TALLEST = 250;
/** Two names, however little room there is. */
const SHORTEST = 116;
const FADE = 36;
const OPEN_MS = 240;
const CLOSE_MS = 170;
const STAGGER_MS = 28;
/** The website: the air kept above the browser's own keyboard, or above the Post button along the foot without one. */
const WEB_AIR = 16;
const WEB_FOOT = 104;
const WEB_SCROLL_MS = 320;

export function MentionDrop({ candidates, typed, onPick, line }: {
  /** The names to offer; none folds the list shut. */
  candidates: MentionCandidate[];
  /** What has been typed after the @. */
  typed: string;
  onPick: (handle: string) => void;
  /** The words from the line being typed down to the end of the box: what stays in sight above the list. */
  line: Measurable;
}) {
  const ground = colors.bg;
  const open = candidates.length > 0;
  // The last names stay drawn while the list folds shut.
  const last = useRef({ candidates, typed });
  if (open) last.current = { candidates, typed };
  const shown = last.current;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const [natural, setNatural] = useState(0);
  const [room, setRoom] = useState(TALLEST);
  const cap = Math.max(SHORTEST, Math.min(TALLEST, room));
  const target = open ? Math.min(natural, cap) : 0;
  const height = useSharedValue(0);
  useEffect(() => {
    height.value = withTiming(target, { duration: open ? OPEN_MS : CLOSE_MS, easing: open ? EASE_OUT : EASE_IN });
    if (open) return undefined;
    const gone = setTimeout(() => { setMounted(false); setNatural(0); }, CLOSE_MS + 40);
    return () => clearTimeout(gone);
  }, [target, open, height]);
  const fold = useAnimatedStyle(() => ({ height: height.value }));

  // Once, as it opens: the line being typed is brought up and the room left under it is the list's.
  const reveal = useRevealOnFocus();
  useEffect(() => {
    if (!open) return;
    const ask = { want: () => TALLEST + spacing.sm, got: (left: number) => setRoom(left - spacing.sm) };
    if (WEB) webRoom(line, ask); else reveal(line, ask);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // In a browser, pressing a name would first take the caret out of the words (and with it the names): the press is
  // kept from moving the focus, so the name goes in and you write on. (A phone keeps the keyboard up itself.)
  const box = useRef<View>(null);
  useEffect(() => {
    const node = box.current as unknown as HTMLElement | null;
    if (!WEB || !mounted || !node?.addEventListener) return undefined;
    const keep = (e: Event) => e.preventDefault();
    node.addEventListener('mousedown', keep);
    return () => node.removeEventListener('mousedown', keep);
  }, [mounted]);

  if (!mounted) return null;
  return (
    // (Not to be tapped while it folds shut.) A little past the words' edges each side, for a pressed row's ground.
    <View ref={box} pointerEvents={open ? 'auto' : 'none'} style={{ marginHorizontal: -spacing.sm }}>
      <Reanimated.View style={[{ overflow: 'hidden' }, fold]}>
        <ScrollView
          style={{ height: Math.max(cap, 1), flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: spacing.sm, paddingTop: spacing.xs }}
          keyboardShouldPersistTaps="always"
          nestedScrollEnabled
          scrollEnabled={natural > cap}
          onContentSizeChange={(_w, h) => setNatural(Math.ceil(h))}
        >
          {shown.candidates.map((candidate, i) => (
            <Settle key={candidate.user.id} index={i}>
              <MentionRow flush candidate={candidate} typed={shown.typed} first={i === 0} onPick={(handle) => { haptics.tick(); onPick(handle); }} />
            </Settle>
          ))}
        </ScrollView>
        {/* More names below: the last one in sight melts into the page rather than being cut off. */}
        {natural > cap ? <LinearGradient pointerEvents="none" colors={[withAlpha(ground, 0), ground]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: FADE }} /> : null}
      </Reanimated.View>
    </View>
  );
}

/** A name arriving: down the last few points into its place as it fades in, a moment after the one above. */
function Settle({ index, children }: { index: number; children: React.ReactNode }) {
  const at = useSharedValue(0);
  useEffect(() => { at.value = withDelay(Math.min(index, 5) * STAGGER_MS, withTiming(1, { duration: 220, easing: EASE_OUT })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ opacity: at.value, transform: [{ translateY: (1 - at.value) * -8 }] }));
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}

/** The same bringing up on the website, where the page's own reveal leaves it to the browser: scrolls whatever holds the line. */
function webRoom(line: Measurable, { want, got }: { want: () => number; got: (left: number) => void }) {
  line.measureInWindow?.((_x, y, _w, h) => {
    const view = window.visualViewport;
    const seen = view ? view.offsetTop + view.height : window.innerHeight;
    const keys = window.innerHeight - seen > 80;
    const limit = seen - (keys ? WEB_AIR : WEB_FOOT);
    let scroller = document.activeElement?.parentElement ?? null;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    const top = scroller?.getBoundingClientRect().top ?? 0;
    const up = Math.max(0, Math.min(y + h + want() - limit, y - (top + spacing.md)));
    const under = (moved: number) => limit - (y + h - moved);
    got(under(scroller ? up : 0));
    if (!scroller || up <= 0) return;
    // In step with the list folding open, which is what makes the page long enough to scroll this far.
    const page = scroller;
    const from = page.scrollTop;
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - began) / WEB_SCROLL_MS));
      page.scrollTop = from + up * (1 - (1 - t) ** 3);
      if (t < 1) requestAnimationFrame(step);
      else got(under(page.scrollTop - from));
    };
    requestAnimationFrame(step);
  });
}
