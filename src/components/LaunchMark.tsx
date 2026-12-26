import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, PixelRatio, Platform, StyleSheet, Text, View, useWindowDimensions, type TextLayoutEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { font, wordmarkFont } from '@/theme';
import { LAUNCH_FADE_MS, launchHiddenAt, launchShowing, whenLaunchHidden } from '@/lib/launchSplash';
import { BRAND, LINE as LINE_SHAPE, PICTURE } from '@/components/launchPicture';
import { ANDROID_C, LINE_C, MARK_C, PICTURE_C, SPLASH_C_COLORS, SPLASH_C_DARK_COLORS } from '@/components/launchPictureC';
import { BEIGE_LAUNCH, GREEN_DARK_LOOK, GREEN_LIGHT_LOOK, NEW_LAUNCH_LIGHT, NEW_SPLASH, OLD_LIGHT_LOOK, type LaunchColors } from '@/lib/splashLook';
import { onPhoneAppearance, phoneDark } from '@/lib/phoneAppearance';
import { launchLookNow, type LaunchLook } from '@/lib/launchLook';

/*
 * The launch picture's logo, name and line, drawn (not a picture) at exactly
 * the place and size the phone's launch picture shows them on this screen, in
 * whatever colours are given (Oct 4, owner: the theme fade with nothing moving
 * and nothing missing, on any phone). The launch picture is 1284 × 2778 and the
 * phone draws it to cover the screen; every shape here is in that picture's
 * pixels (assets/splash.png) and is carried through that same cover fit.
 * Drawn shapes appear on the first frame, where a picture loads a moment later.
 *
 * The shapes are the picture's own (Oct 7, owner: "the courtsides don't match
 * up exactly"). Until then the name was set in Inter Bold, but the picture sets
 * it in an Arial-like bold the app does not carry, so the letters changed shape
 * at the hand-off however well the size and place were measured. Now the logo,
 * the name and the line are cut from the picture itself, following its edges to
 * a fraction of a pixel (scripts/trace-launch-picture.py writes launchPicture.ts),
 * so the cream hands over to exactly the same letters in your theme's colours.
 * A new launch picture needs that script run again, in the same build.
 * The line is drawn in the theme's launchLine: on the cream court that is the
 * picture's own grey, so there the hand-off changes nothing at all.
 *
 * Only a different line (while a newer version downloads) is set as text, in
 * Inter Bold, on the picture's line: caps 2461.0–2487.0, 35.6 px, tracking
 * 0.09 em, on the middle. iOS adds the letter spacing after the last letter
 * too, which put a centred line half a spacing off; typeAt puts that half back.
 * Apple's text engine can also round a line's depth below the baseline to a
 * whole point at these sizes (up to half a point, 1.5 px on an iPhone 16 Pro),
 * so the line reports where its baseline really landed and is set by that, not
 * by the font's sums (useDrawnBaseline).
 */
const PIC_W = PICTURE.width;
const PIC_H = PICTURE.height;
/** The picture's own line; any other line is set as text. */
const PICTURE_LINE = 'Growing the game';
// The text line: size and baseline in picture pixels, tracking in ems, and where
// the middle of the line sits (the picture's own middle is 642).
const LINE = { size: 35.6, tracking: 0.09, baseline: 2486.95, centre: 642.1 };
// Inter's ascent and descent (2048 units to the em) and the line height used. iOS
// centres the letters in a line taller than the font's own, half the extra above.
const ASCENT = 1984 / 2048;
const DESCENT = 494 / 2048;
const LINE_HEIGHT = 1.2105;

/** Where the font's own sums put the baseline, down from the top of the line's box. */
const baselineBySums = (fontSize: number) => (ASCENT + (LINE_HEIGHT - ASCENT - DESCENT) / 2) * fontSize;

/**
 * Where each size of line has been seen to put its baseline, kept for the app's whole run, so a
 * later copy (the curtain, the cream cover after a sign-in) starts in the right place on its first frame.
 */
const drawnBaselines = new Map<string, number>();

/**
 * Where this line's baseline really sits in its box, once the phone has laid it out (a frame in,
 * under the cover); the font's sums until then. A reading more than a point from the sums is
 * not a rounding, so it is left alone (Oct 5).
 */
