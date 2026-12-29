import type { RefObject } from 'react';

/** The phones have no keyboard focus to look after: only a browser does (popUpFocus.web). */
export function usePopUpFocus(_box: RefObject<unknown>, _opts?: { keep?: boolean; into?: boolean; active?: boolean; escape?: () => void }) {}
