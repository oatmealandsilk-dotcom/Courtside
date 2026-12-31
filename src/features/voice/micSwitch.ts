import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getPermission, requestPermission } from '@/features/permissions/devicePermissions';
import { show as showToast } from '@/lib/toast';

/**
 * The microphone's switch in a chat (Dec 28, owner: "Should be easy to turn
 * off and on microphone permissions in the chat"). No app may change the
 * phone's own permission, only ask once and open Settings, so this is
 * CourtSide's own switch on top of it: off, chats never record, and one tap
 * brings it back. Kept on this device.
 */
const KEY = 'courtside.chatMicOff';
let off = false;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());
/** Done once the kept answer has been read: a recording waits for it, so a switch left off is off from the first touch. */
export const micSwitchRead: Promise<void> = AsyncStorage.getItem(KEY).then((kept) => { if (kept === '1') { off = true; tell(); } }).catch(() => undefined);
export const isMicOff = () => off;
// Switched in another tab of the same browser.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === KEY) { off = e.newValue === '1'; tell(); } });
}

function setOff(next: boolean) {
  off = next;
  tell();
  void (next ? AsyncStorage.setItem(KEY, '1') : AsyncStorage.removeItem(KEY)).catch(() => undefined);
}
const watch = (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; };

/** The phone (or browser) itself says no: where to change that, with a button straight there on a phone. */
export function sayMicBlocked() {
  if (Platform.OS === 'web') {
    showToast({ title: 'Your browser is blocking the microphone', body: 'Allow it from the icon beside the web address, then try again.', icon: 'mic-off-outline', long: true });
    return;
  }
  showToast({
    title: 'Microphone is off for CourtSide',
    body: 'Turn it on in Settings to send voice notes.',
    icon: 'mic-off-outline',
    action: { label: 'Settings', onPress: () => { void Linking.openSettings().catch(() => undefined); } },
  });
}

/** Whether the mic can record here, and the switch. `recheck` reads the phone's answer again (after it was asked). */
export function useMicSwitch(): { on: boolean; toggle: () => void; recheck: () => void } {
  const switchedOff = useSyncExternalStore(watch, () => off, () => off);
  const [blocked, setBlocked] = useState(false);
  const recheck = useCallback(() => { void getPermission('microphone').then((state) => setBlocked(state === 'denied')); }, []);
  // Read again each time the app comes back: it may have been changed in Settings meanwhile.
  useEffect(() => {
    recheck();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') recheck(); });
    return () => sub.remove();
  }, [recheck]);
  const on = !switchedOff && !blocked;
  const toggle = async () => {
    if (on) {
      setOff(true);
      showToast({ title: 'Microphone off in chats', body: 'Tap the mic to turn it back on.', icon: 'mic-off-outline' });
      return;
    }
    setOff(false);
    let state = await getPermission('microphone');
    // Never asked yet: the phone's own question comes now, rather than in the middle of a hold.
    if (state === 'undetermined') state = await requestPermission('microphone');
    // Android calls it refused for good after one closed question, when it may well ask again: so it is asked, and
    // only a second no leads to Settings.
    else if (state === 'denied' && Platform.OS === 'android') {
      const again = await requestRecordingPermissionsAsync().catch(() => null);
      if (again?.granted) state = 'granted';
    }
    setBlocked(state === 'denied');
    if (state === 'granted') showToast({ title: 'Microphone on', body: 'Hold the mic to record, let go to send.', icon: 'mic-outline' });
    else if (state === 'denied') sayMicBlocked();
  };
  return { on, toggle: () => { void toggle(); }, recheck };
}