function useDrawnBaseline(fontSize: number) {
  const key = fontSize.toFixed(2);
  const [seen, setSeen] = useState<{ key: string; at: number }>();
  const at = seen?.key === key ? seen.at : drawnBaselines.get(key);
  const onTextLayout = (event: TextLayoutEvent) => {
    const first = event.nativeEvent.lines[0];
    if (!first) return;
    const drawn = first.y + first.ascender;
    if (!(Math.abs(drawn - baselineBySums(fontSize)) <= 1)) return;
    drawnBaselines.set(key, drawn);
    setSeen((was) => (was?.key === key && Math.abs(was.at - drawn) < 0.01 ? was : { key, at: drawn }));
  };
  return { at: at ?? baselineBySums(fontSize), onTextLayout };
}

/** The style that puts one line of the picture's type on its measured baseline and middle. */
function typeAt(spec: { size: number; tracking: number; baseline: number; centre: number }, s: number, oy: number, drawnBaseline: number) {
  const fontSize = spec.size * s;
  const letterSpacing = spec.tracking * fontSize;
  const shift = (spec.centre - PIC_W / 2) * s + (Platform.OS === 'ios' ? letterSpacing / 2 : 0);
  return {
    top: oy + spec.baseline * s - drawnBaseline,
    left: shift,
    right: -shift,
    fontSize,
    lineHeight: fontSize * LINE_HEIGHT,
    letterSpacing,
  };
}

/**
 * One box of the launch picture (x, y, width, height in its pixels), drawn over exactly the place the
 * phone's picture shows it: the picture is scaled by `s` and its top left sits at (ox, oy).
 *
 * The phone lays every view out on whole screen pixels, rounding a box that falls between them, where
 * the launch picture itself sits wherever the scaling puts it, between pixels too. A box on its own
 * place would be moved by up to half a pixel, and the shapes in it with it. So the box is widened out
 * to the nearest whole pixels, and its window onto the picture (the viewBox) widened by the same, which
 * leaves every shape exactly where the picture has it.
 */
function PictureBox({ view, s, ox, oy, label, children }: { view: readonly number[]; s: number; ox: number; oy: number; label: string; children: React.ReactNode }) {
  const [x, y, w, h] = view;
  const px = PixelRatio.get();
  const left = Math.floor((ox + x * s) * px) / px;
  const top = Math.floor((oy + y * s) * px) / px;
  const width = Math.ceil((ox + (x + w) * s) * px) / px - left;
  const height = Math.ceil((oy + (y + h) * s) * px) / px - top;
  const seen = [(left - ox) / s, (top - oy) / s, width / s, height / s].join(' ');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ position: 'absolute', left, top, width, height }}>
      <Svg width={width} height={height} viewBox={seen} preserveAspectRatio="none">{children}</Svg>
    </View>
  );
}

function PictureLaunchMark({ ink, faint, line = PICTURE_LINE }: { ink: string; faint: string; line?: string }) {
  const { width: W, height: H } = useWindowDimensions();
  const s = Math.max(W / PIC_W, H / PIC_H);
  const ox = (W - PIC_W * s) / 2;
  const oy = (H - PIC_H * s) / 2;
  const tagline = useDrawnBaseline(LINE.size * s);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <PictureBox view={BRAND.view} s={s} ox={ox} oy={oy} label="CourtSide">
        <Path d={BRAND.mark} fill={ink} fillRule="evenodd" />
        <Path d={BRAND.name} fill={ink} fillRule="evenodd" />
      </PictureBox>
      {line === PICTURE_LINE ? (
        <PictureBox view={LINE_SHAPE.view} s={s} ox={ox} oy={oy} label={line}>
          <Path d={LINE_SHAPE.d} fill={faint} fillRule="evenodd" />
        </PictureBox>
      ) : (
        <Text allowFontScaling={false} onTextLayout={tagline.onTextLayout} style={[styles.line, typeAt(LINE, s, oy, tagline.at), { color: faint }]}>{line}</Text>
      )}
    </View>
  );
}

