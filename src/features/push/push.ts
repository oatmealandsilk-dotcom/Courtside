import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Device from '@/lib/device';
import Constants from 'expo-constants';
import { supabase } from '@/lib/supabase';
import { reportError } from '@/lib/crashReporting';
import { heardAlert } from '@/features/messages/incoming';
import { held } from '@/features/notifications/held';
import { FIND_PLAYERS, whereAlert, type Alert, type Place } from '@/features/notifications/whereTo';
import { setUpNotificationChannels } from '@/features/push/channels';
import { STILL_PLAYING_ALERT } from '@/features/activity/liveSession';

/**
 * Push notifications: alerts on the phone's lock screen for likes, replies,
 * follows and messages. The phone asks once for permission; if it is given,
 * the phone's push address is saved with the account, and the database sends
 * alerts through Expo's push service whenever something is filed for you.
 * A tap on an alert opens the thing it is about.
 *
 * Needs the app's Expo project id (EAS_PROJECT_ID); without it, or on the
 * web, or in the simulator, it quietly does nothing.
 */

// An alert that arrives while the app is open still shows as a banner. One
// about a message (it opens a chat) shows as the app's own banner instead
// (MessageBanner), never the phone's as well: heardAlert drops it if the
// message already came in live, so one message is one banner. Whenever the
// app's banner can't show it (a story or the camera is up, the tutorial, the
// app half-hidden behind Control Center or the app switcher), heardAlert
// says so and the phone's shows as before, so a message is never silent.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const { title, body, data } = notification.request.content;
      const href = typeof data?.href === 'string' ? data.href : '';
      const chat = href.startsWith('/messages/') ? href.slice('/messages/'.length).split(/[/?#]/)[0] : '';
      if (chat && heardAlert(chat, title ?? '', body ?? '')) {
        return { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
      }
      // "Still playing?" with the app open: the app's own note asks it (components/session/StillPlaying), never the phone's as well.
      if (notification.request.identifier === STILL_PLAYING_ALERT) {
        return { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
      }
      return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
    },
  });
}

let currentToken: string | null = null;
/** When putting this phone's address on the account last went wrong (no connection, say). */
let failedAt = 0;
/** The same address, kept on the phone from one open to the next, so logging out always knows which one to take off. */
const ADDRESS_KEY = 'courtside-push-address';
/** An address the server could not be asked to take off (no connection), kept so the next log out asks again: the phone may have been put back on it since. */
const LEFT_KEY = 'courtside-push-address-left';

export type PushState = 'on' | 'off' | 'unavailable';

/**
 * Asks once for permission (the phone never asks twice), then saves this
 * phone's push address to the account. `ask: false` never asks: it only saves
 * the address if alerts are already allowed (with the "why turn on alerts"
 * card on, alertsWhy.ts, the question waits for that card's own button).
 */
export async function registerForPush({ ask = true }: { ask?: boolean } = {}): Promise<PushState> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice || !supabase) return 'unavailable';
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId
      ?? (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
    if (!projectId) return 'unavailable';
    // Android: its alert channels first (Android 13 shows the alerts question only once one exists).
    await setUpNotificationChannels();
    let { status } = await Notifications.getPermissionsAsync();
    if (status === 'undetermined' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'off';
    // A log out still being finished goes first, so it never takes off what is put on here.
    await forgetting?.done;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await AsyncStorage.setItem(ADDRESS_KEY, token).catch(() => undefined);
    const { error } = await supabase.rpc('save_push_token', { t: token, p: Platform.OS });
    if (error) throw error;
    currentToken = token;
    await AsyncStorage.removeItem(LEFT_KEY).catch(() => undefined);
    return 'on';
  } catch (error) {
    failedAt = Date.now();
    // An Android build made without Firebase's file (google-services.json) cannot
    // have a push address; that is a setup step, not a crash, so it is filed once
    // per install rather than on every launch (it buried real crashes).
    if (Platform.OS === 'android' && /FirebaseApp is not initialized|google-services|Default FirebaseApp/i.test(error instanceof Error ? error.message : String(error))) {
      const filed = await AsyncStorage.getItem(NO_FIREBASE_KEY).catch(() => null);
      if (!filed) { void AsyncStorage.setItem(NO_FIREBASE_KEY, '1').catch(() => undefined); void reportError(error, { where: 'push setup (no Firebase in this Android build)' }); }
      return 'unavailable';
    }
    void reportError(error, { where: 'push setup' });
    return 'unavailable';
  }
}

/** After one that went wrong, coming back to the app tries again no sooner than this. */
const TRY_AGAIN_MS = 10 * 60_000;
/**
 * The app is back in front: alerts allowed meanwhile in the phone's own Settings start now. The phone tells nobody, and
 * this was only looked at as the app opened, so they said "on" and none came until it was closed for good and opened
 * again. Nothing to do while this phone's address is on the account already, and never a question.
 */
export async function registerIfAllowedNow(): Promise<void> {
  if (currentToken || Date.now() - failedAt < TRY_AGAIN_MS) return;
  await registerForPush({ ask: false });
}

const NO_FIREBASE_KEY = 'courtside-push-no-firebase';
/** The last alert tap that was opened, kept across the app reloading itself for an instant update. */
const LAST_TAP_KEY = 'courtside-last-push-tap';

