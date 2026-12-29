import { Pressable } from 'react-native';

/**
 * What is ticked, chosen or open, said to a screen reader in a browser. react-native-web drops accessibilityState, so
 * every tick box, choice and tab read "not checked" or "not selected", also the one that was on. Put back once here, for
 * every Pressable (Press and Tappable are built on it), as the browser's own words for it. One that says its own keeps
 * them. If react-native-web moves its parts, this changes nothing.
 */
const TICKED = new Set(['checkbox', 'radio', 'switch']);
type Props = Record<string, unknown>;
type State = { checked?: unknown; selected?: unknown; expanded?: unknown };

function said(props: Props): Props {
  const state = props.accessibilityState as State | undefined;
  const role = String(props.role ?? props.accessibilityRole ?? '');
  if (!state || !role) return props;
  const words: Props = {};
  // A choice drawn as "selected" is a radio button's "checked".
  if (TICKED.has(role)) words['aria-checked'] = state.checked ?? state.selected;
  else if (role === 'tab') words['aria-selected'] = state.selected;
  if (state.expanded !== undefined) words['aria-expanded'] = state.expanded;
  return { ...words, ...props };
}

// Pressable is a memo round a forwardRef: its drawing function is the one place every button goes through.
const inner = (Pressable as unknown as { type?: { render?: (props: Props, ref: unknown) => unknown } }).type;
if (typeof inner?.render === 'function') {
  const draw = inner.render;
  inner.render = (props, ref) => draw(said(props), ref);
}