/*
 * Android (Oct 5). Android's own launch screen is not a full picture: it is
 * the icon's mark alone, 288 points square in the middle of the cream, with
 * no name and no line (assets/android-icon-foreground.png, see the
 * expo-splash-screen plugin in app.config.js). So on Android the app's first
 * screen draws that same mark at that same size, in the middle of the screen,
 * and the launch screen dissolves into it with nothing moving. The name and
 * the line then fade in under it, rather than appearing in the dissolve.
 *
 * The mark, measured from the icon file (1024 pixels square, drawn at 288
 * points) with Python + PIL, in its pixels: the frame 270 wide and 377 tall
 * round the middle row (512), its sides and bars 50.9 thick, the bar across
 * 38.6 tall on the middle; the sideline 51 wide, 41 to the right of the
 * frame and taller than it (417, 303.5 to 720.5, 20 past the frame
 * at each end); everything leaning 14° about the middle row. Android's shapes cannot
 * lean (a skew is dropped), so it is drawn as a picture.
 */
const ICON_PT = 288;
const ICON_PX = 1024;
const MARK = { left: 330.5, top: 323.5, width: 270, height: 377, side: 50.9, bar: 38.6, slashLeft: 641.5, slashWidth: 51, slashTop: 303.5, slashHeight: 417 };
/** How far below the middle of the screen the frame's foot sits, in points (the name is placed from it; the sideline reaches about 5.7 further). */
const MARK_BELOW = ((MARK.top + MARK.height) - ICON_PX / 2) * (ICON_PT / ICON_PX);

/** The name and line fade in this long after the launch screen starts to go, over WORDS_MS. */
const WORDS_DELAY_MS = Math.round(LAUNCH_FADE_MS * 0.6);
const WORDS_MS = 420;
/** How far the words' fade-in has got, by the clock: a copy drawn partway through (the curtain, taking over from the loading screen) carries on from there. */
function wordsShown(): number {
  if (launchShowing()) return 0;
  const at = launchHiddenAt();
  return at ? Math.min(1, Math.max(0, (Date.now() - at - WORDS_DELAY_MS) / WORDS_MS)) : 1;
}

function AndroidLaunchMark({ ink, faint, line = 'Growing the game' }: { ink: string; faint: string; line?: string }) {
  // The name and line wait for the launch screen to go (they are not on it);
  // drawn later on (a sign-in), they are simply there. The curtain the loading screen hands over to
  // (at once, since Oct 6) picks the fade up where the loading screen's copy had got to, so nothing jumps.
  const words = useRef(new Animated.Value(wordsShown())).current;
  useEffect(() => whenLaunchHidden(() => {
    const from = wordsShown();
    if (from >= 1) { words.setValue(1); return; }
    const wait = Math.max(0, launchHiddenAt() + WORDS_DELAY_MS - Date.now());
    Animated.timing(words, { toValue: 1, duration: Math.round((1 - from) * WORDS_MS), delay: wait, easing: Easing.linear, useNativeDriver: true }).start();
  }), [words]);
  const half = ICON_PX / 2;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centre]}>
      <Svg width={ICON_PT} height={ICON_PT} viewBox={`0 0 ${ICON_PX} ${ICON_PX}`}>
        <G transform={`translate(${half} ${half}) skewX(-14) translate(${-half} ${-half})`}>
          <Rect x={MARK.left + MARK.side / 2} y={MARK.top + MARK.side / 2} width={MARK.width - MARK.side} height={MARK.height - MARK.side} fill="none" stroke={ink} strokeWidth={MARK.side} />
          <Rect x={MARK.left} y={half - MARK.bar / 2} width={MARK.width} height={MARK.bar} fill={ink} />
          <Rect x={MARK.slashLeft} y={MARK.slashTop} width={MARK.slashWidth} height={MARK.slashHeight} fill={ink} />
        </G>
      </Svg>
      <Animated.Text allowFontScaling={false} style={[styles.androidName, { color: ink, opacity: words, transform: [{ translateY: MARK_BELOW + 26 }] }]}>CourtSide</Animated.Text>
      <Animated.Text allowFontScaling={false} style={[styles.androidLine, { color: faint, opacity: words }]}>{line}</Animated.Text>
    </View>
  );
}

