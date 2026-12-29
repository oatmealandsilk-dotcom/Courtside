import type { GestureResponderEvent } from 'react-native';

/** Whether a press came from a keyboard (Enter) rather than a finger or a mouse. Only a browser's ever does. */
export const fromKey = (e: GestureResponderEvent) => (e as unknown as { type?: string }).type === 'keyup';
