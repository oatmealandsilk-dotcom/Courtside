import { AppState, Platform } from 'react-native';

/**
 * iPhone: the person's music stops whenever CourtSide opens or comes back to the front, as Instagram's does (owner,
 * Nov 30: "Music should stop playing whenever the app is open like Instagram"; earlier that day, "Music or stuff
 * playing in background like YouTube music, should stop like instagrams"). Spotify, Apple Music, YouTube Music, a
 * podcast: it stops whether or not a clip is on screen, and it stays stopped (nothing of ours ever starts it again).
 * Started again while the app is open (Control Centre, AirPods, a watch), it plays on until the next open, or until a
 * clip of ours starts, which stops it as before (ClipVideo's 'doNotMix').
 *
 * How: the phone stops other apps' music when an app turns its sound on set not to mix with others. Each open sends
 * three settings in one go (expo-audio 57, node_modules/expo-audio/ios/AudioModule.swift):
 *   1. sound that does not mix: setAudioModeAsync, 'doNotMix' (setAudioMode, lines 754-822: .playback, no
 *      .mixWithOthers);
 *   2. turned on: setIsAudioActiveAsync(true) (setIsAudioActive, 741-752: setActive(true)). This is the moment the
 *      music stops;
 *   3. back to mixing at once: the setting voice notes leave behind (useVoiceRecorder's toSpeaker), and the same
 *      mixing expo-video sets whenever no clip plays (node_modules/expo-video/ios/VideoManager.swift, setAudioSession,
 *      118-166).
 *      Music only ever starts again by itself when the app that stopped it turns its sound off with
 *      notifyOthersOnDeactivation, which nothing here does; so it stays stopped, and anything the person starts later
 *      mixes with us, exactly as after a clip of ours stops today.
 * All three are sent at once, none waiting on the one before: expo-audio still runs them in this order, on one queue
 * (node_modules/expo-modules-core/ios/Core/Functions/AsyncFunctionDefinition.swift:20, a serial queue), so expo-video,
 * which rewrites the sound setting to mixing on every player event while nothing plays (VideoManager.swift 130-142),
 * has next to no moment to slip in between 1 and 2.
 *
 * Only an open: launched in front, or back from the background (home, another app, the lock screen, a notification).
 * Not Control Centre, Notification Centre, Siri, a call banner or a peek at the app switcher, which never leave the
 * front, so music started from Control Centre while in the app plays on. Never while a voice note is being recorded
 * (micInUse): step 1 would take the microphone away. If the phone says no (a call is on), nothing stops; step 3 still
 * leaves the sound as it is today.
 *
 * Android: expo-audio asks Android for the sound only when one of its own players plays (android AudioModule.kt,
 * requestAudioFocus, 143-184; setIsAudioActiveAsync only allows it, 238-250), so nothing stops there without playing
 * something: iPhone only. A browser cannot stop other apps' sound at all (stopMusicOnOpen.web.ts).
 */

const micHolders = new Set<object>();

/** A voice note's recorder has the microphone (true) or has let it go (false): music is never stopped meanwhile. */
export function micInUse(holder: object, inUse: boolean) {
  if (inUse) micHolders.add(holder);
  else micHolders.delete(holder);
}

function stopMusic() {
  if (micHolders.size > 0) return;
  try {
    // Loaded here, inside a try, so a build without it can never stop at launch.
    const audio = require('expo-audio') as typeof import('expo-audio');
    const quiet = () => undefined;
    // Not awaited between: each call reaches the phone as it is made, all three in this order (see above).
    void audio.setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' }).catch(quiet);
    void audio.setIsAudioActiveAsync(true).catch(quiet);
    void audio.setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(quiet);
  } catch {
    // Not in this build: the music is left as it was.
  }
}

let started = false;

/** Called once, as the app starts (app/_layout.tsx). */
export function stopMusicOnOpen() {
  if (Platform.OS !== 'ios' || started) return;
  started = true;
  // Opened behind the screen (the phone woke the app for a task): the person has not opened it yet.
  let away = AppState.currentState === 'background';
  AppState.addEventListener('change', (state) => {
    if (state === 'background') { away = true; return; }
    if (state === 'active' && away) { away = false; stopMusic(); }
  });
  if (!away) { stopMusic(); return; }
  // In case the phone was already in front by the time this ran and only said so quietly (no 'change' comes then).
  setTimeout(() => { if (away && AppState.currentState === 'active') { away = false; stopMusic(); } }, 1500);
}