/*
 * Splash C (Oct 24): the logo-only look, as Instagram, WhatsApp and Threads open: the icon's thin mark
 * in the icon's green, and "GROWING THE GAME" small and quiet at the foot. On white since Oct 25 (the
 * Clean theme's ground: on the icon's cream, the app then turned white; owner: "Think the loading
 * screen color is off"), the line in Clean's muted grey. Always in the launch picture's own colours,
 * whatever the theme: the curtain's fade into the app carries you into your theme, as before.
 * Shapes from launchPictureC.ts (scripts/make-splash-c.py, written with assets/splash-c.png from the
 * same outlines). Drawn only where the launch picture is the
 * new one (NEW_SPLASH, src/lib/splashLook.ts); older iPhone builds keep the look above.
 *
 * Two looks since Oct 25 (owner: "just have two themes for the loading screen just white clean and
 * dark mode"): white, and dark when the phone is in dark mode (assets/splash-c-dark.png: Night's
 * ground, green and grey). The phone's own launch picture follows the phone's light or dark mode, not
 * the app's theme (it is shown before any of the app runs), so the drawn copy follows the phone too
 * (launchDark), and the two always match at the hand-over.
 *
 * Nov 2 (owner: "if someone selects night, then the opening screen is always night, if it's day it's
 * always day"): where the launch itself was given the look picked (src/lib/launchLook.ts: an iPhone build
 * with the launch-look module, the website's loader; admins first), the drawn copy takes that look
 * instead, the same one the phone's launch screen showed, so the two still match at the hand-over.
 * Everywhere else, the phone's mode as above.
 */

/** The phone is in dark mode (only where the launch picture is splash C and the app can tell). */
const phoneLaunchDark = () => NEW_SPLASH && phoneDark();

/**
 * The launch look is the dark one, for a copy drawn now: the look the launch was given (launchLookNow),
 * or, where it follows the phone (as before, and for everyone with it off), the phone's mode.
 */
export function launchDark(): boolean {
  if (!NEW_SPLASH) return false;
  const look = launchLookNow();
  return look ? look === 'dark' : phoneDark();
}

const noWatch = () => () => undefined;
const watchPhone = (told: () => void) => onPhoneAppearance(() => told());

/** How many copies of the launch look are up now, and the look the first of them took. */
let copiesUp = 0;
let copiesLook: LaunchLook | null = null;

/**
 * Whether the launch look is the dark one, for the part using it. Every part that draws the launch look
 * or its ground uses this, with `on` while it shows the look.
 *  - Following the phone (as before): a redraw should the phone's mode be heard again while it is up (a
 *    first reading put right as the app's window comes up); the phone changing mode later redraws nothing.
 *  - A look of its own (launchLookNow, Nov 2): kept as the part was first drawn, and a part drawn while
 *    another copy is up (the loading screen handing over to the curtain) takes that one's, so a look saved
 *    meanwhile (the account coming in, a sign-in) never changes a copy on screen or at a hand-over.
 * Older iPhone builds: always false, nothing heard.
 */
export function useLaunchDark(on = true): boolean {
  const [own] = useState<LaunchLook | null>(() => (copiesUp > 0 ? copiesLook : launchLookNow()));
  useEffect(() => {
    if (!on) return undefined;
    if (copiesUp === 0) copiesLook = own;
    copiesUp += 1;
    return () => { copiesUp -= 1; };
  }, [on, own]);
  const byPhone = useSyncExternalStore(NEW_SPLASH && on && !own ? watchPhone : noWatch, phoneLaunchDark, phoneLaunchDark);
  return NEW_SPLASH && (own ? own === 'dark' : byPhone);
}

/**
 * The launch look's colours: light or dark. Beige since Dec 26, but only where the phone's own picture
 * has it too (BEIGE_LAUNCH, src/lib/splashLook.ts); older builds keep their picture's look (the green
 * one of Nov 27, or white before it), so the hand-over does not change colour. Ground, mark, line and
 * status-bar icons all follow LIGHT_C and DARK_C.
 */
const LIGHT_C: LaunchColors = BEIGE_LAUNCH ? SPLASH_C_COLORS : NEW_LAUNCH_LIGHT ? GREEN_LIGHT_LOOK : OLD_LIGHT_LOOK;
const DARK_C: LaunchColors = BEIGE_LAUNCH ? SPLASH_C_DARK_COLORS : GREEN_DARK_LOOK;
const lookC = (dark: boolean) => (dark ? DARK_C : LIGHT_C);
const LINE_C_TEXT = { size: LINE_C.size, tracking: LINE_C.tracking, baseline: LINE_C.baseline, centre: PICTURE_C.width / 2 };

