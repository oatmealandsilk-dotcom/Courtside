import { Platform, type TextStyle } from 'react-native';

/**
 * Words that wrap as a sentence does, never one word alone on the last line (as the "Who can see you" card has it):
 * `even` on the Text, `evenWeb` in its style for a browser.
 */
export const even = { lineBreakStrategyIOS: 'push-out', textBreakStrategy: 'balanced' } as const;
export const evenWeb = Platform.OS === 'web' ? ({ textWrap: 'pretty' } as unknown as TextStyle) : null;
