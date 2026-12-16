import { createContext } from 'react';

/**
 * True for the one redraw in which a section a swipe (or a tab's slide) brought in lands as the page, on the website
 * (SectionPager.web). The pane was on show already as the swipe's preview, a separate copy, so what arrives with a fade
 * there (EmptyState) is on show already, and fading in again as it lands blinked it (sweep Dec 15). Read once, as it
 * appears; null outside a pager, and on the phone, whose pager keeps the one copy.
 */
export const LandingPane = createContext<{ readonly current: boolean } | null>(null);
