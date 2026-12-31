import { useEffect, useRef, type RefObject } from 'react';

let titles = 0;
const CAN_FOCUS = 'a[href], button, input, textarea, select, [tabindex], [contenteditable="true"]';
/** What Tab stops at inside `box`, in order. */
const stops = (box: HTMLElement) => Array.from(box.querySelectorAll<HTMLElement>(CAN_FOCUS))
  .filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');

/** Is `box` what stands on the screen there, and not covered by a page opened from it (that page has the Tab key then)? */
const onTop = (box: HTMLElement) => {
  const r = box.getBoundingClientRect();
  const there = r.width && r.height ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
  return !!there && box.contains(there);
};

/**
 * A sheet, box or side panel as a keyboard and a screen reader know a pop-up (with role="dialog" on it): named by the
 * heading in its header, and once it closes, the focus goes back to what opened it, when that is still there and on
 * top, rather than falling to the top of the page. Nothing on screen changes.
 * `into` (a computer): the focus goes into it as it opens, on the box itself (no ring), so the first Tab is its first
 * button. `keep`: Tab then stays in it, round and round, never on the page behind. Not while a page opened from it is
 * in front (`active` false), nor under a question asked over it. `escape`: Escape closes it, from a text box in it too
 * (the shell's own Escape leaves a text box alone).
 */
export function usePopUpFocus(box: RefObject<unknown>, { keep = false, into = false, active = true, escape }: { keep?: boolean; into?: boolean; active?: boolean; escape?: () => void } = {}) {
  // Read as it is first drawn: a text box in it may take the focus before the effect below runs.
  const opener = useRef<Element | null | undefined>(undefined);
  if (opener.current === undefined) opener.current = document.activeElement;
  const on = useRef(active);
  on.current = active;
  useEffect(() => {
    const el = box.current as HTMLElement | null;
    const heading = el?.querySelector<HTMLElement>('[role="heading"], h1, h2, h3');
    if (el && heading) {
      if (!heading.id) heading.id = `sheet-title-${++titles}`;
      el.setAttribute('aria-labelledby', heading.id);
    }
    if (el && into && !el.contains(document.activeElement)) {
      el.tabIndex = -1;
      el.style.outline = 'none';
      el.focus({ preventScroll: true });
    }
    const was = opener.current;
    const from = was instanceof HTMLElement && was !== document.body && !el?.contains(was) ? was : null;
    return () => {
      // Never a text box: on a phone that would bring the keyboard up.
      if (!from || from.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(from.tagName)) return;
      const giveBack = () => {
        const now = document.activeElement;
        if ((now && now !== document.body) || !from.isConnected) return;
        const r = from.getBoundingClientRect();
        if (!r.width || !r.height) return;
        // Still the thing on top there (not under a page opened from the sheet).
        const atop = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!atop || !from.contains(atop)) return;
        from.focus({ preventScroll: true });
      };
      setTimeout(giveBack, 0);
      // Once more, for a box whose text box still held the focus as it went.
      setTimeout(giveBack, 120);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);
  useEffect(() => {
    if (!keep) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const el = box.current as HTMLElement | null;
      if (e.key !== 'Tab' || !el || !on.current || e.defaultPrevented) return;
      const now = document.activeElement as HTMLElement | null;
      const inside = !!now && el.contains(now);
      // A question or a menu over it keeps the Tab key itself.
      if (!inside && (now?.closest('[aria-modal="true"]') || !onTop(el))) return;
      const all = stops(el);
      if (!all.length) { e.preventDefault(); return; }
      const first = all[0], last = all[all.length - 1];
      const at = inside && now !== el ? now : null;
      const to = e.shiftKey ? (!at || at === first ? last : null) : !at || at === last ? first : null;
      if (!to) return;
      e.preventDefault();
      to.focus();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [keep, box]);
  const leave = useRef(escape);
  leave.current = escape;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !leave.current || !on.current || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      leave.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);
}
