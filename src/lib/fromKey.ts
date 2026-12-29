import type { GestureResponderEvent } from 'react-native';

/**
 * Whether a press came from a keyboard (Enter) rather than a finger or a mouse. Only a browser's ever does: as the key
 * itself, or, on what it draws as a real button, as a click with no pointer behind it.
 */
export const fromKey = (e: GestureResponderEvent) => {
  const { type, detail } = e as unknown as { type?: string; detail?: number };
  return type === 'keyup' || (type === 'click' && detail === 0);
};
