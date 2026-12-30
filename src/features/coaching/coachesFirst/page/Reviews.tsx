import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated from 'react-native-reanimated';

import { Press } from '@/components/Press';
import { PlayerName } from '@/components/PlayerName';
import { Button, Collapse, Field } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import type { CoachReview, ID } from '@/data/types';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { afterReport } from '@/features/moderation/reportThanks';
import { confirmReport } from '@/lib/confirm';
import { dropWords, keepWords, wordsFor } from '@/lib/keptWords';
import { show as showToast } from '@/lib/toast';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { Head } from '../Parts';
import { firstOf } from '../words';
import { ARRIVE } from './arrive';
import { withWebReach } from '@/components/WebHitSlop';
import { cutWords } from '@/lib/cutWords';

/** Reviews on the page before "See all", and how many more each tap brings. */
const SHOWN = 2;
const MORE = 30;
const STARS = [1, 2, 3, 4, 5];
/** The longest review the database keeps (coach_reviews.body, migration 35). */
const REVIEW_MAX = 1200;

/**
 * What players wrote about the coach. "See all" opens the rest under the first two. A player the coach has answered in
 * a private booking, or who has had a lesson with them, can rate them here. Hold someone else's review to report it.
 */
export function Reviews({ coachId, first, reviews, canReview, rateRef }: { coachId: ID; first: string; reviews: CoachReview[]; canReview: boolean; rateRef?: React.Ref<View> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId: me, actions } = useApp();
  const [most, setMost] = useState(SHOWN);
  const [stars, setStars] = useState(0);
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const written = useRef({ stars, body });
  written.current = { stars, body };
  // A review that didn't post once this page had been left: its stars and words are back as the form opens (keptWords).
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const kept = `review:${coachId}`;
  useEffect(() => {
    const back = canReview && !written.current.body.trim() ? wordsFor(me, kept) : undefined;
    if (back) { setStars(back.stars ?? 0); setBody(back.text); }
  }, [canReview, me, kept]);
  // (A review just posted is in the list, so the part stays while the form folds shut.)
  if (!reviews.length && !canReview) return null;

  const post = () => {
    if (!stars || !body.trim() || posting) return;
    setPosting(true);
    // Words CourtSide refuses are said here, and your review stays to change.
    const keep = () => { if (!here.current) keepWords(me, kept, { text: written.current.body, stars: written.current.stars }); };
    dropWords(kept);
    void refusedAsTyped(actions.wordsRefused, () => [written.current.body]).then(async (refused) => {
      if (refused) { keep(); showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and post again.', icon: 'alert-circle-outline', long: true }); return; }
      // As it is by now: a typo put right while it was being looked at goes with it. Emptied meanwhile, it stays.
      const { stars, body: words } = written.current;
      if (!stars || !words.trim()) return;
      // Emptied once it is in: one that didn't post comes back with its words still here (its toast says why).
      if (await actions.addCoachReview(coachId, stars, words)) setBody((now) => (now === words ? '' : now));
      else keep();
    }).finally(() => setPosting(false));
  };
  const all = reviews.length <= most;
  return (
    <>
      <Head title="Reviews" action={!all && most === SHOWN ? { label: 'See all', spoken: 'See all reviews', onPress: () => setMost(MORE) } : undefined} />
      {me ? (
        <Collapse open={canReview}>
          <View style={styles.form}>
            <View ref={rateRef} style={styles.rate}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>Rate {first}</Text>
              <View style={styles.stars}>
                {STARS.map((i) => (
                  <Press key={i} accessibilityRole="radio" accessibilityState={{ selected: stars === i }} accessibilityLabel={`${i} star${i > 1 ? 's' : ''}`} onPress={() => setStars(i)} style={styles.star}>
                    <Ionicons name={i <= stars ? 'star' : 'star-outline'} size={22} color={i <= stars ? colors.text : colors.textFaint} />
                  </Press>
                ))}
              </View>
            </View>
            <Fold open={stars > 0} gap={spacing.md}>
              <View style={styles.box}>
                <Field value={body} onChangeText={setBody} placeholder="Your review" multiline minHeight={70} maxLength={REVIEW_MAX} />
                <Button label="Post review" disabled={!stars || !body.trim()} loading={posting} onPress={post} full />
              </View>
            </Fold>
          </View>
        </Collapse>
      ) : null}
      {reviews.slice(0, most).map((r, i) => {
        const author = users.find((u) => u.id === r.authorId);
        const mine = r.authorId === me;
        // Someone else's review: hold it to report it, as with a comment.
        const report = me && !mine ? () => confirmReport('review', () => {
          afterReport(actions.reportUser(r.authorId, `coach-review:${r.id}`, cutWords(r.body, 300)), author, actions);
        }) : undefined;
        return (
          <Reanimated.View key={r.id} entering={ARRIVE} style={[styles.review, i > 0 && styles.line]}>
            <View style={styles.who}>
              <PlayerName userId={author?.id} style={styles.name}>{mine ? 'You' : firstOf(author?.name, 'A player')}</PlayerName>
              <View accessible accessibilityLabel={`${r.rating} ${r.rating === 1 ? 'star' : 'stars'}`} style={styles.rated}>
                <Ionicons name="star" size={11} color={colors.text} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rating}>{r.rating}</Text>
              </View>
            </View>
            {r.body ? (report ? (
              <Pressable
                accessibilityHint="Hold to report"
                accessibilityActions={[{ name: 'longpress', label: 'Report review' }]}
                onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'longpress') report(); }}
                onLongPress={report}
                delayLongPress={400}
                style={({ pressed }) => pressed && styles.held}
              >
                <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.body}>{r.body}</Text>
              </Pressable>
            ) : <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.body}>{r.body}</Text>) : null}
          </Reanimated.View>
        );
      })}
      {!all && most > SHOWN ? (
        <Pressable accessibilityRole="button" accessibilityLabel="More reviews" onPress={() => setMost((n) => n + MORE)} hitSlop={13} style={({ pressed }) => [styles.more, pressed && styles.held]}>
          {withWebReach(<Text maxFontSizeMultiplier={TextScale.CARD} style={styles.moreWord}>More reviews</Text>, 13)}
        </Pressable>
      ) : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  form: { paddingTop: spacing.sm },
  rate: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  stars: { flexDirection: 'row', marginRight: -11 },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  box: { gap: spacing.md, paddingBottom: spacing.sm },
  review: { paddingVertical: 10, gap: 2 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  held: { opacity: PRESS_DIM },
  who: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  rating: { ...font('500'), fontSize: 13, lineHeight: 18, color: colors.text, fontVariant: ['tabular-nums'] },
  body: { ...typography.body, lineHeight: 21, color: colors.text },
  more: { alignSelf: 'flex-start', marginVertical: spacing.sm },
  moreWord: { ...typography.smallStrong, lineHeight: 18, color: colors.text },
});
