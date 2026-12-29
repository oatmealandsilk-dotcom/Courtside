import { Platform } from 'react-native';

/**
 * A picture that opens when tapped, for a screen reader. The website draws nothing for "imagebutton" (react-native-web
 * leaves the role out), so there it was a nameless kind of thing that Space did nothing on: a plain button instead.
 */
export const PICTURE_BUTTON = Platform.OS === 'web' ? 'button' : 'imagebutton';

/** Someone's words, ready for another sentence after them: "Any 3.5?" stays, "See you there" gets its full stop. */
export const asSentence = (words: string) => {
  const said = words.trim();
  return /[.!?…]$/.test(said) ? said : `${said}.`;
};
