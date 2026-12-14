import { DISCOVER } from '@/features/community/communityMapLook';
import { DISCUSSIONS_IN_FEED, WEB_DISCOVER } from '@/features/feed/webNewFeed';

/**
 * Every page a sideways swipe stops at, left to right: Community's two
 * sections (Find Players, where the app opens, then Discussions; one page,
 * Find Players alone, where Discussions is the next tab's), Home,
 * Coaching, and Profile's four (All, Clips, Activity, Tagged). The phone's TabsPager and the bar follow
 * the same order.
 */
const PROFILE_STOPS = [
  { pathname: '/profile', section: 'Posts' },
  { pathname: '/profile', section: 'Clips' },
  { pathname: '/profile', section: 'Activity' },
  { pathname: '/profile', section: 'Tagged' },
] as const;
/**
 * On the iPhone with communityMapLook's DISCOVER (Nov 28): Community is one page (the map, its section always
 * 'players'), then Discover's two sections, Posts and Discussions, in the Feed's place.
 */
export const SWIPE_STOPS: readonly { pathname: string; section: string }[] = DISCOVER ? [
  { pathname: '/discuss', section: 'players' },
  { pathname: '/', section: 'posts' },
  { pathname: '/', section: 'discussions' },
  { pathname: '/coaches', section: '' },
  ...PROFILE_STOPS,
] : WEB_DISCOVER ? [
  // The website with its Feed as Discover (features/feed/webNewFeed): Community's one page (its two while
  // WEB_COMMUNITY_DISCUSSIONS is 'today'), then the Feed's three (a guest's Feed has no Activities: a swipe that would
  // land there lands on its Posts).
  { pathname: '/discuss', section: 'players' },
  ...(DISCUSSIONS_IN_FEED ? [] : [{ pathname: '/discuss', section: 'discussions' }]),
  { pathname: '/', section: 'activities' },
  { pathname: '/', section: 'posts' },
  { pathname: '/', section: 'discussions' },
  { pathname: '/coaches', section: '' },
  ...PROFILE_STOPS,
] : [
  { pathname: '/discuss', section: 'players' },
  { pathname: '/discuss', section: 'discussions' },
  { pathname: '/', section: '' },
  { pathname: '/coaches', section: '' },
  ...PROFILE_STOPS,
];
export function swipeDestination(pathname: string, section: string | undefined, direction: 1 | -1) {
  // A tab that has not said which section it shows is on its first one: Find Players, Posts (Discover's) or Posts (Profile's).
  const index = SWIPE_STOPS.findIndex(stop => stop.pathname === pathname && (!stop.section || stop.section === (section ?? (pathname === '/discuss' ? 'players' : pathname === '/' ? 'posts' : 'Posts'))));
  if (index < 0) return undefined;
  return SWIPE_STOPS[index + direction];
}
export function horizontalSwipe(dx: number, dy: number) {
  return Math.abs(dx) >= 65 && Math.abs(dx) > Math.abs(dy) * 1.6;
}

/**
 * Which section each tab is showing right now, reported by the tab itself.
 * The shell around the tabs cannot see their route params reliably mid-swipe,
 * and guessing from the swipe direction sent people to the wrong page.
 */
const shown = new Map<string, string>();
export const reportSection = (pathname: string, section: string) => { shown.set(pathname, section); };
export const shownSection = (pathname: string) => shown.get(pathname);

/**
 * Asks a tab to show a particular section before it slides into view — so a
 * swipe from Home lands on Discussions, the section next to it, the way the
 * strips line up.
 *
 * The ask is also kept until the tab itself takes it. A tab that is not
 * built yet (a thread opened from a link, or a browser tab not visited this
 * visit) hears nothing, and would otherwise open on its first section: for
 * Community, the map, when the ask was for the threads. It is kept even when
 * someone is listening, since in a browser the only listener mid-swipe is
 * often the picture of the tab sliding in, not the tab.
 */
const requestListeners = new Map<string, Set<(section: string, background: boolean) => void>>();
const asked = new Map<string, string>();
/**
 * `background`: asked out of sight (Community put back on Discussions once it has been left), so
 * the tab may take it as background work that a tap goes ahead of (Oct 24, owner: "Buttons need
 * to be way more responsive"). Every other ask is taken at once, before the tab can slide in.
 */
export const requestSection = (pathname: string, section: string, { background = false }: { background?: boolean } = {}) => {
  asked.set(pathname, section);
  requestListeners.get(pathname)?.forEach((fn) => fn(section, background));
};
/** The last section asked of this tab that it has not taken yet: read as the tab is built. */
export const askedSection = (pathname: string) => asked.get(pathname);
/** Taken: the tab has it, so it can never come back after the tab is rebuilt. */
export const takeAskedSection = (pathname: string) => {
  const section = asked.get(pathname);
  asked.delete(pathname);
  return section;
};
export const subscribeSectionRequest = (pathname: string, fn: (section: string, background: boolean) => void) => {
  const set = requestListeners.get(pathname) ?? new Set();
  set.add(fn);
  requestListeners.set(pathname, set);
  return () => { set.delete(fn); };
};
