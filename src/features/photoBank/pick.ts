import { router } from 'expo-router';

import type { PickedPhoto } from './bank';

/**
 * "Pick a photo" opens as a sheet over the page that asked (app/pick-photo), and hands the photo straight back to it here,
 * the way "Add session stats" does (features/activity/sessionPicker). Null: closed without picking.
 */
interface Ask { title?: string; /** A line under it: who will see what is picked. */ line?: string; done: (photo: PickedPhoto | null) => void }
let pending: Ask | null = null;

export function pickFromBank(options: { title?: string; line?: string } = {}): Promise<PickedPhoto | null> {
  pending?.done(null);
  return new Promise((done) => {
    pending = { title: options.title, line: options.line, done };
    router.push('/pick-photo');
  });
}

export function takePhotoAsk(): Ask | null {
  const p = pending;
  pending = null;
  return p;
}
