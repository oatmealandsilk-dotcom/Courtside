/**
 * Characters that draw nothing: every kind of space, the zero-width ones and the marks beside them (joiners, direction
 * marks, variation selectors), and the "blank letters" people paste to show no name (U+3164, U+2800). With the three
 * groups past U+FFFF (shorthand and music marks, tags), it is Unicode's own list of what is never drawn (sweep Dec 30).
 */
const UNSEEN = /[\s\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0000}-\u{E0FFF}]/gu;

/**
 * Whether a name shows as nothing at all: `trim` leaves a zero-width space in, so a name of two of them saved, and that
 * person had none on their page (sweep Dec 29). Only ever to ask "is this empty?", never to clean a name: some emoji, and
 * Persian and Hindi names, need the joiners inside them.
 */
export const looksEmpty = (text: string): boolean => !text.replace(UNSEEN, '');
