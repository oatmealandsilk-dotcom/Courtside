import React from 'react';

/** The iPhone app's only (StepSwipe.tsx): a browser's own Back is the page's (useBrowserBack). */
export function StepSwipe({ children }: { onBack?: () => void; edgeOnly?: boolean; ground?: string; children: React.ReactNode }) {
  return <>{children}</>;
}

export function useStaysPut(_stay = true): void {}
