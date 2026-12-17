import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Reanimated, { Easing, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { FollowPillAs, type FollowShown } from '@/components/FollowPill';
import type { User } from '@/data/types';
import { confirmUnfollow } from '@/lib/confirm';
import { useActions } from '@/store/AppContext';
import { spacing } from '@/theme';
import { LESS_AI_ROUND2 } from '@/theme/look';

/*
 * The Follow at the end of a post or activity card's name row (discoverPeople's CARD_FOLLOW, Dec 17, owner: "also do
 * ppl that you dont follow is there a easy way to follow them if your on community and see thier post/activities"). Until
 * now a name or face opened the profile and Follow was a second tap there; only a full-screen clip had one on it.
 *
 * The same quiet Follow the app's player rows use (FollowPill, small and soft), and the same follow the clip reel's makes
 * (toggleFollow: a private account is asked, not followed; the server's own rules, a teen's included, still decide).
 * Tapped, it says Following (Requested for a private account) for a moment, then fades away in its own place: its room
 * is kept for as long as the card is on screen, so the name beside it and everything under it never move. Only the pill
 * fades (nothing glass or blurred is inside it or under it). Unfollowed again while the card is on screen (from its
 * Following, which asks first, or anywhere else), it comes back as Follow, in the same place.
 *
 * It is offered only when the card first draws someone you can follow (`shown` 'none'). A card that first draws someone
 * you follow, or have asked to, shows nothing here and never grows a button later, so nothing pops in under the thumb.
 * `shown` is what the app says for them now, handed in by the list (which already knows whom you follow), never read
 * from the whole app here: a like or a message elsewhere does not draw every card's Follow again.
 */

/** How long Following stays once the app has the follow, before it fades (a moment to read it, Following being the answer). */
const HOLD_MS = 1100;
/** The fade itself: quick, the app's settle curve. */
const FADE_MS = 220;
const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/** off: never offered on this card. offer: Follow. done: Following, held. fading, gone: leaving, its room kept. */
type Phase = 'off' | 'offer' | 'done' | 'fading' | 'gone';

export function CardFollow({ user, shown }: { user: User; shown: FollowShown }) {
  const actions = useActions();
  const [phase, setPhase] = useState<Phase>(shown === 'none' ? 'offer' : 'off');
  // What the app said last time this drew: a change moves the phase on in the same draw (no frame of the old one).
  const [was, setWas] = useState(shown);
  if (was !== shown) {
    setWas(shown);
    if (phase !== 'off') {
      if (shown === 'none') setPhase('offer');
      else if (phase === 'offer') setPhase('done');
    }
  }
  const fade = useSharedValue(1);
  // Offered again (unfollowed while still on screen): fully there at once, any fade under way stopped.
  useEffect(() => {
    if (phase !== 'offer') return;
    cancelAnimation(fade);
    fade.value = 1;
  }, [phase, fade]);
  useEffect(() => {
    if (phase !== 'done') return undefined;
    const t = setTimeout(() => {
      setPhase('fading');
      fade.value = withTiming(0, { duration: FADE_MS, easing: EASE }, (finished) => {
        'worklet';
        if (finished) runOnJS(setPhase)('gone');
      });
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [phase, fade]);
  const look = useAnimatedStyle(() => ({ opacity: fade.value }));
  if (phase === 'off') return null;
  // Fading or gone: its room only, never tapped or read out.
  const away = phase === 'fading' || phase === 'gone';
  const press = () => (shown === 'following' ? confirmUnfollow(user, () => actions.toggleFollow(user.id)) : actions.toggleFollow(user.id));
  return (
    <Reanimated.View
      style={[styles.slot, look]}
      pointerEvents={away ? 'none' : 'auto'}
      accessibilityElementsHidden={away}
      importantForAccessibility={away ? 'no-hide-descendants' : 'auto'}
      aria-hidden={away || undefined}
    >
      <FollowPillAs small soft={LESS_AI_ROUND2} stored={shown} userId={user.id} name={user.name.split(' ')[0]} onPress={press} />
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  // At the end of the name row, a little apart from the name; never squeezed (the name gives way, one line, cut short).
  slot: { flexShrink: 0, marginLeft: spacing.sm },
});
