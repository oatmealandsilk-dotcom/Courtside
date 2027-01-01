import type { Post } from '@/data/types';

/** The card's way to ask a browser's clip where it is, and to send it elsewhere. */
export interface WebClipHandle { time: () => number; seek: (seconds: number) => void }

/** A clip playing in its card in a browser (WebCardClip.web.tsx). On a phone the card has the app's own player (ActivitiesList's CardClip). */
export function WebCardClip(_props: { handle?: React.MutableRefObject<WebClipHandle | null>; post: Post; live: boolean; ahead: boolean; onShown: () => void; onFailed: () => void }) {
  return null;
}
