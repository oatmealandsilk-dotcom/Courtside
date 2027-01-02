import React, { useEffect, useId, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { FALL, GLOWS, SOFT, SOFT_DARK, oval } from '@/components/ui/SoftGround';
import { CUTS, CutPhoto } from '@/features/month/CutPhoto';
import type { OwnPhoto } from '@/features/posts/ownPhoto';
import { cardCropLayer, cropped } from '@/lib/crop';
import { EASE_OUT } from '@/theme/motion';
import { font } from '@/theme';
import { FLAMES, flameStage } from './flameColor';

/** The flame, in a box 68 wide and 110 high. */
const FLAME = { w: 68, h: 110 };
export const flameAt = (x: number, y: number, s: number) => {
  const p = (a: number, b: number) => `${(x + (a - 16) * s).toFixed(2)} ${(y + (b - 2) * s).toFixed(2)}`;
  return `M${p(50, 2)}C${p(56, 22)} ${p(84, 36)} ${p(84, 70)}C${p(84, 96)} ${p(68, 112)} ${p(50, 112)}C${p(32, 112)} ${p(16, 96)} ${p(16, 70)}C${p(16, 54)} ${p(24, 46)} ${p(30, 38)}C${p(32, 48)} ${p(36, 52)} ${p(42, 52)}C${p(40, 34)} ${p(42, 16)} ${p(50, 2)}Z`;
};
export const flameHeight = (width: number) => (width * FLAME.h) / FLAME.w;

/** How much of the photo shows before today's play. */
const DIM = 0.32;

/**
 * A page of the soft ground with a flame cut out of it and your photo behind the hole (Dec 31, owner, of this picture:
 * "Inside the flame is good for smth in the app"). The ground is what has the hole, rather than the photo being cut to
 * the shape: that looks the same on an iPhone, in a browser and in the picture Share makes, which cannot draw a cut photo.
 * `lit`: today is played. It comes up once, as the page opens; `still`: already up (the picture Share makes).
 */
export function FlameArt({ width, height, top, flame, photo, days, lit, dark = false, still = false, picture = false, onPhoto }: {
  width: number; height: number;
  /** Where the flame starts, and how wide it is. */
  top: number; flame: number;
  photo?: OwnPhoto;
  /** Stands in the flame when there is no photo. */
  days: number;
  lit: boolean; dark?: boolean; still?: boolean;
  /** The picture Share makes: a browser lays the photo down whole, so it is sharp. */
  picture?: boolean;
  /** The photo is in, or cannot be. */
  onPhoto?: () => void;
}) {
  const tone = FLAMES[flameStage(days)];
  // A photo that cannot be had leaves the number standing there instead.
  const [broken, setBroken] = useState('');
  const shown = photo && photo.uri !== broken ? photo : undefined;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ground = dark ? SOFT_DARK : SOFT;
  const g = dark ? GLOWS.dark : GLOWS.light;
  const s = flame / FLAME.w;
  const x = (width - flame) / 2;
  const tall = flameHeight(flame);
  const shape = flameAt(x, top, s);
  // (Half a point past the page all round, so no edge of it shows.)
  const holed = `M-1 -1H${width + 1}V${height + 1}H-1Z${shape}`;
  const on = useSharedValue(still && lit ? 1 : 0);
  useEffect(() => { on.value = still ? (lit ? 1 : 0) : withDelay(lit ? 350 : 0, withTiming(lit ? 1 : 0, { duration: 900, easing: EASE_OUT })); }, [lit, still]); // eslint-disable-line react-hooks/exhaustive-deps
  const photoStyle = useAnimatedStyle(() => ({ opacity: DIM + (1 - DIM) * on.value }));
  const litStyle = useAnimatedStyle(() => ({ opacity: on.value }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: ground.base }]}>
      <Animated.View style={[{ position: 'absolute', left: x, top, width: flame, height: tall, overflow: 'hidden', backgroundColor: shown ? undefined : tone.glow }, photoStyle]}>
        {shown ? (
          // A little to the right, where the flame is whole: whoever is in the middle of the photo is clear of the notch.
          <View style={{ position: 'absolute', left: 0, right: -flame * 0.16, top: 0, bottom: 0, overflow: 'hidden' }}>
            {picture && CUTS ? <CutPhoto photo={shown} lean={0} onDone={() => onPhoto?.()} style={{ position: 'absolute', left: 0, top: 0, width: flame * 1.16, height: tall }} />
              : <Image source={{ uri: shown.uri }} resizeMode="cover" onLoad={onPhoto} onError={() => { setBroken(shown.uri); onPhoto?.(); }} style={cropped(shown.post.crop) ? cardCropLayer(shown.post) : StyleSheet.absoluteFill} />}
          </View>
        ) : days ? <Text maxFontSizeMultiplier={1} style={{ ...font('600'), position: 'absolute', left: 0, right: 0, top: tall * 0.5, textAlign: 'center', color: tone.words, fontSize: flame * (days > 99 ? 0.3 : 0.4), lineHeight: flame * 0.48, letterSpacing: -flame * 0.015 }}>{days}</Text> : null}
      </Animated.View>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`fp${id}`} {...oval(0, height * 0.84, width, height * 0.66)} gradientUnits="userSpaceOnUse">
            {FALL.map((f) => <Stop key={f.at} offset={f.at} stopColor={g.peach} stopOpacity={f.a * g.peachAt * 0.5} />)}
          </RadialGradient>
          <RadialGradient id={`fg${id}`} {...oval(width, height * 0.1, width * 1.05, height * 0.66)} gradientUnits="userSpaceOnUse">
            {FALL.map((f) => <Stop key={f.at} offset={f.at} stopColor={g.green} stopOpacity={f.a * g.greenAt * 0.5} />)}
          </RadialGradient>
        </Defs>
        <Path d={holed} fillRule="evenodd" fill={ground.base} />
        <Path d={holed} fillRule="evenodd" fill={`url(#fp${id})`} />
        <Path d={holed} fillRule="evenodd" fill={`url(#fg${id})`} />
        <Path d={shape} fill="none" stroke={dark ? tone.outDark : tone.out} strokeWidth={1.6 * s} strokeLinejoin="round" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, litStyle]}>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Path d={shape} fill="none" stroke={tone.line} strokeWidth={3.6 * s} strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}
