import type { PageStop } from '@/features/navigation/pageSlide';
import { DISCOVER } from '@/features/community/communityMapLook';
import { DISCOVER_FEED, DISCUSSIONS_IN_FEED } from '@/features/feed/webNewFeed';
import type { MapLead } from './mapLead';
import { mapWords, seenWords } from '@/features/players/mapPeople';

/**
 * The first-run tutorial, as words. Three short tips, one thing each (Oct 5,
 * owner: "Do all"): the one thing to do on the map the app opens on, then
 * swiping, which slides the pages on to Discussions, then the + over the
 * Feed. When it ends the pages glide back to the map (TourOverlay). Asking a
 * coach and where messages live are no longer tips here: each is a small
 * tip the first time a new player opens that place (features/tips), so
 * Settings → Tips turns them off too. This is the only place the
 * tutorial's copy lives, and where each tip sits.
 *
 * On the iPhone with communityMapLook's DISCOVER (Nov 28: Community is one page, the map, and Discover, "Posts |
 * Discussions", is in the Feed's place), the swipe tip slides from the map to Discover's Posts and says so, and the +
 * tip sits over Discover; the map tip is the same, lighting the one thing under the map (Open to hit, or the card under it).
 * A phone-width browser does the same with its Feed while Discussions is the Feed's alone there (DISCUSSIONS_IN_FEED).
 *
 * "Phone" is the bottom-bar layout (the iPhone app, and a phone-width
 * browser). "Wide" is the sidebar layout (a computer or tablet browser),
 * where every row already has a label, so the words name the place instead.
 */
export type TourTargetId =
  | 'tab-discuss' | 'tab-home' | 'create' | 'tab-coaches' | 'tab-profile' | 'side-messages'
  // On the map page: the one thing to do there (see mapLead.ts).
  | 'map-lead';

/**
 * The shape of a lit window: round-ended for a tab, a circle for the +, a
 * soft box for a sidebar row; on a page, round-ended with a little air
 * around a row of buttons, or a soft box with air around a block.
 */
export type HoleShape = 'pill' | 'circle' | 'row' | 'round' | 'box';

export type TourSpot = { id: TourTargetId; shape: HoleShape };

type Words = { title: string; body: string };

export interface TourStep {
  key: 'map' | 'swipe' | 'create';
  /** The window in the bar (the sidebar on a computer); null is no window there. */
  target: {
    phone: TourSpot | null;
    wide: TourSpot | null;
  };
  /**
   * A second window, on the page itself, so the tip shows the very thing it
   * names. The card points at this one. It is found once the pages have slid
   * there; if it can't be found, the tip still shows, on the bar's window.
   */
  onPage?: {
    phone: TourSpot | null;
    wide: TourSpot | null;
  };
  phone: Words;
  /** null: the tip is left out of that layout. */
  wide: Words | null;
  /** For VoiceOver and TalkBack, where "swipe up" means something else. */
  screenReader?: Words;
  /**
   * Words for the one thing the map page leads with right now (mapLead.ts):
   * in a new city, sharing your link; for a teen, bringing friends; where
   * players already are, "I'm free". The same in both layouts.
   */
  byLead?: Partial<Record<MapLead, Words>>;
  /**
   * The bar's window only stands in for the page's (the map tip): lit when the
   * thing on the page can't be found, never beside it, so two lights never
   * compete on a page the player is already on.
   */
  barOnlyIfNotOnPage?: boolean;
  /** The page under the tip as it comes up; the tutorial slides the pages there. Left out, they stay where the last tip left them. */
  page?: PageStop;
  /** Where the pages slide on their own while the tip is up, the way a swipe would. */
  slidesTo?: PageStop;
}

const MAP: PageStop = { pathname: '/discuss', section: 'players' };
const THREADS: PageStop = { pathname: '/discuss', section: 'discussions' };
const FEED: PageStop = { pathname: '/', section: '' };
/** Discover's Posts, in the Feed's place (DISCOVER): the page next to the map. On the website, its Feed's Posts. */
const POSTS: PageStop = { pathname: '/', section: 'posts' };

