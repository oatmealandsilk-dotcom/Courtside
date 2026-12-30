import React, { createContext, startTransition, use, useCallback, useContext, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useIsFocused as useRouteFocused } from 'expo-router';
// The router's own navigation hook, as useIsFocused (src/lib) reads it: asked on demand, it never redraws anything.
import { useNavigation } from 'expo-router/build/react-navigation/core/useNavigation';
import { AppStateLater } from '@/store/AppContext';
import { useGrowPageLive } from '@/features/players/mapGrow';
import { TabOnShowContext, TabOnShowLaterContext, TabOnShowNowContext, useIsFocused } from '@/lib/useIsFocused';
import { ThemeSourceContext, liveTheme, makeThemeSource, type ThemeName } from '@/theme/ThemeProvider';
import { landed, registerGate, unregisterGate, type GateEntry } from '@/theme/catchUp';
import { usePressV2, useTapFast } from '@/features/navigation/pressV2';
import { useJustNavigated } from '@/features/navigation/justNavigated';
import { sheetOnTop } from '@/lib/goBack';
import { KeptTabMark } from '@/features/navigation/keptTabs';

/**
 * Whether the tab a component sits in is the one on screen.
 *
 * The four main tabs all stay mounted side by side so a swipe can slide
 * between them; this is how a tab that has slid off screen knows to pause its
 * video and stop counting views. Outside the pager it is undefined, which
 * reads as "focused".
 */
const TabFocusContext = createContext<boolean | undefined>(undefined);
/** The same, as a box read on demand, for the theme's gate (reading the context would redraw it on every swipe). */
const TabActiveBox = createContext<{ active: boolean } | undefined>(undefined);
/**
 * What the route reads (undefined outside the tab row). Before Oct 24 it was TabFocusContext's own
 * value, and still is without the quicker press feel: so every bar tap redrew the leaving tab and
 * the arriving tab whole, from the top, before the row could start to glide. With it (pressV2:
 * admins first) it is only whether the tab sits in the row at all, which never changes (Oct 24,
 * owner: "Buttons need to be way more responsive"). The parts that follow focus still hear it
 * (useTabActive, useIsFocused).
 */
const InTabRowContext = createContext<boolean | undefined>(undefined);
/** A page is opened over the tab row, as the tab on show hears it (TabFocus): only with taps answering sooner. */
const TabsCoveredContext = createContext(false);

export function TabFocus({ active, children }: { active: boolean; children: React.ReactNode }) {
  // Whether this tab is on show (its slot on screen, and no page opened over the tabs), worked out
  // here once for the whole tab: see useIsFocused. A page opening over the tabs then redraws only
  // the tab on show, not all four, before it can slide in (Oct 10, owner: "the buttons like the
  // settings. msg notifications, etc respond too slow").
  const routeFocused = useRouteFocused();
  const box = useRef({ active }).current;
  useLayoutEffect(() => { box.active = active; }, [box, active]);
  const quick = usePressV2();
  // Taps answering sooner (pressV2's TAP_FAST: admins first): a page opening over the tabs tells the tab under it
  // that it is covered as background work, just after the page is put on screen, not in the same go. The tab on show
  // redraws whole for it (the Feed pausing its clip, Community its parts), and the phone puts the new page on screen
  // only once that go is over: every page opened over the Feed or Community waited for that redraw before it could
  // start to slide (Nov 4, owner: "Tapping on someone's profile ... Or noti. Or msg. Etc EVERY FUCKING THING TAKES WAY
  // TOO LONG TO RESPOND"). Back on show (the page closed) is at once, as before.
  // Not under a see-through sheet (the Create box, comments...): the tab still shows round it, and hears it at once, as before.
  const tapFast = useTapFast();
  // Off, nothing is deferred: no second, background draw of this on every page opened or closed.
  const routeFocusedSoon = useDeferredValue(tapFast ? routeFocused : true);
  const onShow = (routeFocused || (tapFast && routeFocusedSoon && !sheetOnTop())) && active;
  // A clip's player still hears it at once (useIsFocusedNow): covered, a clip stops in the same go, as before.
  const onShowNow = routeFocused && active;
  // A page is over the tabs, heard with the tab on show (above): covered tabs hold still only under a page
  // (OffScreenLater), never on the tabs themselves, where a swipe can bring a neighbour into view at any moment.
  const tabsCovered = tapFast && !routeFocusedSoon;
  // The parts that only stand down when covered (the map, court pictures, tips: useIsFocusedLater) hear
  // "covered" once the page opened over the tab has slid in, not in the tap that opens it. Before, the
  // map card, the court cards and their hidden picture-taker all redrew (the last one taken down) in that
  // same tap, so a player's page waited on them before it could start to slide (Oct 25, owner: "The
  // response times here take way way way way way tooo long"). With the quicker press feel only (pressV2:
  // admins first): it changes when the map pauses under a page, which no web check can see on a phone.
  // (A swipe on to another tab is the same: those parts stand down once the row has moved.)
  const later = useCoveredLater(onShow, quick ? COVERED_AFTER_MS : 0);
  return (
    <InTabRowContext.Provider value={quick ? true : active}>
      <TabFocusContext.Provider value={active}>
        <TabActiveBox.Provider value={box}>
          <TabOnShowContext.Provider value={onShow}>
            <TabOnShowNowContext.Provider value={onShowNow}>
              <TabsCoveredContext.Provider value={tabsCovered}>
                <TabOnShowLaterContext.Provider value={later}>{children}</TabOnShowLaterContext.Provider>
              </TabsCoveredContext.Provider>
            </TabOnShowNowContext.Provider>
          </TabOnShowContext.Provider>
        </TabActiveBox.Provider>
      </TabFocusContext.Provider>
    </InTabRowContext.Provider>
  );
}

