import { Platform } from 'react-native';

/**
 * The Community tab's Find Players map in the iPhone app (Nov 28, owner, of the app previews: "2 is better for map").
 *
 *   'overlay'  The map runs edge to edge from under the search box down to the screen's foot, under the bottom bar, the
 *              way Apple Maps does. On it: one small label top left ("Los Angeles · 7 open hits") and the Up to hit pill
 *              top right; Open to hit (title, "N near you", a small row of faces with I'm free and first names, no
 *              distances) lies along the map's lower part on the map controls' one fixed see-through fill (MapGlass),
 *              just clear of the bar. Below the map the page goes on as before (People you may know, …).
 *              "You're at <court>? Light it up" comes on Open to hit's panel, above its title; while "You're early" /
 *              "Bring your friends" is up, the map keeps the card's height and stops above the bar, so that card and
 *              its button show under it without scrolling.
 *   'now'      The map card as it was until Nov 28: a rounded card with the city's name in its middle and the weather,
 *              Open to hit under it.
 *
 * Only this line changes it; going back is setting 'now' and shipping an over-the-air update (no database change, no new
 * native code). The bottom bar is not part of it: everyone keeps today's bar. Never on the website (its Community has
 * its own map, NearbyMap.web and the guest screen): there it is always 'now'. The earlier previews (rounds 1 and 3, with
 * a near-me row or with nothing over the map) are kept on branch design/app-c-preview only.
 */
export type CommunityMapLook = 'overlay' | 'now';
export const COMMUNITY_MAP_LOOK = 'overlay' as CommunityMapLook;

/*
 * THE ONE LINE TO GO BACK (Nov 28, owner, of the pictures: "Discover tab and full screen map"; Nov 29, after B on a test
 * iPhone, "i dont like b", then of A Peek / B Sheet / C Heading: "heading is best, ship heading"). The iPhone app's layout:
 *
 *   'discover'  Community is ONE page, C "Heading": the search box, the map as large as it can be (from under the box
 *               down to Open to hit, never under 360), Open to hit under the map ("5 players free in Los Angeles"), and
 *               just above the bottom bar a plain "Friends' activity" heading (the first friends' faces, the newest one's
 *               line, "June Park · Afternoon practice", a chevron). The page scrolls as any page does (no sheet; pull to
 *               refresh) and the friends' activity comes up under the heading (the gallery + friends played, People you
 *               may know among it); a tap on the heading scrolls the page so the activity starts at its top. A drag on
 *               the map never opens the full map, only a tap. B (the sheet over a full-screen map, Nov 28) is gone.
 *               No "Find Players | Discussions" row. The bar's second tab is Discover (a compass) with its own row,
 *               "Posts | Discussions": Posts, everyone's photos, clips and posts as one Instagram-style scroll (a clip
 *               opens the full-screen reel), and Discussions, moved here from Community. The Feed tab and its hold for
 *               the windows are gone.
 *   'map-feed'  Nov 28's map then activity under the "Find Players | Discussions" row (the tall map, Open to hit under
 *               it, the friends' activity below the first screen), the Feed tab as it is today. Never shipped.
 *   'today'     Exactly what the iPhone app is today (main): Community with "Find Players | Discussions" and the map
 *               card, the Feed tab with For you / Activities / groups and its hold.
 *
 * Going back is setting 'today' (or 'map-feed') and shipping an over-the-air update: no database change, no new native
 * code. Never on the website, which stays exactly as it is whatever this says (everything below is the phone's only).
 */
export type AppLayout = 'discover' | 'map-feed' | 'today';
export const APP_LAYOUT = 'discover' as AppLayout;

/** The overlay look is on here: the iPhone (and any phone build), never the website. */
export const MAP_OVERLAY = Platform.OS !== 'web' && APP_LAYOUT !== 'today' && COMMUNITY_MAP_LOOK === 'overlay';

