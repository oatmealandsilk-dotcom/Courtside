import type { ViewStyle } from 'react-native';

import type { OwnPhoto } from '@/features/posts/ownPhoto';

/** A phone photographs the page as it is drawn: nothing needs cutting (the browser twin, CutPhoto.web.tsx). */
export const CUTS = false;
export function CutPhoto(_: { photo: OwnPhoto; lean: number; style: ViewStyle; onDone: () => void }) { return null; }
