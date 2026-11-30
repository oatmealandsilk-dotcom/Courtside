/**
 * Which green the Clean theme wears (Nov 29, owner: "make it deeper green", after Today #236B3F next to
 * Deeper #1C5835, the loading screen's own green).
 *
 * true: every Clean slot that was the icon's #236B3F (the brand, court, success, my chat bubbles, the
 * session box and its touch) is the loading screen's #1C5835, each slot still a step apart (the theme
 * switch tells slots apart by value): CLEAN_DEEPER_GREEN in ThemeProvider.tsx. The pale wash (brandDim),
 * Open to hit's own green (open) and the bright green over photos (brandBright) stay; Night, CourtSide and
 * the four court themes are untouched.
 *
 * false: Clean exactly as it was before Nov 29 (#236B3F). The way back is this one line, shipped with an
 * update. The website (public/site.css, public/welcome.html), the app icon and the brand pictures were
 * changed with it in files of their own; they do not read this line.
 */
export const DEEPER_GREEN: boolean = true;
