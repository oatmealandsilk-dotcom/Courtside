import { createContext, useContext } from 'react';

import { colors } from '@/theme';

/**
 * The color a form's lines speak in. Schedule a hit is black and white (owner, Dec 28); a coach's sheets (hours, a lesson,
 * adding one) are the court's green, like the pages they open from (Dec 30, "Your week"). SheetFrame sets it.
 */
export const FormTone = createContext<'ink' | 'green'>('ink');

/** The picked day, the ticks, the large answer and the button at the foot. */
export function useFormInk() {
  const green = useContext(FormTone) === 'green';
  return { green, fill: green ? colors.brand : colors.text, ink: green ? colors.brandInk : colors.bg };
}
