import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { catchSecondTap } from '@/components/ConfirmHost';
import { SetupFooter, SetupProgress, setupLook, useFootEdge } from '@/components/setup/SetupBits';
import { ProfilePhotoPicker } from '@/components/ProfilePhotoPicker';
import { StatusShade } from '@/components/StatusShade';
import { Wash } from '@/components/Wash';
import { Avatar } from '@/components/ui';
import { useSetupCount } from '@/features/onboarding/setupCount';
import { useStaysPut } from '@/components/setup/StepSwipe';
import { useBrowserBack } from '@/lib/goBack';
import { replaceWithStart } from '@/features/navigation/startTab';
import { peekShareTarget } from '@/features/invite/referral';
import { SELF_AVATAR_COLOR } from '@/theme/look';
import { useApp } from '@/store/AppContext';
import * as haptics from '@/lib/haptics';
import { useGateSpace } from '@/lib/useGateSpace';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';

const enter = (i: number) => FadeInDown.delay(80 + i * 80).duration(420).easing(EASE_OUT);
/** The face, big enough to be the page: on an SE it still leaves the words and the buttons room. */
const FACE = 176;
const ASK_FACE = 160;

/**
 * Setup's photo page (Dec 22, owner: "push for pfp", then "make the pfp thing like a screen", "Full screen"):
 * after Your game, before Log your tennis automatically. One big face (theirs, initials until a photo), the
 * green camera on it, their name under it as others will see it. The main button opens the photos; Not now
 * moves on. A photo chosen saves at once (as on Edit profile) and the button becomes Continue.
 *
 * Already has a photo (a returning account, a photo from the sign-in) and nothing chosen here: straight on.
 */
