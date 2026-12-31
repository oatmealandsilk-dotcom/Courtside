import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { DragSheet } from '@/components/DragSheet';
import { SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { WhoYouPlayed } from '@/components/WhoYouPlayed';
import type { SessionPlayer } from '@/data/types';
import { clearWhoPlayed, peekWhoPlayed } from '@/features/activity/whoPlayedPicker';
import { KeyboardScrollContext, useKeyboardReveal } from '@/lib/keyboardScroll';
import { useApp } from '@/store/AppContext';
import { goBack } from '@/lib/goBack';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing } from '@/theme';

/**
 * "Who was there", over the composer of a session's post: the same people
 * search as the log sheet, the post's one list of people (owner, Oct 3: on a
 * session, a tag works like a group). Done hands the players back to the
 * post being written (see whoPlayedPicker); nobody is asked anything until
 * the post is shared (or the session logged). Opened with nothing waiting
 * for it (a reload), it just closes.
 */
export default function WhoPlayedSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const { sessionTagsReady } = useApp();
  const [request] = useState(() => peekWhoPlayed());
  const [players, setPlayers] = useState<SessionPlayer[]>(request?.players ?? []);
  const [text, setText] = useState(request?.text ?? '');
  const [contentH, setContentH] = useState(0);
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  const { scroller, onScroll, reveal } = useKeyboardReveal();
  useEffect(() => () => { if (request) clearWhoPlayed(request); }, [request]);
  const done = () => { request?.onDone(players, text); close(); };
  return (
    <DragSheet fitContent contentHeight={!request && contentH ? contentH : undefined} closeSignal={closeSignal} onDismissed={() => goBack()} peekFraction={0.62} header={<SheetTitle title="Who was there" line={request ? undefined : 'Open this from the post you’re writing'} onClose={close} />}>
      <KeyboardScrollContext.Provider value={reveal}>
        <View style={styles.fill}>
          <ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={32} style={styles.fill} contentContainerStyle={formBody} onContentSizeChange={(_, h) => setContentH(Math.ceil(h))} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
            {request ? (
              <WhoYouPlayed kind={request.kind} players={players} onPlayers={setPlayers} text={text} onText={setText} search={sessionTagsReady} suggested={request.suggested} status={request.status} declined={request.declined} closed={request.closed} />
            ) : (
              <Submit label="Close" onPress={close} />
            )}
          </ScrollView>
          {/* Always in sight, as on New group: under the whole list of names, nobody saw how to keep the one they had just picked. */}
          {request ? (
            <View style={styles.foot}><Submit label={players.length ? (players.length === 1 ? 'Invite 1 player' : `Invite ${players.length} players`) : 'Done'} onPress={done} /></View>
          ) : null}
        </View>
      </KeyboardScrollContext.Provider>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  foot: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
});
