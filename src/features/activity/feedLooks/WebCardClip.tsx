import type { Post } from '@/data/types';

/** A clip playing in its card in a browser (WebCardClip.web.tsx). On a phone the card has the app's own player (ActivitiesList's CardClip). */
export function WebCardClip(_props: { post: Post; live: boolean; ahead: boolean; onShown: () => void; onFailed: () => void }) {
  return null;
}
