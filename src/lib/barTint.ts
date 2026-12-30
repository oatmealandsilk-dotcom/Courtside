/** Only a phone's browser has bars of its own to colour (barTint.web.ts). */
export function useBarTint() {}

/** A photo page's colours at its very top and foot, for those bars. Nothing in the app. */
export function barEdges(_top: string, _foot: string): object | undefined { return undefined; }

/** A dim drawn over the page that taps go through, `alpha` strong. Nothing in the app. */
export function barDim(_alpha: number): object | undefined { return undefined; }
