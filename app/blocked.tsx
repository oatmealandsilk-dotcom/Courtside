import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';

import { FoldList } from '@/components/ui/Fold';
import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { StillComing } from '@/components/StillComing';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';

export default function Blocked() {
  const styles = useThemedStyles(styleDefinitions);
  const { users, blockedIds, restComing, actions } = useApp();
  const blocked = blockedIds.map((id) => users.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => Boolean(u));
  // One tap at a time: the row tapped goes, the next slides up under the finger, and a quick second tap took that one
  // too (sweep Dec 15). A tap within half a second of the last is let go.
  const lastTap = useRef(0);
  const once = (go: () => void) => {
    const now = Date.now();
    if (now - lastTap.current < 500) return;
    lastTap.current = now;
    go();
  };

  return (
    <Screen title="Blocked" compactTitle onBack={() => goBack()}>
      <Text style={styles.note}>
        Blocked players can’t message you one-to-one or see your posts, hits, threads or replies, and you won’t see theirs. They can still see your profile. They aren’t told.
      </Text>
      {/* Someone let go folds away and the rows under them glide up; the last one hands over to the note. (Blocked people whose names are still on their way, `restComing`, are not nobody.) */}
      <FoldList items={blocked} keyOf={(user) => user.id} empty={restComing && blockedIds.length ? <StillComing /> : <EmptyState icon="shield-checkmark-outline" title="Nobody blocked" body="Block someone from the menu on their profile." />} render={(user) => (
        <View style={styles.row}>
          {/* The picture opens their profile, where they can be unblocked too (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
          <FaceLink userId={user.id} name={user.name}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={44} /></FaceLink>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>{user.name}</Text>
            <Text style={styles.handle} numberOfLines={1}>@{user.handle}</Text>
          </View>
          <Button label="Unblock" variant="secondary" onPress={() => once(() => actions.toggleBlock(user.id))} />
        </View>
      )} />
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  note: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingBottom: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  name: { ...typography.bodyStrong, color: colors.text },
  handle: { ...typography.small, color: colors.textFaint },
});
