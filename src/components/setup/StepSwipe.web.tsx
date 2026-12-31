import React from 'react';

/** The iPhone app's only (StepSwipe.tsx): a browser's own Back is the page's (useBrowserBack). */
export function StepSwipe({ children }: { onBack?: () => void; edgeOnly?: boolean; off?: boolean; ground?: string; children: React.ReactNode }) {
  return <>{children}</>;
}

export function useStaysPut(_stay = true): void {}

/** As StepSwipe.tsx's: read by the courts, on an iPhone only. */
export const EDGE = 40;
