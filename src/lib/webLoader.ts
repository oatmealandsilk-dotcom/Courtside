/**
 * The website's loader (public/index.html, #cs-launch): phones have none, so nothing here does anything
 * (webLoader.web.ts is the website's).
 */
export function useDropWebLoader(_onStartPage: boolean) {}
/** Takes the website's loader away now (a page that is final on the start address). */
export function dropWebLoader() {}
/** Holds the website's loader up while a page is still asking for its content (webLoader.web.ts). */
export function useHoldWebLoader(_holding?: boolean) {}