/** iPhone: the picture's mark and line, where the picture (drawn to cover the screen) has them. */
function PictureLaunchMarkC({ line = PICTURE_LINE, dark }: { line?: string; dark?: boolean }) {
  const ownDark = useLaunchDark();
  const C = lookC(dark ?? ownDark);
  const { width: W, height: H } = useWindowDimensions();
  const s = Math.max(W / PICTURE_C.width, H / PICTURE_C.height);
  const ox = (W - PICTURE_C.width * s) / 2;
  const oy = (H - PICTURE_C.height * s) / 2;
  const tagline = useDrawnBaseline(LINE_C.size * s);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <PictureBox view={MARK_C.view} s={s} ox={ox} oy={oy} label="CourtSide">
        <Path d={MARK_C.d} fill={C.mark} fillRule="evenodd" />
      </PictureBox>
      {line === PICTURE_LINE ? (
        <PictureBox view={LINE_C.view} s={s} ox={ox} oy={oy} label={line}>
          <Path d={LINE_C.d} fill={C.line} />
        </PictureBox>
      ) : (
        <Text allowFontScaling={false} onTextLayout={tagline.onTextLayout} style={[styles.lineC, typeAt(LINE_C_TEXT, s, oy, tagline.at), { color: C.line }]}>{line}</Text>
      )}
    </View>
  );
}

/**
 * Android and the website: the mark in the middle of the screen at `markWidth` points, and the line
 * at the same scale, as far up from the foot as the picture has it. Android's launch icon
 * (assets/splash-c-android.png) is the mark alone, so there the line fades in once it has gone, as
 * the old name and line did; on the website it is simply there, as on its loader (public/index.html).
 */
function CentredLaunchMarkC({ markWidth, line = PICTURE_LINE, fadeLine, dark }: { markWidth: number; line?: string; fadeLine: boolean; dark?: boolean }) {
  const ownDark = useLaunchDark();
  const C = lookC(dark ?? ownDark);
  const s = markWidth / MARK_C.width;
  const [mx, my, mw, mh] = MARK_C.view;
  const [lx, ly, lw, lh] = LINE_C.view;
  const words = useRef(new Animated.Value(fadeLine ? wordsShown() : 1)).current;
  useEffect(() => {
    if (!fadeLine) return undefined;
    return whenLaunchHidden(() => {
      const from = wordsShown();
      if (from >= 1) { words.setValue(1); return; }
      const wait = Math.max(0, launchHiddenAt() + WORDS_DELAY_MS - Date.now());
      Animated.timing(words, { toValue: 1, duration: Math.round((1 - from) * WORDS_MS), delay: wait, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }).start();
    });
  }, [words, fadeLine]);
  const lineBottom = (PICTURE_C.height - ly - lh) * s;
  return (
    // Centred by layout (the middle of the whole screen, as the launch icon and the loader are), not by sums.
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centre]}>
      <View accessible accessibilityRole="image" accessibilityLabel="CourtSide" style={{ width: mw * s, height: mh * s }}>
        <Svg width={mw * s} height={mh * s} viewBox={`${mx} ${my} ${mw} ${mh}`}>
          <Path d={MARK_C.d} fill={C.mark} fillRule="evenodd" />
        </Svg>
      </View>
      {line === PICTURE_LINE ? (
        <Animated.View style={[styles.centre, { position: 'absolute', left: 0, right: 0, bottom: lineBottom, opacity: words }]}>
          <View accessible accessibilityRole="image" accessibilityLabel={line} style={{ width: lw * s, height: lh * s }}>
            <Svg width={lw * s} height={lh * s} viewBox={`${lx} ${ly} ${lw} ${lh}`}>
              <Path d={LINE_C.d} fill={C.line} />
            </Svg>
          </View>
        </Animated.View>
      ) : (
        <Animated.Text allowFontScaling={false} style={[styles.lineC, { bottom: lineBottom, left: 0, right: 0, fontSize: LINE_C.size * s, letterSpacing: LINE_C.tracking * LINE_C.size * s, color: C.line, opacity: words }]}>{line}</Animated.Text>
      )}
    </View>
  );
}

/** Android: the mark as big as its launch icon shows it (ANDROID_C), the line fading in after. */
function AndroidLaunchMarkC({ line, dark }: { ink?: string; faint?: string; line?: string; dark?: boolean }) {
  return <CentredLaunchMarkC markWidth={(ANDROID_C.markPx / ANDROID_C.iconPx) * ANDROID_C.iconPt} line={line} fadeLine dark={dark} />;
}