let forgetting: { asked: Promise<boolean>; done: Promise<void> } | null = null;

/**
 * Signing out: this phone stops getting that account's alerts. Waited for only as far as the server's answer: what the
 * phone still has to do by itself holds up no log out.
 */
export async function forgetPushToken(): Promise<void> {
  if (!supabase) return;
  if (!forgetting) {
    const asked = takeAddressOff();
    const mine = { asked, done: asked.then(letGo).finally(() => { if (forgetting === mine) forgetting = null; }) };
    forgetting = mine;
  }
  await forgetting.asked;
}

/** Whether the address came off the account. True too when there was none. */
async function takeAddressOff(): Promise<boolean> {
  const address = currentToken ?? await AsyncStorage.getItem(ADDRESS_KEY).catch(() => null) ?? await AsyncStorage.getItem(LEFT_KEY).catch(() => null);
  currentToken = null;
  if (!address) return true;
  let off = false;
  try {
    const { data, error } = await supabase!.from('push_tokens').delete().eq('token', address).select('token');
    off = !error && !!data?.length;
  } catch { /* not taken off */ }
  await (off ? AsyncStorage.removeItem(LEFT_KEY) : AsyncStorage.setItem(LEFT_KEY, address)).catch(() => undefined);
  return off;
}

/**
 * Not taken off (no connection, say): the phone itself takes no alerts until someone logs in and it registers again. The
 * library, left on, would register it by itself at the next open. An Android phone needs a connection for this too, so the
 * address is only forgotten once it is done: until then the next open tries again.
 */
async function letGo(off: boolean): Promise<void> {
  try {
    if (!off) {
      await Notifications.setAutoServerRegistrationEnabledAsync(false);
      await Notifications.unregisterForNotificationsAsync();
    }
    await AsyncStorage.removeItem(ADDRESS_KEY);
  } catch { /* tried again at the next open */ }
}

/** When an alert arrived, in milliseconds: an iPhone says it in seconds, Android in milliseconds. */
const arrivedAt = (date: unknown): number | undefined => (typeof date !== 'number' || !Number.isFinite(date) || date <= 0 ? undefined : date < 1e12 ? date * 1000 : date);

/**
 * A tap on an alert opens what it is about — also when the tap is what opened
 * the app. Where that is, is worked out from the alert's address and its words
 * at the moment of the tap, the same way as its row on the Notifications page
 * (features/notifications/whereTo whereAlert): the server keeps sending
 * addresses every version of the app has, and this version turns one into the
 * better page here (a comment, its place among the comments; several workouts,
 * their list).
 *
 * `goTo` (features/notifications/goTo) is handed over by the app's shell, not
 * asked for here: the store asks this file for the phone's push address, so
 * asking for the opener too made the two wait for each other in a circle.
 */
export function listenForPushTaps(goTo: (to: Place, how: { launch: boolean }) => void): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const since = Date.now();
  let opened: string | null = null;
  const open = async (response: Notifications.NotificationResponse | null) => {
    const content = response?.notification.request.content;
    const identifier = response?.notification.request.identifier;
    const alert: Alert = { href: content?.data?.href, title: content?.title, body: content?.body, identifier, at: arrivedAt(response?.notification.date) };
    // An alert with nowhere to go only opens the app.
    if (!whereAlert(alert, {})) return;
    // One tap is its alert's name plus when that alert arrived. The name alone
    // is not enough: training-plan reminders reuse theirs every week
    // (courtside-plan-0 is every Monday), and next Monday's tap must still open.
    const id = identifier ? `${identifier}@${response?.notification.date ?? ''}` : null;
    // At launch the same tap can arrive both ways (asked for, and as an event): it opens one page.
    if (id && id === opened) return;
    opened = id;
    // An instant update reloads the app, and Android then hands the tap that
    // opened it over again: the old alert's page opened a second time, a moment
    // after the update. The tap last opened is kept on the phone, and one seen
    // before is not opened again (harmless on an iPhone, which can do the same).
    if (id) {
      const last = await AsyncStorage.getItem(LAST_TAP_KEY).catch(() => null);
      if (last === id) return;
      void AsyncStorage.setItem(LAST_TAP_KEY, id).catch(() => undefined);
    }
    try { Notifications.clearLastNotificationResponse(); } catch { /* an older build */ }
    // Opened the one way every notification opens its page (goTo): an alert
    // about the chat, the post or the thread already in front leaves it where
    // it is, rather than stacking a second copy of it that Back then lands on,
    // and the tabs are moved to, never pushed. (A browser has no alerts to
    // tap: push.web.ts.)
    const go = (launch: boolean) => {
      const to = whereAlert(alert, held());
      // One meaning Home or Community is left alone at launch: the app opens on its own start page (Community, see
      // startTab), and no alert sent today points at Home.
      if (to && !(launch && (to.href === '/' || to.href === FIND_PLAYERS))) goTo(to, { launch });
    };
    // The tap that opened the app waits a beat while its pages are set up.
    // With the app already running the page opens at once: waiting let
    // the clip on Home start again, with sound, before the page covered it.
    if (Date.now() - since < 2000) setTimeout(() => go(true), 300);
    else go(false);
  };
  void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener((response) => { void open(response); });
  return () => sub.remove();
}
