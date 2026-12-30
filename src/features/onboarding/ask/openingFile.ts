import type { ImageSourcePropType } from 'react-native';

/** The welcome's photo as a file. A phone app has it already; the website is sent a lighter one (openingFile.web.ts), with a very small, soft one that is there at once. */
export const OPENING_FILE: { source: ImageSourcePropType; soft: string | null } = { source: require('../../../../assets/welcome/handshake.jpg'), soft: null };
