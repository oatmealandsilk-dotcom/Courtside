/**
 * The website never needs to know: only the phone apps' alerts and an Android crash report do. Expo's version works it out
 * anyway, as the code loads, by trying a list of every browser and device there is, before the first page can show.
 */
export const isDevice = true;
export const manufacturer: string | null = null;
export const modelName: string | null = null;
