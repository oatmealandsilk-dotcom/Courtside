import React, { useRef } from 'react';
import { Animated, Platform, Pressable, type Insets, type StyleProp, type ViewStyle } from 'react-native';

import { pressV2On } from '@/features/navigation/pressV2';
import { useSwipePressLook } from '@/features/navigation/swipePress';
import { TAP_TIMING, tapMark } from '@/features/navigation/tapTiming';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { withWebReach } from '@/components/WebHitSlop';

interface Props {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** How long a hold takes to count, in milliseconds. The phone's usual is 500. */
  delayLongPress?: number;
  disabled?: boolean;
  /** How far it shrinks while held. Smaller number, bigger dip. */
  scaleTo?: number;
  /** Fire on touch-down instead of release — for a like, where any wait reads as lag. */
  immediate?: boolean;
  /** How far it lifts on hover. Pointer devices only; phones never see this. */
  hoverTo?: number;
  /**
   * Dim instead of dip, for a small icon that opens a page (the bell, Messages, the menu): a scaled
   * icon on iPhone is a resampled picture of itself and goes soft, and a tap that opens a page holds
   * the dip until the page is ready, so the icon sat blurry for that moment (Oct 11, owner: "when i
   * click msg or notifcaition button it gets really blurry kinda grainy and then changes"). Dimmed,
   * it stays sharp, the way iPhone's own buttons answer a press.
   */
  dim?: boolean;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number | Insets;
  /**
   * The touch area's own box, round what is drawn (`style`): for the website, which ignores hitSlop, padding with an
   * equal negative margin (lib/webHitArea), so the area grows and nothing moves.
   */
  areaStyle?: StyleProp<ViewStyle>;
  accessibilityRole?: 'button' | 'link';
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
}

const noPress = () => {};

/**
 * A Pressable that answers back.
 *
 * Presses dip the control slightly and release with a spring; on a mouse it
 * lifts a touch on hover. Both run on the native driver so they stay smooth
 * while the rest of the screen is busy.
 *
 * The numbers are deliberately small. The effect should register as the control
 * acknowledging you, not as an animation you sit and watch — anything past a
 * few percent starts to feel springy and cheap.
 */
export function Tappable({
  children,
  onPress,
  onLongPress,
  delayLongPress,
  disabled = false,
  // One press feel (Oct 20 sweep, theme/press): a button shrinks slightly, an icon (dim) dims a little.
  scaleTo = PRESS_SHRINK,
  immediate = false,
  hoverTo = 1.04,
  dim = false,
  style,
  hitSlop,
  areaStyle,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityState,
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(1)).current;

  // Quick: the dip is a short straight run, the release a fast spring, so a
  // tap reads as instant rather than as an animation you watch. With the
  // quicker press feel (pressV2: admins first) the dip lands in the very next
  // frame instead (no 60 ms run to watch, the way iPhone's own buttons answer):
  // the run left a press's first frames looking unanswered (Oct 24, owner:
  // "Buttons need to be way more responsive. They are way to delayed when I
  // click them").
  const spring = (to: number) => {
    // A dimming control: down at once on the press, back up over a beat on release (and any hover lift undone).
    if (dim && to <= 1) {
      Animated.timing(fade, { toValue: to < 1 ? PRESS_DIM : 1, duration: to < 1 ? 0 : 160, useNativeDriver: true }).start();
      if (to === 1) Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 160, bounciness: 4 }).start();
      return;
    }
    (to < 1
      ? Animated.timing(scale, { toValue: to, duration: pressV2On() ? 0 : 60, useNativeDriver: true })
      : Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 160, bounciness: 4 })
    ).start();
  };

  // On a page that swipes sideways the dip waits a beat, so a finger that is swiping never dips the
  // control (swipePress). A like (immediate) is left to fire on touch-down, exactly as before.
  const press = useSwipePressLook((on) => spring(on ? scaleTo : 1), { enabled: !immediate, delayLongPress });

  return (
    <Pressable
      // The simulator's tap timing (tapTiming) notes when the action ran; anywhere else it is onPress itself.
      // A drifting finger's look, still waiting as it lifts, shows at once (swipePress's wrapPress; the dip itself runs on the animation thread).
      // Immediate in a browser: a press that does nothing itself. react-native-web waits 50 ms before a touch counts as
      // pressed in, and a tap lifted sooner (or on a busy phone) only runs onPressIn when there is an onPress too: without
      // one, a quick tap on Send or a like was lost.
      onPress={disabled ? undefined : immediate ? (Platform.OS === 'web' ? noPress : undefined) : press.wrapPress(TAP_TIMING && onPress ? () => { tapMark('press'); onPress(); } : onPress)}
      onLongPress={disabled ? undefined : onLongPress}
      delayLongPress={delayLongPress}
      {...press.delay}
      onTouchStart={press.touchStart}
      onPressMove={press.pressMove}
      disabled={disabled}
      hitSlop={hitSlop}
      style={areaStyle}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...accessibilityState, disabled }}
      onPressIn={() => { if (disabled) return; press.pressIn(); if (immediate) onPress?.(); }}
      onPressOut={() => !disabled && press.pressOut()}
      // react-native-web maps these to mouse enter/leave; native ignores them.
      onHoverIn={() => Platform.OS === 'web' && !disabled && spring(hoverTo)}
      onHoverOut={() => Platform.OS === 'web' && !disabled && spring(1)}
    >
      {/* The website's reach for hitSlop (WebHitSlop), unless the caller sized the touch area itself (areaStyle): both
          together reached twice as far (the chat's camera). */}
      {withWebReach(<Animated.View style={[style, dim ? { opacity: fade, transform: [{ scale }] } : { transform: [{ scale }] }]}>{children}</Animated.View>, areaStyle ? null : hitSlop)}
    </Pressable>
  );
}

/**
 * Returns a handler that tells a double tap from a single one.
 *
 * Pressable has no double-tap of its own, so this counts taps inside a short
 * window. A single tap is held back until the window closes, which is why
 * `onSingle` is optional — leave it off and the pause costs nothing.
 */
export function useDoubleTap(onDouble: () => void, onSingle?: () => void, window = 280) {
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  return () => {
    const now = Date.now();
    if (now - last.current < window) {
      last.current = 0;
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      onDouble();
      return;
    }
    last.current = now;
    if (onSingle) {
      timer.current = setTimeout(() => {
        timer.current = null;
        onSingle();
      }, window);
    }
  };
}