export const TOUR_STEPS: TourStep[] = [
  {
    // The page the app opens on, with the one thing to do there lit: the
    // invite card in a city where nobody shares a spot yet, the friends card
    // for a teen, "I'm free" where players already are. The words point at
    // it rather than repeat it. Not found (a search open, a small screen),
    // the tip still shows, on the bar's Community button instead.
    key: 'map',
    target: { phone: { id: 'tab-discuss', shape: 'pill' }, wide: { id: 'tab-discuss', shape: 'row' } },
    onPage: { phone: { id: 'map-lead', shape: 'box' }, wide: { id: 'map-lead', shape: 'box' } },
    barOnlyIfNotOnPage: true,
    page: MAP,
    phone: { title: 'Your map', body: mapWords('Find courts near you, and see which friends are up to hit.', 'Find courts near you, and the open hits at each one.') },
    wide: { title: 'Your map', body: mapWords('Find courts near you, and see which friends are up to hit.', 'Find courts near you, and the open hits at each one.') },
    byLead: {
      // Short: the lit card says "Send them your link", and a short tip keeps clear of the map's own lines above it.
      // The clause about hits (Oct 7, audit item 3) is the only word of them a new city's player gets here; it
      // makes the tip two lines, which still clears "15 places to play nearby" on a phone. Never longer than this.
      invite: { title: 'Send your link', body: 'Anyone who joins follows you, and can join your hits.' },
      friends: { title: 'Start here', body: 'Share your link, or find a friend by @username.' },
      // A tap here turns the ring on as a practice, and says so (PRACTISED): on Oct 5 it only moved the tutorial on, and a
      // new player thought they had turned it on.
      free: { title: 'Free to play? Tap your face', body: seenWords('It puts you on your friends’ map.', 'It tells your friends.') },
      'free-friends': { title: 'Free to play? Tap your face', body: 'Friends who follow you back see it.' },
    },
  },
  {
    // The pages slide from the map to Discussions on their own under this
    // tip, while a fingertip above the card shows the swipe that does it. Where
    // they slide to the Feed (or Discover, in its place), its button is lit in
    // the bar, so the light goes from the map to the Feed to the +.
    // (DISCOVER: from the map to Discover's Posts, the page next door now; on the website, to its Feed's Posts.)
    key: 'swipe',
    target: { phone: DISCUSSIONS_IN_FEED ? { id: 'tab-home', shape: 'pill' } : null, wide: null },
    page: MAP,
    slidesTo: DISCUSSIONS_IN_FEED ? POSTS : THREADS,
    // True before the pages slide and after: they move while the tip is up.
    phone: DISCOVER
      ? { title: 'Swipe left for Discover', body: 'Posts and discussions from other players.' }
      : DISCUSSIONS_IN_FEED
        ? { title: 'Swipe left for your Feed', body: 'Posts and discussions from other players.' }
        : { title: 'Swipe for more', body: 'Swipe sideways between the map, Discussions and your Feed.' },
    // A computer has no swipe: its sidebar already names every page.
    wide: null,
    screenReader: DISCOVER
      ? { title: 'Pages side by side', body: 'The map, Discover and Coaching sit side by side. The bar at the bottom moves between them.' }
      : { title: 'Pages side by side', body: 'The map, Discussions and your Feed sit side by side. The bar at the bottom moves between them.' },
  },
  {
    // On to the Feed, with the + lit in the bar: the same on every page. (DISCOVER: Discover's Posts, in the Feed's place.)
    key: 'create',
    target: { phone: { id: 'create', shape: 'circle' }, wide: { id: 'create', shape: 'row' } },
    page: DISCOVER_FEED ? POSTS : FEED,
    phone: { title: 'Start anything with +', body: 'Schedule a hit, post a clip or ask a question.' },
    wide: { title: 'Share your tennis', body: 'Post a clip, log a session or ask a question, all from Create.' },
  },
];

/**
 * The page a tip sits over: its own, or the last one an earlier tip set.
 * A tip that slides the pages itself still begins on its own page, so the
 * slide is seen.
 */
export function tourPageAt(steps: TourStep[], at: number): PageStop | null {
  for (let i = Math.min(at, steps.length - 1); i >= 0; i -= 1) {
    const page = steps[i].page;
    if (page) return page;
  }
  return null;
}

/** The map tip once its practice tap is done: nothing was sent, and it says so. */
export const PRACTISED: Words = { title: 'Friends see you here', body: 'This was just practice. Tap your face any time you’re up to hit.' };

/** The last tip's button: a plain "Got it", and the pages glide back to the map the app opens on. */
export const LAST_BUTTON = 'Got it';
