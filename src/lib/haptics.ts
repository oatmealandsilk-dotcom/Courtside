import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Small, deliberately quiet haptics, on the phone's own engine.
 *
 * iOS shapes these — a light tap, a soft double-beat — rather than running
 * the motor for a set time, which is what made the old ones feel like a
 * phone call. The browser has only a plain buzz; it gets the shortest one.
 *
 * Rule of thumb: fire on a commitment, never on navigation. A like, a save,
 * a vote, a sent message. Not scrolling, not opening a screen. Haptics stop
 * reading as feedback the moment they become constant.
 */
const web = Platform.OS === 'web';
const android = Platform.OS === 'android';
const canBuzz = web && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/*
 * Android (Oct 5): the phone's own touch feedback, the same ticks and clicks
 * its keyboard and switches give, which also follows the person's own
 * touch-feedback setting. The iPhone-style calls ran the vibration motor for
 * a fixed 50 ms there instead: every like was the "phone call" buzz this
 * file exists to avoid. Each feel names a stand-in for older phones that do
 * not have it (Confirm and Reject arrived in Android 11).
 */
type AndroidFeel = { feel: Haptics.AndroidHaptics; older?: Haptics.AndroidHaptics };
const feelAndroid = ({ feel, older }: AndroidFeel) => Haptics.performAndroidHapticsAsync(feel)
  .catch(() => (older ? Haptics.performAndroidHapticsAsync(older) : undefined));

/**
 * A browser refuses to buzz before the page's first tap and logs an error each time it is asked
 * (a message banner dropping in on a page just opened did that). So it is only asked for a real
 * buzz (0 means none), once the person has touched the page.
 */
const mayBuzz = (fallback: number | number[]) => {
  if (!canBuzz || fallback === 0) return false;
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return !activation || activation.hasBeenActive;
};

/** Above 0 while `quietly` runs: no buzz at all. */
let hushed = 0;

/**
 * Runs `work` with every buzz in it left out. For an action whose button already buzzed on the tap and whose
 * own work runs a moment later (a quick Follow's, useQuickFollow): without this the phone buzzed twice.
 */
export function quietly(work: () => void) {
  hushed += 1;
  try { work(); } finally { hushed -= 1; }
}

function run(work: () => Promise<void>, fallback: number | number[], onAndroid?: AndroidFeel | null) {
  if (hushed > 0) return;
  try {
    if (web) { if (mayBuzz(fallback)) navigator.vibrate(fallback); return; }
    if (android && onAndroid !== undefined) { if (onAndroid) void feelAndroid(onAndroid).catch(() => undefined); return; }
    void work().catch(() => undefined);
  } catch {
    // A device that refuses to vibrate is never worth an error.
  }
}

const A = Haptics.AndroidHaptics;

/** Something was toggled on: a like, a save, an upvote. One light tap — crisper than soft, nowhere near a buzz. */
export const tap = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 9, { feel: A.Context_Click });

/** Something was toggled back off. The faintest tick there is. */
export const untap = () => run(() => Haptics.selectionAsync(), 5, { feel: A.Clock_Tick });

/**
 * A date wheel passing a row, the click of the phone's own date picker
 * (Oct 17, the birthday wheel). No buzz in a browser: one per row would rattle.
 */
export const tick = () => run(() => Haptics.selectionAsync(), 0, { feel: A.Clock_Tick });

/** Something left the device: a message sent, a post published. A gentle thud. */
export const commit = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), 10, { feel: A.Confirm, older: A.Context_Click });

/**
 * A like landing, a send going through. One soft tap — the rounded one, not
 * the sharp one — which is what Instagram's like actually is. The two-beat
 * "success" pattern read as a buzz, so it is gone.
 */
export const reward = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 9, { feel: A.Confirm, older: A.Context_Click });

/**
 * A week's promise filling under the finger, day by day (HoldToPromise): the first days are light, the last ones firm.
 * Android has no strengths, so its later days use the fuller click.
 */
export const promiseDay = (day: number) => run(
  () => Haptics.impactAsync(day <= 2 ? Haptics.ImpactFeedbackStyle.Light : day <= 4 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Heavy),
  4 + day * 2,
  { feel: day <= 3 ? A.Clock_Tick : A.Context_Click },
);

/** The promise made, or kept: a light tap for one or two days, a firm one for up to five, and a second beat after it for six or seven. */
export const promised = (days: number) => {
  const beat = (feel: Haptics.ImpactFeedbackStyle) => run(() => Haptics.impactAsync(feel), 0, { feel: A.Confirm, older: A.Context_Click });
  if (web) { run(() => Promise.resolve(), days >= 6 ? [0, 26, 70, 16] : 8 + days * 3); return; }
  beat(days <= 2 ? Haptics.ImpactFeedbackStyle.Light : days <= 5 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Heavy);
  if (days >= 6) setTimeout(() => beat(Haptics.ImpactFeedbackStyle.Medium), 140);
};

/**
 * Something arrived for you while the app is open: a message banner dropping
 * in. The soft tap the phone gives its own banners. A browser stays still: a
 * buzz out of nowhere on a web page reads as a fault.
 */
export const arrive = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), 0, { feel: A.Clock_Tick });

/**
 * The new tab bar's capsule settling on the tab it was sent to (iOS 26's own bar gives the same soft
 * tap as its lens lands). A browser stays still.
 */
export const landed = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), 0, { feel: A.Clock_Tick });

/** Something went wrong and the person needs to notice. */
export const reject = () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning), [0, 18, 50, 18], { feel: A.Reject, older: A.Long_Press });

/**
 * An "are you sure?" card appearing (see ConfirmHost). A light tap; the
 * phone's warning beat when a yes would delete something or cut someone off,
 * so the hand feels the difference before the eye reads it.
 */
export const asking = (serious: boolean) => run(
  () => (serious ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  serious ? [0, 12, 40, 12] : 9,
  serious ? { feel: A.Reject, older: A.Long_Press } : { feel: A.Context_Click },
);
