/**
 * What parts one post from the next (Dec 14, owner, with two pictures of Discover's Posts: "There should be some sort of
 * separation here, idk what it should look like but it should not be like all connected").
 *
 *  - 'none': as before Dec 14: Discover's posts and a person's posts run on with nothing between them, Community's have
 *    their thin grey bands.
 *  - 'band' (A): a soft grey band edge to edge between two posts, as Strava and Facebook have.
 *  - 'line' (B): one thin line edge to edge, with more air above and below it. His pick (Dec 14).
 *  - 'space' (C): only more space, about twice as much as before.
 *
 * The same one in every list of the gallery's cards (ActivitiesList: Discover's Posts, a person's, a court's and a
 * group's posts, Community, the website's Activities), between any two of its rows: posts, the tips box, the challenge,
 * People you may know, Open hits, the courts, the week's drop-down; your own plain sessions in a row count as one. Drawn
 * under a row that has another under it (never at a row's top), so there are never two in a row, none above the first
 * post (a person's posts open with the tapped one right at the top) and none under the last.
 *
 * The switch is this one line; 'none' undoes it.
 */
export type PostGapLook = 'none' | 'band' | 'line' | 'space';

export const POST_GAP: PostGapLook = 'line';

export const postGapOn = (POST_GAP as PostGapLook) !== 'none';
