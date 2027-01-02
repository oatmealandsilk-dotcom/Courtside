import { Keyboard, Platform } from 'react-native';
import { router } from 'expo-router';

import { isSheetPath, sheetOnTop } from '@/lib/goBack';

/*
 * A sheet opened while you are typing (Who was there, from New post's caption): an iPhone remembers which box had the
 * keyboard as the sheet came up and gives it back as the sheet closes, so the keys came up again over the rows you were
 * about to tap (owner, Jan 2: "When I close this chat should not be open"). Put away before the sheet opens, there is
 * nothing to give back, and the keys stay down until a box is tapped. A sheet with a box of its own still brings them up
 * for itself.
 *
 * The same goes for a page opened from a sheet (New post is one itself), and for Add location, which an iPhone slides up
 * the same way. Any other page keeps to its own ways.
 *
 * Phones only: in a browser the tap has already moved on from the box. Every page opened by a tap goes through the
 * router's push, so this is the one place it needs to be.
 */
if (Platform.OS !== 'web') {
  const push = router.push;
  router.push = ((...to: Parameters<typeof push>) => {
    // (Nothing here may ever stop a page from opening.)
    try {
      const href = to[0];
      const path = typeof href === 'string' ? href : href.pathname;
      const page = path.split(/[?#]/)[0];
      if (Keyboard.isVisible() && (isSheetPath(page) || page === '/pick-location' || sheetOnTop())) Keyboard.dismiss();
    } catch { /* the page opens all the same */ }
    return push(...to);
  }) as typeof push;
}
