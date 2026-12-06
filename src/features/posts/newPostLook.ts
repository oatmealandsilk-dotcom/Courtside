/**
 * How a post opens (Dec 1, owner, of the old full-screen post page with its blurred sides and boxed stats: "Screens
 * like these should be completely gone from the app and web now").
 *
 *  - 'on': every way into a post (a profile's grid, Archive, a notification, Saved, Search, a chat's shared post, a
 *    court's posts, a group's feed, a /post link) opens a page like Instagram's "Posts": back, a plain title, and the
 *    person's posts as the gallery's cards (Discover's), starting at the one tapped (features/posts/PostsPage). A clip
 *    opens the full-screen reel, as a clip card does everywhere.
 *  - 'today': as before Dec 1: the old full-screen feed page (Home scoped to that person, court or group).
 *
 * The rollback is this one line: set it to 'today' and ship an update.
 */
export const NEW_POST_LOOK: 'today' | 'on' = 'on';

export const newPostLookOn = NEW_POST_LOOK === 'on';
