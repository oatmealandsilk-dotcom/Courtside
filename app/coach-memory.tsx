import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';

import { Button, EmptyState, Screen } from '@/components/ui';
import { fetchCoachMemory, clearCoachMemory, type CoachMemory } from '@/data/api';
import { useAiCoachOn } from '@/features/aiCoach/switch';
import { useAiCoachConsent } from '@/features/aiCoach/consent';
import { clearPlanReminders } from '@/features/aiCoach/planReminder';
import { CourtSpinner } from '@/components/CourtSpinner';
import { relativeAgo } from '@/lib/format';
import { confirm } from '@/lib/confirm';
import { colors, radius, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PlainPage, TextAction } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** Nothing is kept until the coach is switched on, so the screen says so. */
export default function CoachMemoryRoute() {
  const on = useAiCoachOn();
  if (on === undefined) {
    return <Screen title="Coach memory" compactTitle onBack={() => goBack('/account')}><View style={{ paddingVertical: 60, alignItems: 'center' }}><CourtSpinner size={28} /></View></Screen>;
  }
  if (!on) {
    return (
      <Screen title="Coach memory" compactTitle onBack={() => goBack('/account')}>
        <EmptyState spot={46} icon="document-text-outline" title="AI coach is coming soon" body="Once it is on, whatever it keeps about you shows here, with a button to wipe it." />
      </Screen>
    );
  }
  return <CoachMemoryScreen />;
}

