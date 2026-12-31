/**
 * Where a hold on a full-screen clip plays it at double speed: either side of the picture, as on Instagram's Reels
 * ("press and hold on the right or left side"; Dec 31, owner: "Everything exactly like Instagram"; it was the right
 * alone). The middle is only the tap's.
 */
export const onSide = (x: number, width: number) => x < width / 3 || x > (width * 2) / 3;
