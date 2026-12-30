import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { loadAsync } from 'expo-font';
import { requireOptionalNativeModule } from 'expo-modules-core';
import Ionicons from '@expo/vector-icons/Ionicons';
// Each weight from its own folder: the package's front door brings in all
// eighteen Inter files (6 MB in the iPhone app), and only these four are used.
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';

const FONTS: Record<string, number | string> = { Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, ...Ionicons.font };

/** Whether every font below was in before the app first drew. */
let inEarly = false;
/**
 * On a phone, its fonts handed to it as the app's code loads (app/_layout.tsx brings this file in early), so they are
 * read while the rest of the code still loads (Dec 30). Asked for once the first screen had drawn, as before, the whole
 * app waited for them with nothing else to do. This is the very call the font package makes, made straight away for a
 * font whose file is already on the phone (all of them are); anything that does not come this way is loaded the usual
 * way, below.
 */
const early: Promise<unknown> | null = (() => {
  if (Platform.OS === 'web') return null;
  try {
    const loader = requireOptionalNativeModule<{ loadAsync(name: string, uri: string): Promise<void> }>('ExpoFontLoader');
    if (!loader) return null;
    const files = Object.entries(FONTS).map(([name, source]) => {
      const { localUri, uri } = Asset.fromModule(source);
      return [name, localUri ?? uri] as const;
    });
    if (files.some(([, file]) => !file.startsWith('file:'))) return null;
    return Promise.all(files.map(([name, file]) => loader.loadAsync(name, file))).then(() => { inEarly = true; }, () => undefined);
  } catch {
    return null;
  }
})();

/**
 * Whether the app's letters and icons are ready to draw. A font that cannot be had (a dropped connection) never holds
 * the app shut: then this is true too, and it opens with the system's letters in its place.
 */
export function useOpeningFonts(): boolean {
  const [ready, setReady] = useState(inEarly);
  useEffect(() => {
    if (ready) return undefined;
    let on = true;
    const done = () => { if (on) setReady(true); };
    (early ? early.then(() => loadAsync(FONTS)) : loadAsync(FONTS)).then(done, done);
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready;
}
