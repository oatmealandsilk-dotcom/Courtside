/** Space presses these; react-native-web only gives it to buttons. */
const SPACE = new Set(['switch', 'checkbox', 'radio', 'tab']);

/**
 * Enter on a row drawn as a link. react-native-web leaves that key to the browser, as for a real <a>, but it draws a
 * <div>, so nothing happened: Tab reached the row and Enter did nothing. And Space on a switch, a tick or a choice drawn
 * as a row, which did nothing either. Heard on the way down, since the page's own handlers stop it further in, and it goes
 * no further, so nothing is pressed twice. Only the row that has the focus itself: a button inside a row keeps its own key.
 */
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !(el instanceof HTMLElement)) return;
    const role = el.getAttribute('role') ?? '';
    if (!(e.key === 'Enter' && role === 'link' && el.tagName !== 'A') && !(e.key === ' ' && SPACE.has(role) && el.tagName !== 'INPUT')) return;
    if (el.getAttribute('aria-disabled') === 'true') return;
    e.preventDefault();
    e.stopPropagation();
    el.click();
  }, true);
}
export {};
