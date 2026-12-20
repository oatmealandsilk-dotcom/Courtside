import { Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

import { setSoundMuted } from './sound';

/**
 * The volume buttons turn the sound on (Dec 20, owner: "when I'm turning up and down the volume, it's not actually
 * turning the sound on"), as Instagram's do: a clip playing muted, whether muted by its speaker button or because the
 * person's own music was playing (ClipVideo's yieldsToMusic), gets its sound back the moment either volume button is
 * pressed. Every clip shares one sound switch (./sound), so the next clip has sound too.
 *
 * The buttons are only seen through the native VolumeKeys module (modules/volume-keys), which iPhone builds carry
 * from the next App Store build on. An older build, Android and the browser have no module, so this does nothing
 * there and the speaker button stays the way to turn the sound on.
 */
type Native = { addListener(event: 'onVolume', listener: (e: { volume: number }) => void): EventSubscription };

let started = false;

/** Called once at launch. Never throws. */
export function listenToVolumeKeys() {
  if (started || Platform.OS !== 'ios') return;
  started = true;
  let native: Native | null = null;
  try { native = requireOptionalNativeModule<Native>('VolumeKeys'); } catch { native = null; }
  if (!native) return;
  try {
    native.addListener('onVolume', () => setSoundMuted(false));
  } catch {
    // A build whose module will not listen: the speaker button still works.
  }
}