export default function PhotoStep() {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const foot = useFootEdge();
  const { currentUser, currentUserId, actions, posts, questions, answers } = useApp();
  const setupCount = useSetupCount('photo', true);
  // The browser's Back stays here: the page under this one is setup's start, which would skip the rest of setup.
  useBrowserBack(() => true);
  useStaysPut();
  const pick = useRef<(() => void) | null>(null);
  const [chose, setChose] = useState(false);

  // The same way on as Your game's Finish had: anyone who has posted, or joined from a shared link, into the app;
  // everyone else to Pick your look, then Log your tennis automatically (which steps on to the first-move page itself).
  const hasPosted = !!currentUserId && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || questions.some((q) => q.authorId === currentUserId) || answers.some((a) => a.authorId === currentUserId));
  // The next page's own button stands right where this one's did: a double tap's second is let go (catchSecondTap).
  const onward = () => { if (hasPosted || peekShareTarget()) replaceWithStart(); else router.replace('/look'); catchSecondTap(); };

  if (!currentUser) return <View style={styles.root} />;
  if (currentUser.avatarUrl && !chose) return <Redirect href={hasPosted || peekShareTarget() ? '/' : '/look'} />;

  const has = !!currentUser.avatarUrl;
  const seed = (SELF_AVATAR_COLOR as string) === 'today' ? undefined : currentUser.avatarSeed;
  const line = [`@${currentUser.handle}`, currentUser.location?.split(',')[0]?.trim()].filter(Boolean).join(' · ');

  const face = (
    <View style={styles.faceWrap}>
      <Avatar name={currentUser.name} seed={seed ?? currentUser.avatarSeed} uri={currentUser.avatarUrl} size={FACE} />
      {/* The camera on the face, as on Instagram's own: once a photo is in, a quiet pencil instead. */}
      <View style={[styles.badge, has && styles.badgeDone]}>
        <Ionicons name={has ? 'pencil' : 'camera'} size={has ? 18 : 22} color={has ? colors.brand : colors.brandInk} />
      </View>
    </View>
  );

  if (ASK_PAGES) {
    return (
      <AskPage
        count={setupCount}
        step={has ? 'has' : 'ask'}
        title={has ? 'Looking good' : 'Add a photo'}
        lead={has ? 'You can change it any time on your profile.' : 'So people can spot you at the courts.'}
        foot={(under) => (
          <SetupFooter
            edge={under}
            primary={has ? { label: 'Continue', onPress: onward } : { label: 'Choose a photo', onPress: () => { haptics.tap(); pick.current?.(); } }}
            link={has ? { label: 'Change photo', onPress: () => pick.current?.() } : { label: 'Not now', onPress: onward }}
          />
        )}
      >
        <View style={styles.middle}>
          <ProfilePhotoPicker inline openRef={pick} name={currentUser.name} value={currentUser.avatarUrl}
            accessibilityLabel={has ? 'Change profile photo' : 'Add a profile photo'}
            onChange={(uri) => { haptics.commit(); setChose(true); actions.updateIdentity({ avatarUrl: uri }); }}
            // An empty place for the photo, not their initials: it is what the page asks for.
            preview={has
              ? <Avatar name={currentUser.name} seed={seed ?? currentUser.avatarSeed} uri={currentUser.avatarUrl} size={ASK_FACE} quiet />
              : <View style={styles.empty}><Ionicons name="camera-outline" size={28} color={colors.textMuted} /></View>}
          />
          <View style={styles.who}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.name}>{currentUser.name}</Text>
            {line ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.handle}>{line}</Text> : null}
          </View>
        </View>
      </AskPage>
    );
  }

  return (
    <View style={styles.root}>
      <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} />
      <View style={[styles.page, { paddingTop: setupCount ? space.header : space.top }]}>
        {setupCount ? <Animated.View entering={enter(0)} style={styles.bar}><SetupProgress count={setupCount} /></Animated.View> : null}
        <Animated.View entering={enter(0)} style={styles.head}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.title}>{has ? 'Looking good' : 'Add a profile photo'}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
            {has ? 'Now your partner can spot you at court 4 instead of texting “which one are you?”' : 'So your partner can spot you at court 4 instead of texting “which one are you?”'}
          </Text>
        </Animated.View>
        <View style={styles.middle}>
          <Animated.View entering={ZoomIn.delay(160).duration(460).easing(EASE_OUT)}>
            <ProfilePhotoPicker inline openRef={pick} name={currentUser.name} value={currentUser.avatarUrl}
              accessibilityLabel={has ? 'Change profile photo' : 'Add a profile photo'}
              onChange={(uri) => { haptics.commit(); setChose(true); actions.updateIdentity({ avatarUrl: uri }); }}
              preview={face}
            />
          </Animated.View>
          <Animated.View entering={enter(2)} style={styles.who}>
            <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.name}>{currentUser.name}</Text>
            {line ? <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.handle}>{line}</Text> : null}
          </Animated.View>
        </View>
      </View>
      <Animated.View entering={enter(3)}>
        <SetupFooter
          edge={foot.under}
          primary={has
            ? { label: 'Continue', onPress: onward }
            : { label: 'Choose a photo', onPress: () => { haptics.tap(); pick.current?.(); } }}
          link={has
            ? { label: 'Change photo', onPress: () => pick.current?.() }
            : { label: 'Not now', onPress: onward }}
        />
      </Animated.View>
      <StatusShade wash={setupLook.wash} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  empty: { width: ASK_FACE, height: ASK_FACE, borderRadius: ASK_FACE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  root: { flex: 1, backgroundColor: colors.bg },
  page: { flex: 1, paddingHorizontal: spacing.xl, maxWidth: 460, width: '100%', alignSelf: 'center' },
  bar: { marginBottom: setupLook.titleGap },
  head: { gap: spacing.sm },
  title: { ...setupLook.title },
  lead: { ...setupLook.lead },
  // The face takes the page's middle: centred in what the words and the buttons leave.
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingBottom: spacing.xxl },
  faceWrap: { width: FACE, height: FACE },
  badge: { position: 'absolute', right: 4, bottom: 4, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.brand, borderWidth: 4, borderColor: colors.bg },
  badgeDone: { backgroundColor: colors.brandDim },
  who: { alignItems: 'center', gap: 2, maxWidth: '100%' },
  name: { ...typography.heading, color: colors.text },
  handle: { ...typography.small, ...font('400'), color: colors.textMuted },
});