/**
 * The iPhone app's first page, Community → Find Players (Nov 28, owner, of the pictures: "make it map then activity").
 *
 *   'map-feed'  One continuous scroll: the search box, the map ('overlay''s edge-to-edge map with its label and Up to hit;
 *               tall, down to Open to hit just above the bar: "that map should be larger, its more like a square"; never
 *               under the card's own height: "The map should still be large though"), then
 *               Open to hit as the page's first row, right under the map on the page's own ground ("Under the map is
 *               fine"; never over the map: Apple 5.1.2(i), "The map never shows a stranger's face or name"; the line
 *               beside its title carries the town, "5 free in Los Angeles", faces with first names only), then the
 *               friends' activity: Activities' gallery + "friends played" (the same posts and rules as the Feed's
 *               Activities), starting below the first screen. Between its items, the page's other parts as occasional rows: People
 *               you may know after the 2nd, Open hits after the 5th, courts after the 9th, the city board after the
 *               13th, Near you after the 17th, New on CourtSide after the 21st (each only with something to show; those
 *               past the feed's end once no more pages come). The Feed tab's own Activities stays as it is.
 *   'map'       Find Players as 'overlay' alone (Nov 28's map 2): the tall map to the screen's foot with Open to hit
 *               laid over its lower part, the page's sections under it as before. (Open to hit is then over the map
 *               again, which the note to Apple above rules out for strangers: the safe way back is COMMUNITY_MAP_LOOK
 *               'now'.)
 *
 * Only this line changes it; going back is an over-the-air update (no database change, no new native code). Never on
 * the website (MAP_OVERLAY is the phone's only): there Find Players is exactly as before, unless WEB_COMMUNITY_LOOK
 * (below) gives the website's Community this same page.
 */
export type HomeLook = 'map-feed' | 'map';
export const HOME_LOOK = 'map-feed' as HomeLook;

/** The map, then the activity, here: the iPhone (and any phone build) with the overlay map, never the website. */
export const HOME_FEED = MAP_OVERLAY && HOME_LOOK === 'map-feed';

/**
 * APP_LAYOUT 'discover' is on here: Community as one page (the map, Open to hit, the "Friends' activity" heading) and the Discover tab in
 * the Feed's place. The iPhone (and any phone build) only, never the website.
 */
export const DISCOVER = HOME_FEED && APP_LAYOUT === 'discover';

/**
 * The website's Community takes the iPhone's Community layout itself (Dec 17, owner, scrolling the website's Community on
 * his computer: "i mean like hwen im scrolling on comp there are no activities or psots", "on the ommunity tab"; then, of
 * the website: "For community on computer it should be  same layout as phone. Unless you disagre").
 *
 *   'phone'  signed in (never a guest's page, which stays as it is), the website's Community is the iPhone's (DISCOVER,
 *            with every headingTweaks line as the iPhone ships it): the search box, the map card as large as the
 *            iPhone's (square to the page's edges, the town's name big in its middle, Up to hit on it; a tap opens the
 *            website's full map, as today), Open to hit right under it, then the friends' activity (the gallery and the
 *            "friends played" rows: the same posts, rules and order), with People you may know, Open hits, the courts,
 *            the city board and New on CourtSide as occasional rows among it in the iPhone's places, and a new
 *            player's start as on the iPhone. On a computer all of it keeps to the column the website's Feed uses (a
 *            phone's width, centred); in a phone-size window, the window's width. What exists only in the iPhone app
 *            stays its own: Apple's glass, haptics, the map card coming alive with courts (headingTweaks MAP_ALIVE,
 *            iPhone only) and its move-in to the full map.
 *   'off'    the website's Community exactly as it was before: its sections one under another, then nothing.
 *
 * Only this line changes it; going back is 'off' and shipping the website (no store build, no database change). The
 * iPhone is exactly as it is whatever this says.
 */
export type WebCommunityLook = 'phone' | 'off';
export const WEB_COMMUNITY_LOOK = 'phone' as WebCommunityLook;

/** The website's Community takes the iPhone's layout (WEB_COMMUNITY_LOOK 'phone'): the website only, never the iPhone. */
export const WEB_PHONE_COMMUNITY = Platform.OS === 'web' && !HOME_FEED && WEB_COMMUNITY_LOOK === 'phone';