/** Long enough for a page opened over the tabs to have slid in (the phone's push is about 350 ms). */
const COVERED_AFTER_MS = 500;

/**
 * `onShow` turning true at once, and false only `wait` ms after it did (as background work), so
 * whatever follows it redraws after the page on top has slid in. `wait` 0: `onShow` as it is.
 */
function useCoveredLater(onShow: boolean, wait: number): boolean {
  const [coveredNow, setCoveredNow] = useState(!onShow);
  // On show again: at once, in this same draw.
  if (onShow && coveredNow) setCoveredNow(false);
  useEffect(() => {
    if (onShow || coveredNow || wait === 0) return undefined;
    const t = setTimeout(() => startTransition(() => setCoveredNow(true)), wait);
    return () => clearTimeout(t);
  }, [onShow, coveredNow, wait]);
  return onShow || (wait > 0 && !coveredNow);
}

export function useTabActive(): boolean {
  return useContext(TabFocusContext) ?? true;
}

/**
 * Whether the tab this sits in is on show at this moment, asked when it acts (a section asked
 * for by another page, say), never redrawing the tab when it changes: in the phone's tab row,
 * its slot on screen and the tabs' route on top; in a browser, its own route on top.
 */
export function useOnShowNow(): () => boolean {
  const box = useContext(TabActiveBox);
  const navigation = useNavigation();
  return useCallback(() => (box ? box.active : true) && navigation.isFocused(), [box, navigation]);
}

/**
 * Wraps a tab's screen so the route itself draws nothing on the phone. The
 * router still owns the four addresses (so links and the bottom bar work),
 * but the pager is what renders the screens; without this the router would
 * quietly mount a second, hidden copy of whichever tab is current. A preview
 * (rendered with props) and the web build render as normal.
 *
 * `pane` is the tab's address, for the theme's catch-up (ThemeGate). Kept from
 * redrawing when only the screen around it does (React.memo): a browser's tab
 * layout redraws on a theme change, and that must never reach a tab still
 * held on the old court.
 */
export function asTabRoute<P extends object>(Screen: React.ComponentType<P>, pane: string) {
  function TabRoute(props: P) {
    const inPager = useContext(InTabRowContext) !== undefined;
    // The router hands every screen a `segment` prop of its own, so "no
    // props" never held and the hidden copy was fully alive: a second Home
    // feed, with its own player on the first clip, fighting the visible one.
    // Only props a caller passed (a preview, one person's feed) count.
    const own = Object.keys(props).filter((key) => key !== 'segment');
    if (Platform.OS !== 'web' && !inPager && own.length === 0) return null;
    const tab = <ThemeGate pane={pane}>{() => <OffScreenLater pane={pane}><Screen {...props} /></OffScreenLater>}</ThemeGate>;
    // (In a browser the tab itself, never a picture of it, says where it lies built, for a swipe to slide it in: keptTabs.)
    return Platform.OS === 'web' && own.length === 0 ? <><KeptTabMark pane={pane} />{tab}</> : tab;
  }
  return React.memo(TabRoute);
}

/**
 * A tab keeps the court it is drawn in until the theme's catch-up lets it go
 * (src/theme/catchUp.ts): a theme picked in Settings redraws only what is on
 * screen at the tap, and each tab follows out of sight afterwards, one per
 * redraw. A new tab starts on the court picked.
 *
 * The parts inside read their court from this gate's own source, so a pick
 * reaches none of them until the gate moves it. Anything above the tabs that
 * passes theme-dependent props into a tab would bring the whole cost back to
 * the tap: keep theme reads inside the tabs (the timing harness's tap-commit
 * check guards it).
 */
