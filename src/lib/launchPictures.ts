import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';

import type { LaunchLook } from '@/lib/launchLook';

/*
 * iOS's two saved pictures of the launch screen, given the look picked by the app's code (Dec 14, owner:
 * "opening the app sometimes shows like a dark black screen before it goes green").
 *
 * The first thing shown after the icon is tapped is a picture iOS saved earlier: the green one while the
 * phone is in light mode, the near-black one while it is in dark mode. On iPhone builds 30 and 31 the app's
 * native module should write the look picked over both (modules/launch-look) and never does: its check for
 * telling the two apart was made for the white look before them, and the green one is too close to the dark
 * one for it. So a light court on a phone in dark mode opened near-black and then turned green (and Night
 * on a phone in light mode the other way round). The fix is native and needs a new store build; until then
 * this does the same job by update, on those two builds only (PICTURES_BY_CODE in src/lib/launchLook.ts):
 * iOS's own picture of the look picked is copied over its other one.
 *
 * Nothing is drawn or made up here: what goes in is always one of iOS's own two pictures, whole. Both are
 * kept in the app's own folder, to put back when the launch follows the phone again (Match phone, signing
 * out). Anything other than exactly two pictures of one size, one green and one near-black, and nothing is
 * touched: the launch stays as it was. iOS draws new pictures, under new names, with every app update, so
 * the first open after one is still by the phone's mode, and the next is right again.
 *
 * To take it away: LAUNCH_SNAPSHOTS to 'off' by update, which puts iOS's own pictures back. Only taking this
 * code out would leave the copies in their place until iOS draws its pictures again.
 */

/** Which of iOS's two pictures is for the phone's light mode and which for its dark mode. */
type Pair = Record<LaunchLook, File>;

const library = (...path: string[]) => new Directory(Paths.document.parentDirectory, 'Library', ...path);
const iosFolder = () => library('SplashBoard', 'Snapshots', 'co.courtside.app - {DEFAULT GROUP}');
const ourFolder = () => library('Application Support', 'CourtSideLaunchPictures');
/** iOS's own picture of a look, as it was before anything was written over it. */
const own = (look: LaunchLook) => new File(ourFolder(), `${look}.ktx`);
/** The names of the pictures those copies were made from: a name not in it is one iOS has drawn since. */
const note = () => new File(ourFolder(), 'names.json');

/** iOS's pictures; null unless there are exactly two. */
function iosPictures(): [File, File] | null {
  const folder = iosFolder();
  if (!folder.exists) return null;
  const files = folder.list().filter((f): f is File => f instanceof File && f.name.endsWith('.ktx'));
  return files.length === 2 ? [files[0], files[1]] : null;
}

/** Which is which, as noted when the copies were made; null where iOS has drawn its pictures again since, or never noted. */
function noted(pictures: [File, File] | null): Pair | null {
  if (!pictures || !note().exists) return null;
  let names: Partial<Record<LaunchLook, string>>;
  try {
    names = JSON.parse(note().textSync());
  } catch {
    // Cut short as it was written, which is before any picture is: they are iOS's own still.
    return null;
  }
  const light = pictures.find((f) => f.name === names.light);
  const dark = pictures.find((f) => f.name === names.dark);
  return light && dark && light !== dark ? { light, dark } : null;
}

/** The pictures begin alike: the same format and the same size (both stand in the first 64 bytes), so one can stand in for the other. */
function sameKind(a: File, b: File): boolean {
  const [x, y] = [a, b].map((f) => f.bytesSync().subarray(0, 64));
  return x.length === 64 && x.every((byte, i) => byte === y[i]);
}

const BASE83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
/** The longest a picture's colour is waited for: a picture expo-image cannot read never answers at all. */
const COLOUR_WAIT_MS = 5000;

/** Which look a picture is, by its average colour (a blurhash of one part is just that, in its last four characters); null: neither. */
async function lookOf(picture: File): Promise<LaunchLook | null> {
  const hash = await Promise.race([
    Image.generateBlurhashAsync(picture.uri, [1, 1]),
    new Promise<null>((resolve) => { setTimeout(() => resolve(null), COLOUR_WAIT_MS); }),
  ]);
  if (hash?.length !== 6) return null;
  let colour = 0;
  for (const c of hash.slice(2)) colour = colour * 83 + BASE83.indexOf(c);
  const [r, g, b] = [colour >> 16, (colour >> 8) & 255, colour & 255];
  if (Math.max(r, g, b) < 45) return 'dark';
  return g > 70 && g < 120 && g > r + 30 && g > b + 20 ? 'light' : null;
}

/** Whether both of iOS's pictures already carry `look`, so the next launch opens in it from its first frame. */
export function picturesCarry(look: LaunchLook): boolean {
  try {
    const pair = noted(iosPictures());
    const want = pair && own(look).md5;
    return !!pair && !!want && pair.light.md5 === want && pair.dark.md5 === want;
  } catch {
    return false;
  }
}

/** The last one asked for: the next waits for it, so a picture is never read while another look is going over it. */
let last: Promise<unknown> = Promise.resolve();
/** Gives both of iOS's pictures `look` (null: each its own again). False where it could not be done: the launch then stays by the phone's mode. */
export function givePicturesLook(look: LaunchLook | null): Promise<boolean> {
  const done = last.then(() => give(look));
  last = done;
  return done;
}

async function give(look: LaunchLook | null): Promise<boolean> {
  try {
    // The launch follows the phone and nothing was ever written (everyone but the admins): iOS's folder is not even looked at.
    if (!look && !note().exists) return false;
    const pictures = iosPictures();
    let pair = noted(pictures);
    if (!pair) {
      if (!pictures || !look) return false;
      const looks = [await lookOf(pictures[0]), await lookOf(pictures[1])];
      const light = pictures[looks.indexOf('light')];
      const dark = pictures[looks.indexOf('dark')];
      if (!light || !dark || !sameKind(light, dark)) return false;
      // The copies and the note first, so whatever happens after, iOS's own can be put back.
      ourFolder().create({ intermediates: true, idempotent: true });
      if (note().exists) note().delete();
      own('light').write(light.bytesSync());
      own('dark').write(dark.bytesSync());
      note().write(JSON.stringify({ light: light.name, dark: dark.name }));
      pair = { light, dark };
    }
    for (const mode of ['light', 'dark'] as const) {
      const from = own(look ?? mode);
      if (pair[mode].md5 !== from.md5) pair[mode].write(from.bytesSync());
    }
    return true;
  } catch {
    return false;
  }
}
