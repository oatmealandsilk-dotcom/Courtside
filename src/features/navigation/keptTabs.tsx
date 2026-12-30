/**
 * Only a browser needs these (keptTabs.web): the phone keeps its four tabs side by side in one row (TabsPager), so a swipe
 * always slides in the tab that is already there.
 */
export interface KeptPage {
  /** Puts it beside the page on show, that way (1: to its right), `gap` points off. */
  beside: (direction: 1 | -1, gap: number) => void;
  /** Runs `then` at the moment the router has made it the page on show, before the browser draws that. Returns the way to stop waiting. */
  whenShown: (then: () => void) => () => void;
  /** Lets go of it: whatever `beside` changed is as the router has it again. `landed`: it is the page on show now. */
  letGo: (landed?: boolean) => void;
}
export function KeptTabMark(_props: { pane: string }) { return null; }
export function keptTab(_from: string, _to: string): KeptPage | null { return null; }
export function layAhead(_pane: string) { /* The phone lays its tabs out as it builds them. */ }
