import { Platform } from 'react-native';

/** Where the switch is, in the words of the phone in hand (Android keeps Contacts one step deeper, under Permissions). */
export const SETTINGS_LINE = Platform.OS === 'android'
  ? 'Open Settings, tap Permissions, then Contacts, then Allow. Then come back.'
  : 'Turn on Contacts for CourtSide in your phone’s Settings, then come back.';
