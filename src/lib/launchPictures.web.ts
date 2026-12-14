import type { LaunchLook } from '@/lib/launchLook';

/** iOS's saved pictures of the launch screen (launchPictures.ts): a browser has none. */
export const picturesCarry = (_look: LaunchLook): boolean => false;
export const givePicturesLook = async (_look: LaunchLook | null): Promise<boolean> => false;