/** What the AI coach has kept about you, in full, with the one button that wipes it. */
function CoachMemoryScreen() {
  const styles = useThemedStyles(styleDefinitions);
  const [memory, setMemory] = useState<CoachMemory | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const consent = useAiCoachConsent();
  const [stopping, setStopping] = useState(false);

  // Takes back the yes given before first use: nothing more goes to Anthropic until it is given again.
  const stop = () => {
    confirm({ title: 'Stop using the AI coach?', message: 'Nothing more is sent to Anthropic. The coach asks again before you next use it.', confirmLabel: 'Stop', destructive: true, onConfirm: async () => {
      setStopping(true);
      setError('');
      const ok = await consent.withdraw().catch(() => false);
      setStopping(false);
      if (!ok) { setError('That did not go through. Check your connection and try again.'); return; }
      // Its morning alerts stop with it.
      void clearPlanReminders();
    } });
  };

  const load = useCallback(() => {
    setFailed(false);
    setMemory(undefined);
    fetchCoachMemory().then(setMemory).catch(() => { setMemory(null); setFailed(true); });
  }, []);
  useEffect(load, [load]);

  const clear = () => {
    confirm({ title: 'Clear coach memory?', message: 'Its notes and your recent chats are deleted, so it starts fresh.', confirmLabel: 'Clear', destructive: true, onConfirm: async () => {
      setBusy(true);
      setError('');
      try {
        await clearCoachMemory();
        setMemory({ summary: '', exchanges: [], updatedAt: null, remaining: memory?.remaining ?? 20 });
      } catch {
        setError('That did not clear. Check your connection and try again.');
      } finally {
        setBusy(false);
      }
    } });
  };

  const empty = !memory || (!memory.summary && memory.exchanges.length === 0);

  // No boxes (owner, Nov 28: "redo 46"), with nothing remembered yet: three parts, each in its own place.
  // What the page is, at the top as its opening line; the empty state centred in the space that is left (a single
  // statement, at its optical middle); and the way out of the AI coach at the foot of the page, on a hairline, as a
  // settings page ends with its account action, not floating under the note.
  if (noBoxes(46) && memory !== undefined && (failed || empty)) {
    return (
      <Screen title="Coach memory" compactTitle onBack={() => goBack('/account')} fill>
        <Text style={[styles.lead, styles.plainLead]}>
          The coach keeps short notes so it does not start from zero each time: what you are working on, what it told you, and whether you said it helped. Only you can see this here; the coach is powered by Anthropic, which receives what it needs to answer you.
        </Text>
        <PlainPage center>
          {failed
            ? <EmptyState spot={46} flush icon="cloud-offline-outline" title="Couldn’t load the notes" body="Check your connection and try again." action={{ label: 'Try again', onPress: load }} />
            : <EmptyState spot={46} flush icon="document-text-outline" title="Nothing remembered yet" body="Ask the coach something and its notes start here." />}
        </PlainPage>
        {error ? <Text style={[styles.error, { paddingTop: spacing.md }]}>{error}</Text> : null}
        {consent.agreed ? (
          <View style={styles.plainFoot}>
            <TextAction label="Stop using the AI coach" loading={stopping} onPress={stop} style={styles.plainStop} />
          </View>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen title="Coach memory" compactTitle onBack={() => goBack('/account')}>
      <Text style={styles.lead}>
        The coach keeps short notes so it does not start from zero each time: what you are working on, what it told you, and whether you said it helped. Only you can see this here; the coach is powered by Anthropic, which receives what it needs to answer you.
      </Text>
      {memory === undefined ? <View style={{ paddingVertical: 48, alignItems: 'center' }}><CourtSpinner size={28} /></View> : failed ? (
        <EmptyState spot={46} icon="cloud-offline-outline" title="Couldn’t load the notes" body="Check your connection and try again." action={{ label: 'Try again', onPress: load }} />
      ) : empty ? (
        <EmptyState spot={46} icon="document-text-outline" title="Nothing remembered yet" body="Ask the coach something and its notes start here." />
      ) : (
        <>
          {memory.summary ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Notes</Text>
              <Text style={styles.summary}>{memory.summary}</Text>
              {memory.updatedAt ? <Text style={styles.meta}>Updated {relativeAgo(memory.updatedAt)}</Text> : null}
            </View>
          ) : null}
          <Text style={styles.cardTitle}>Recent conversation</Text>
          <View style={styles.thread}>
            {memory.exchanges.slice(-10).map((e: CoachMemory['exchanges'][number], i: number) => (
              <View key={i} style={[styles.bubble, e.role === 'user' ? styles.mine : styles.theirs]}>
                <Text style={[styles.bubbleText, e.role === 'user' && { color: colors.brandInk }]}>{e.body}</Text>
              </View>
            ))}
          </View>
          {noBoxes(46) ? <TextAction label="Clear everything the coach remembers" tone="danger" loading={busy} onPress={clear} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} /> : <Button label="Clear everything the coach remembers" variant="danger" loading={busy} onPress={clear} full />}
        </>
      )}
      {/* Said whatever is above: a Stop that did not go through, with nothing remembered yet, said nothing before. */}
      {error ? <Text style={[styles.error, { paddingTop: spacing.md }]}>{error}</Text> : null}
      {consent.agreed ? (
        <View style={{ paddingTop: spacing.lg }}>
          {/* No boxes: a quiet way out in words, not a full-width box. */}
          {noBoxes(46) ? <TextAction label="Stop using the AI coach" tone="muted" loading={stopping} onPress={stop} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} /> : <Button label="Stop using the AI coach" variant="secondary" loading={stopping} onPress={stop} full />}
        </View>
      ) : null}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  lead: { ...typography.small, color: colors.textMuted, lineHeight: 20, paddingBottom: spacing.lg },
  // No boxes: the opening line at body size (it is the page's own words, not a caption), the account action at the foot.
  plainLead: { ...typography.body, lineHeight: 22, paddingTop: spacing.sm, paddingBottom: 0 },
  plainFoot: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  plainStop: { alignSelf: 'flex-start', paddingHorizontal: 0, alignItems: 'flex-start' },
  card: { padding: spacing.lg, borderRadius: corner(20), borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface, gap: spacing.sm, marginBottom: spacing.lg },
  cardTitle: { ...typography.smallStrong, color: colors.textMuted, paddingBottom: spacing.xs },
  error: { ...typography.small, color: colors.danger, textAlign: 'center', paddingBottom: spacing.sm },
  summary: { ...typography.body, color: colors.text, lineHeight: 22 },
  meta: { ...typography.caption, color: colors.textFaint, letterSpacing: 0 },
  thread: { gap: spacing.sm, paddingBottom: spacing.xl },
  bubble: { maxWidth: '85%', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.brand },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surfaceAlt },
  bubbleText: { ...typography.small, color: colors.text, lineHeight: 19 },
});