export function ThemeGate({ pane, children }: { pane: string; children: () => React.ReactNode }) {
  const [look, setLook] = useState<ThemeName>(liveTheme);
  const [source] = useState(() => makeThemeSource(look));
  const box = useContext(TabActiveBox);
  const entry = useRef<GateEntry | null>(null);
  if (!entry.current) {
    entry.current = {
      pane,
      look,
      // The parts inside are told, and the screen is drawn again from the top, in the same go.
      set: (name: ThemeName) => { source.set(name); setLook(name); },
      active: () => box?.active,
    };
  }
  useLayoutEffect(() => {
    const gate = entry.current!;
    registerGate(gate);
    return () => unregisterGate(gate);
  }, []);
  useLayoutEffect(() => {
    entry.current!.look = look;
    landed(entry.current!);
  }, [look]);
  // Drawn afresh here (a render function, not ready-made children): when the gate lets go, the whole
  // screen is redrawn from the top in the new court, as it was before the gates, so a part that reads
  // the live colours without following the theme itself is never left in the old court.
  return <ThemeSourceContext.Provider value={source}>{children()}</ThemeSourceContext.Provider>;
}

/**
 * A tab that is off screen (slid to the side, or under a page opened on top)
 * keeps up with the app as background work, so sending a message or turning
 * a page in the Feed does not wait for the other tabs to redraw first. On
 * screen again, it reads the live state at once (AppStateLater).
 */
function OffScreenLater({ pane, children }: { pane: string; children: React.ReactNode }) {
  // On show: the route on top and, in the tab row, this tab on screen (see useIsFocused).
  const onShow = useIsFocused();
  // In a browser (no tab row): the parts of the tab that follow useIsFocused hear a page opening over it, or closing
  // again, as background work, just after that page is drawn. Heard in the same go, Community drew its whole list again
  // (about 450 parts) before Notifications, a chat or the Create box could show. A clip's player still hears it at once
  // (useIsFocusedNow: ClipVideo, ClipPlayback, WebCardClip), and the app's own state is handed over as before (AppStateLater, below).
  const onShowSoon = useDeferredValue(onShow);
  // The check-in zoom's grow (mapGrow): Community is what you see starting to push in, under the full map opened over it at
  // once in a browser (see-through), so for that first moment it keeps the live state: the Up to hit pill's green comes on
  // the frame you are found, not a few frames later as background work.
  const growing = useGrowPageLive() && pane === '/discuss';
  // Outside the phone's tab row (a browser's tabs), "covered" for the parts that can wait comes from
  // here, the same way TabFocus gives it in the row: once a page opened over the tab has slid in.
  const inRow = use(TabOnShowLaterContext) !== undefined;
  const shownLater = use(TabOnShowLaterContext);
  const later = useCoveredLater(onShow, usePressV2() && !inRow ? COVERED_AFTER_MS : 0);
  // Taps answering sooner (pressV2's TAP_FAST: admins first), in the phone's tab row: a tab a page has just opened
  // over keeps the app as it was for that page's slide (until the parts that can wait hear "covered", TabFocus's
  // COVERED_AFTER_MS), then catches up as background work. The pages opened from a tab write to the app as they open
  // (a chat or Notifications marked read, a player's posts, a court's answers), and each redrew the tab underneath
  // (Community alone, 60 to 190 ms in the Simulator) while the page was sliding in (Nov 4, owner: "EVERY FUCKING
  // THING TAKES WAY TOO LONG TO RESPOND"). Back on show, it is live at once, as before.
  // Also while any page opens or closes over the tabs (a chat opened from Messages, say): justNavigated.
  const tapFast = useTapFast();
  const navigating = useJustNavigated(tapFast);
  // Only while a page is over the tabs: back on the tabs, one a swipe brings into view shows the app as it is.
  const covered = use(TabsCoveredContext);
  // Never under a see-through sheet, where the tab still shows round it.
  const hold = tapFast && inRow && covered && !onShow && (shownLater === true || navigating) && !sheetOnTop();
  const inner = <AppStateLater hidden={!onShow && !growing} hold={hold}>{children}</AppStateLater>;
  // Whether this tab sits in the row never changes while it is mounted.
  return inRow ? inner : (
    <TabOnShowNowContext.Provider value={onShow}>
      <TabOnShowContext.Provider value={onShowSoon}>
        <TabOnShowLaterContext.Provider value={later}>{inner}</TabOnShowLaterContext.Provider>
      </TabOnShowContext.Provider>
    </TabOnShowNowContext.Provider>
  );
}
