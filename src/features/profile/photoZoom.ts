/**
 * The profile picture, held (Dec 17, owner: "on profile though if you hold it it shuold zoom in like instagram
 * tiktok, snapchat"): pressing and holding the picture at the top of a profile brings up a big round copy of it in
 * the middle of the screen, over a dim, grown out of the small one's spot. It stays once the finger lifts, and a tap
 * anywhere puts it back (Dec 30, owner: "Clicking holding pfp should allow u to see it like on instagram"; letting go
 * used to put it away at once).
 *
 * This is the one place that says what is showing. HoldToZoomAvatar (on the profile pages), and FaceLink and HoldFace
 * (somebody's face anywhere else), open it; PhotoZoomHost (once, at the app's root, so it covers everything: the tab bar, a browser's sidebar) draws it.
 */
export interface PhotoZoomRect { x: number; y: number; width: number; height: number }

/** Whose picture, drawn as its small one is (see Avatar's own props). */
export interface ZoomedFace {
  name: string;
  seed: string;
  uri?: string;
  /** The small picture's own disc colour (the profile's brand or own tint), so a face with no photo grows as itself. */
  fill?: string;
  quiet?: boolean;
  grey?: boolean;
}

export interface PhotoZoom extends ZoomedFace {
  /** Each opening its own, so a second hold never picks up the last one's motion halfway. */
  id: number;
  /** Where the small picture is, in the window's own points (measureInWindow). */
  from: PhotoZoomRect;
  /** Opened by a screen reader's action rather than a hold: it starts on the big picture. */
  spoken?: boolean;
}

type State = { zoom: PhotoZoom | null; closing: boolean };

let state: State = { zoom: null, closing: false };
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: State) => { state = next; listeners.forEach((fn) => fn()); };

export const photoZoomState = (): State => state;
export const subscribePhotoZoom = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function openPhotoZoom(zoom: Omit<PhotoZoom, 'id'>) {
  set({ zoom: { ...zoom, id: nextId++ }, closing: false });
}

/** Puts it back (it shrinks to its spot, then goes). Nothing if it is not up. */
export function closePhotoZoom() {
  if (!state.zoom || state.closing) return;
  set({ zoom: state.zoom, closing: true });
}

/** The host, once the shrink back has finished: gone. Only the opening that finished, never a newer one. */
export function clearPhotoZoom(id: number) {
  if (state.zoom?.id === id) set({ zoom: null, closing: false });
}