/** The website: 22% of the width, at most 96 points (a wide window), as its loader draws it. */
function WebLaunchMarkC({ line, dark }: { ink?: string; faint?: string; line?: string; dark?: boolean }) {
  const { width: W } = useWindowDimensions();
  return <CentredLaunchMarkC markWidth={Math.min(0.22 * W, 96)} line={line} fadeLine={false} dark={dark} />;
}

function PhoneLaunchMarkC({ line, dark }: { ink?: string; faint?: string; line?: string; dark?: boolean }) {
  return <PictureLaunchMarkC line={line} dark={dark} />;
}

/**
 * The launch screen's logo and line. Today's look (old mark, name and line, in the given colours)
 * until the installed build's own launch picture is the new one; then splash C, in its own colours
 * (the given ones are not used), white or dark: `dark` as the screen it is drawn on has it (that
 * screen's useLaunchDark), or its own reading when not given. See NEW_SPLASH.
 */
export const LaunchMark: (props: { ink: string; faint: string; line?: string; dark?: boolean }) => React.JSX.Element = NEW_SPLASH
  ? (Platform.OS === 'web' ? WebLaunchMarkC : Platform.OS === 'android' ? AndroidLaunchMarkC : PhoneLaunchMarkC)
  : (Platform.OS === 'android' ? AndroidLaunchMark : PictureLaunchMark);

const GROUND_LIGHT = { backgroundColor: LIGHT_C.ground };
const GROUND_DARK = { backgroundColor: DARK_C.ground };
/**
 * Splash C is drawn on its own ground, light (beige since Dec 26; green or white on older builds) or dark (`dark`: the screen's own useLaunchDark; a reading
 * now when not given), whatever the theme; today's look keeps the screen's own colour.
 */
export function launchGround(dark: boolean = launchDark()) {
  return NEW_SPLASH ? (dark ? GROUND_DARK : GROUND_LIGHT) : null;
}

/**
 * The ground's fade from top to bottom (Dec 26), over the flat colour launchGround gives: goes straight
 * inside the screen that wears launchGround, before its LaunchMark. Nothing where the look is one flat
 * colour. On the iPhone it is laid where the launch picture (drawn to cover the screen) has it, so the
 * hand-over changes nothing; elsewhere it fills the screen, as the website's loader does.
 */
export function LaunchFade({ dark }: { dark: boolean }) {
  const { width: W, height: H } = useWindowDimensions();
  const C = lookC(dark);
  if (!NEW_SPLASH || C.ground === C.groundBottom) return null;
  const pictureH = PICTURE_C.height * Math.max(W / PICTURE_C.width, H / PICTURE_C.height);
  const place = Platform.OS === 'ios'
    ? { position: 'absolute' as const, left: 0, right: 0, top: (H - pictureH) / 2, height: pictureH }
    : StyleSheet.absoluteFill;
  return <LinearGradient pointerEvents="none" colors={[C.ground, C.groundBottom]} style={place} />;
}

/**
 * The status bar's icons over the launch look: light on the dark one and on the green one (Nov 27 builds),
 * dark on the beige one, on the white one of older builds (and on today's cream).
 */
export function launchStatusStyle(dark: boolean = launchDark()): 'light' | 'dark' {
  return dark || (NEW_SPLASH && NEW_LAUNCH_LIGHT && !BEIGE_LAUNCH) ? 'light' : 'dark';
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  // Just under the mark: laid out from the middle of the screen, so the mark itself never moves.
  androidName: { position: 'absolute', top: '50%', left: 0, right: 0, textAlign: 'center', fontSize: 30, lineHeight: 36, letterSpacing: -0.9, ...wordmarkFont('700') },
  androidLine: { position: 'absolute', bottom: '10.5%', left: 0, right: 0, textAlign: 'center', fontSize: 11.5, letterSpacing: 1, textTransform: 'uppercase', ...font('700') },
  line: { position: 'absolute', textAlign: 'center', ...font('700'), textTransform: 'uppercase' },
  lineC: { position: 'absolute', textAlign: 'center', ...font('600'), textTransform: 'uppercase' },
});
