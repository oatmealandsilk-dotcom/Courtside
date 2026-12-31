import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { PollView } from '@/components/PollView';
import { StillComing } from '@/components/StillComing';
import { InkButton } from '@/components/plain/Plain';
import { Avatar } from '@/components/ui';
import { QUESTION_OF_WEEK_MS } from '@/data/api';
import type { Question } from '@/data/types';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayOnePage, type PathProps } from './DayOnePage';

/** How long the pinned question is waited for before one is picked without it. */
const LOOK_MS = 2000;
/** A thread this old is not today's conversation. */
const RECENT_MS = 45 * 86_400_000;

/**
 * "Get tips and talk tennis". A vote, the easiest first thing to do and one that works in every town: the question of the
 * week when it has a poll, else the liveliest recent poll, else a recent question people are answering. After the vote, how
 * everyone else voted and what they said, with a place to say why.
 */
export function TalkPath({ onBack, onDone }: PathProps) {
  const styles = useThemedStyles(styleDefinitions);
  const { questions, answers, users, blockedIds, blockedMeIds, mutedIds, currentUserId, pinnedQuestion, actions } = useApp();
  const loading = useStillLoading();
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => { if (live) setLooked(true); }, LOOK_MS);
    void actions.loadPinnedQuestion().catch(() => undefined).finally(() => { if (live) setLooked(true); });
    return () => { live = false; clearTimeout(t); };
  }, [actions]);
  const hidden = useMemo(() => new Set([...blockedIds, ...blockedMeIds, ...mutedIds]), [blockedIds, blockedMeIds, mutedIds]);
  const pinnedNow = pinnedQuestion && Date.now() - Date.parse(pinnedQuestion.pinnedAt) < QUESTION_OF_WEEK_MS ? pinnedQuestion.id : null;
  const pick = useMemo(() => {
    if (loading || !looked) return undefined;
    const said = (q: Question) => answers.filter((a) => a.questionId === q.id && !a.removed).length;
    const votes = (q: Question) => q.poll?.counts.reduce((a, b) => a + b, 0) ?? 0;
    const open = questions.filter((q) => !q.removed && !q.source && q.authorId !== currentUserId && !hidden.has(q.authorId) && users.some((u) => u.id === q.authorId));
    const pinned = open.find((q) => q.id === pinnedNow);
    if (pinned?.poll) return pinned.id;
    const recent = open.filter((q) => Date.now() - Date.parse(q.createdAt) < RECENT_MS);
    const poll = recent.filter((q) => q.poll).sort((a, b) => votes(b) - votes(a) || Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    return (poll ?? pinned ?? recent.sort((a, b) => said(b) - said(a) || Date.parse(b.createdAt) - Date.parse(a.createdAt))[0])?.id ?? null;
  }, [loading, looked, questions, answers, currentUserId, hidden, users, pinnedNow]);
  // Settled once: a vote coming in never swaps the question being read.
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => { if (id === undefined && pick !== undefined) setId(pick); }, [id, pick]);
  const question = questions.find((q) => q.id === id && !q.removed);

  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mine = question ? answers.find((a) => a.questionId === question.id && a.authorId === currentUserId && !a.removed) : undefined;
  const voted = question?.poll?.myVote !== undefined;
  const own = { label: 'Ask my own question', onPress: () => onDone(() => router.push('/ask')) };

  if (id === undefined) return <DayOnePage step="talk-wait" title="Talk tennis" onBack={onBack}><StillComing /></DayOnePage>;
  if (!question) {
    return <DayOnePage step="talk-none" title="Ask the first question" lead="Strings, second serves, a line call you’re still angry about. Players here will answer." onBack={onBack} main={{ label: 'Ask a question', onPress: own.onPress }} quiet={{ label: 'Skip', onPress: () => onDone() }} />;
  }
  const open = !question.poll || voted;
  const said = answers
    .filter((a) => a.questionId === question.id && !a.parentAnswerId && !a.removed && !a.hiddenByWords && !hidden.has(a.authorId) && a.authorId !== currentUserId && a.body.trim())
    .sort((a, b) => b.votes - a.votes || Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 2);
  const chose = voted ? question.poll!.options[question.poll!.myVote!] : null;
  const ask = chose && chose.length <= 24 ? `Why “${chose}”?` : chose ? 'Why that one?' : 'What would you say?';
  const send = async () => {
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setError('');
    const r = await actions.addAnswer(question.id, body).catch(() => 'failed' as const);
    setBusy(false);
    if (r === 'failed') setError('That didn’t send. Try again.');
    else if (!r) setDraft('');
  };
  const people = [...said, ...(mine ? [mine] : [])];
  return (
    <DayOnePage
      step="talk" onBack={onBack} title={question.title} lead={question.id === pinnedNow ? 'This week’s question' : undefined}
      main={open ? { label: mine || voted ? 'See the discussion' : 'Skip', onPress: () => onDone(mine || voted ? () => router.push(`/question/${question.id}`) : undefined) } : undefined}
      quiet={own}
    >
      {question.poll ? <PollView question={question} /> : null}
      {question.poll && !voted ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>Tap one to see what other players said.</Text> : null}
      {open && people.length ? (
        <View style={question.poll ? styles.answers : null}>
          {people.map((a) => {
            const who = users.find((u) => u.id === a.authorId);
            return who ? (
              <View key={a.id} style={styles.answer}>
                <Avatar name={who.name} seed={who.avatarSeed} uri={who.avatarUrl} size={36} quiet />
                <View style={styles.words}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{a === mine ? 'You' : who.name}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.body} numberOfLines={5}>{a.body}</Text>
                </View>
              </View>
            ) : null;
          })}
        </View>
      ) : null}
      {open && !mine ? (
        <View style={styles.writing}>
          <TextInput
            accessibilityLabel={ask} placeholder={ask} placeholderTextColor={colors.textMuted} value={draft} onChangeText={(t) => { setDraft(t); setError(''); }}
            multiline maxLength={1000} maxFontSizeMultiplier={TextScale.CARD} style={styles.input}
          />
          {draft.trim() ? <InkButton small label="Send" loading={busy} onPress={() => { void send(); }} style={styles.send} /> : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityLiveRegion="polite" style={[styles.small, !!error && { color: colors.danger }]}>{error || 'We’ll tell you when someone replies.'}</Text>
        </View>
      ) : null}
      {mine ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.after]}>We’ll tell you when someone replies.</Text> : null}
    </DayOnePage>
  );
}

const styleDefinitions = StyleSheet.create({
  hint: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  small: { ...typography.small, color: colors.textMuted },
  after: { marginTop: spacing.md },
  answers: { marginTop: spacing.lg },
  answer: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...typography.smallStrong, color: colors.text },
  body: { ...typography.body, color: colors.text },
  writing: { marginTop: spacing.lg, gap: spacing.sm },
  input: { ...typography.body, color: colors.text, minHeight: 48, maxHeight: 140, borderRadius: corner(14), borderWidth: 1, borderColor: colors.borderStrong, paddingHorizontal: spacing.lg, paddingTop: 13, paddingBottom: 13 },
  send: { alignSelf: 'flex-end' },
});
