import { Platform } from 'react-native';

import { DISCOVER } from '@/features/community/communityMapLook';

/*
 * The website's Feed tab (Dec 6, owner: "Website should look like new feed").
 *
 *  - 'on': the Feed tab is the iPhone's Discover, with the website's Activities kept in front of it: one row,
 *    "Activities | Posts | Discussions". Posts is Discover's Posts exactly (features/discover/DiscoverPosts: everyone's
 *    photos, clips and posts as one continuous scroll of the gallery's cards, a clip opening the full-screen reel, a
 *    photo full screen, the caption opening the comments, "Your groups" at its top), Discussions is Discover's (the
 *    same as Community's), Activities is today's (the gallery and friends played). Groups are where the iPhone has
 *    them: "Your groups" at the top of Posts, and a group's feed as a page of its own (app/group-feed). No For you
 *    pages with blurred sides and boxed stats, no group words in a top row, no Feed windows. Guests (signed-out
 *    browsing) see "Posts | Discussions".
 *  - 'today': the website's Feed as before Dec 10: For you's pages, the group feeds in its top row, the Feed windows.
 *
 * Never on the iPhone, which is Discover already (communityMapLook's DISCOVER). The rollback is this one line: set it
 * to 'today' and ship (the website only: no store build, no database change).
 */
export const WEB_NEW_FEED: 'today' | 'on' = 'on';

/** The website's Feed tab is Discover (above). */
export const WEB_DISCOVER = Platform.OS === 'web' && WEB_NEW_FEED === 'on';

/** The '/' tab is Discover's: the iPhone's (DISCOVER) or the website's (WEB_DISCOVER). */
export const DISCOVER_FEED = DISCOVER || WEB_DISCOVER;

/**
 * Discussions on the website's Community (Dec 14, owner: Yes to "On the website, take Discussions out of Community? The
 * iPhone app already did this. On the website they'd still be under Feed.").
 *
 *  - 'off': only the Feed has it. Community is one page, Find Players, with no row over it, as on the iPhone; every link
 *    to Discussions, a topic or a thread's way back opens the Feed's, and so does an old address of Community's
 *    (/discuss?section=discussions, /discuss?topic=gear).
 *  - 'today': Community as before, "Find Players | Discussions", and links to Discussions open that one.
 *
 * Only with the new Feed on (the old Feed has no Discussions), and never on the iPhone. The rollback is this one line:
 * set it to 'today' and ship (the website only: no store build, no database change).
 */
export const WEB_COMMUNITY_DISCUSSIONS = 'off' as 'today' | 'off';

/** Discussions is the '/' tab's alone, and Community is one page: the iPhone's Discover, or the website's Feed. */
export const DISCUSSIONS_IN_FEED = DISCOVER || (WEB_DISCOVER && WEB_COMMUNITY_DISCUSSIONS === 'off');
