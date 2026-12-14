import { DISCOVER_FEED, DISCUSSIONS_IN_FEED } from '@/features/feed/webNewFeed';
import { goToTab, type TabPath } from './startTab';
import { requestSection } from './swipeOrder';

/*
 * Where Discussions lives (Nov 28, owner: "Discover tab and full screen map"): on the iPhone with communityMapLook's
 * APP_LAYOUT 'discover', the Discover tab ('/', "Posts | Discussions"); on the website with webNewFeed's
 * WEB_COMMUNITY_DISCUSSIONS 'off', the Feed tab ('/' too, "Activities | Posts | Discussions"); with either switched back,
 * Community ('/discuss', "Find Players | Discussions"), exactly as before. Every link that opens Discussions, a topic or
 * a thread's way back goes through here, so it lands where Discussions is.
 */
export const DISCUSSIONS_TAB: TabPath = DISCUSSIONS_IN_FEED ? '/' : '/discuss';

/** Where a tab's topic asks come (openTopic, a post's category label): '/discuss#topic', or '/#topic' on Discover. */
export const topicChannel = (tab: string) => `${tab}#topic`;

/** Asks Discussions' tab for Discussions, before it slides into view (or out of sight: `background`). */
export function askDiscussions(options?: { background?: boolean }) {
  requestSection(DISCUSSIONS_TAB, 'discussions', options);
}

/** To Discussions from anywhere (every page on top closes, the tabs move across). `instant`: a swipe already slid it in. */
export function openDiscussions(instant = false) {
  askDiscussions();
  goToTab(DISCUSSIONS_TAB, instant);
}

/** Discover's Posts, asked for before Discover slides into view (the bar, a post just made). Nothing without Discover (the iPhone's, or the website's Feed: DISCOVER_FEED). */
export function askDiscoverPosts(options?: { background?: boolean }) {
  if (DISCOVER_FEED) requestSection('/', 'posts', options);
}
