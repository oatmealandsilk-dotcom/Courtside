import React, { useMemo, useState } from 'react';
import { PaneFade } from '@/components/PickEase';
import { JoinLead } from '@/features/events/Join';
import { Run } from '@/features/events/Run';
import { SideTabs } from '@/features/events/SideTabs';
import { useSide } from '@/features/events/side';
import { EVENTS_TAB, TAB_WORD } from '@/features/events/switch';
import { useEvents } from '@/features/events/useEvents';
import { useFloatTopOn, useTopFadeOn } from '@/features/topBar/topFade';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { InboxButton, NotificationButton } from '@/components/InboxButton';
import { TopRoundIcon, useSlimTopOn } from '@/features/topBar/TopBar';
import { useTopBarSlim } from '@/features/topBar/topBarLook';
import { SwipePressable } from '@/components/SwipePressable';
import { Screen } from '@/components/ui';
import { useAiCoachOn } from '@/features/aiCoach/switch';
import { useStudioLine } from '@/features/coaching/useStudio';
import { GuestJoinCard } from '@/features/guest/GuestFindPlayers';
import { LessonRow } from '@/features/lessons/LessonRow';
import { isAhead } from '@/features/lessons/times';
import { useMyLessons } from '@/features/lessons/useLessons';
import { GuestSignIn } from '@/features/guest/GuestSignIn';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { useSimTrace } from '@/lib/simTrace';
import { useApp } from '@/store/AppContext';
import { colors, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { AskField } from './AskField';
import { Faces } from './Faces';
import { applyWords, unansweredCount } from './model';
import { ApplyLine, Head, LinkRow, Note } from './Parts';
import { Places } from './Places';
import { QuestionRow } from './QuestionRow';
import { useShape } from './shape';
import { firstOf } from './words';
import { useNotHere, useTabQuestions } from './useCoaching';

/**
 * The Coaching tab with the coaches first (owner, Dec 14, from the pictures: "coaching-C"; switch in ./reach): the
 * people you can ask, the box to ask in, the AI coach, then questions with what a coach said, yours first. What shows
 * and in which order is worked out in ./model.
 */
export function CoachingTab() {
  useSimTrace('Coaching');
  useTheme();
  const { coaches, users, coachQuestions, coachApplications, coachReviews, currentUserId: me, currentUser, blockedIds, blockedMeIds, actions, isGuest, guestLoaded, error } = useApp();
  const aiCoachOn = useAiCoachOn();
  const topBarSlim = useTopBarSlim();
  const topFade = useTopFadeOn();
  const notHere = useNotHere();
  const { lessons } = useMyLessons();
  const { shown: questions, more } = useTabQuestions();

  // Everyone sees listed coaches, in the order they come; never one blocked either way (the owner's blocking rule).
  const faces = useMemo(() => {
    if (notHere) return [];
    const hidden = new Set([...blockedIds, ...blockedMeIds]);
    return coaches.filter((c) => c.listed !== false && !hidden.has(c.userId)).map((coach) => ({ coach, user: users.find((u) => u.id === coach.userId) }));
  }, [notHere, coaches, users, blockedIds, blockedMeIds]);
  const myCoach = coaches.find((c) => c.userId === me);
  // Lessons you take, to come; and the last one taken, until you have reviewed its coach (three days, then it goes).
  const taken = Array.isArray(lessons) ? lessons.filter((l) => !l.yours) : [];
  const coming = taken.filter((l) => isAhead(l)).slice(0, 3);
  const toReview = [...taken].reverse().find((l) => !l.cancelledBy && !isAhead(l) && Date.now() - Date.parse(l.endsAt) < 3 * 86_400_000 && !coachReviews.some((r) => r.coachId === l.coachId && r.authorId === me));
  const studio = useStudioLine(myCoach);
  const unanswered = unansweredCount(coachQuestions);
  const asked = useMemo(() => coachQuestions.some((q) => q.authorId === me), [coachQuestions, me]);
  const application = applyWords(coachApplications, me);
  // An application on its way is at the top; any other time its line is the last one.
  const applied = !currentUser?.isCoach && (application.link === 'Received' || application.link === 'In review');

  // On its way: the page keeps its places. It did not come (no signal): said below, never "No coaches yet".
  const waiting = !error && (isGuest ? !guestLoaded && !faces.length && !coachQuestions.length : notHere);
  const failed = notHere && !!error;
  // The AI coach's row asks the server whether it is on: until that is known, as it was the last time.
  const shape = useShape(me, aiCoachOn === undefined || waiting || error ? null : { first: !asked, top: !!studio || !!currentUser?.isCoach || applied, faces: faces.length > 0, ai: aiCoachOn });
  const aiOn = aiCoachOn ?? shape.ai;
  const [retrying, setRetrying] = useState(false);
  const retry = () => { setRetrying(true); void Promise.resolve(actions.retryLoad()).finally(() => setRetrying(false)); };

  const top = studio ? <LinkRow title="Coach studio" line={studio.line} href="/coach-studio" spoken={`Coach studio. ${studio.line}`} />
    : currentUser?.isCoach ? <LinkRow title={unanswered ? `${unanswered} ${unanswered === 1 ? 'question needs' : 'questions need'} an answer` : 'Questions from players'} href="/coach-inbox" />
    : applied ? <LinkRow title={application.lead} line={application.link} href="/coach-apply?from=app" />
    : null;
  // A visitor with no coach to show yet (only public adults' pages show signed out): the way in, in the page, in place
  // of the box and of "No coaches yet".
  const join = isGuest && !faces.length;
  // The slim top (topBarLook 'slim', on a phone), and the floating top (topFade '7'): the same three as round glass buttons.
  const floatTop = useFloatTopOn();
  const slimTop = useSlimTopOn() || floatTop;

  // Events (features/events/switch): Join is what you are going to, what is on near you and the coaches; Run is what you run.
  const on = EVENTS_TAB === 'on';
  const events = useEvents();
  const [side, setSide] = useSide(me);
  const running = on && !isGuest && side === 'run';

  return (
    <Screen
      memoryKey="coaches"
      title={TAB_WORD}
      wash
      slimTop={topBarSlim} fadeTop={topFade}
      slimRowHold={!isGuest}
      onRefresh={isDesktopBrowser() ? undefined : actions.refresh}
      right={isGuest ? <GuestSignIn floating={floatTop} /> : slimTop ? (
        <>
          <NotificationButton round />
          <InboxButton variant="round" coaching />
          <TopRoundIcon icon="search" label="Search coaches and players" onPress={() => router.push({ pathname: '/search', params: { scope: 'coaches' } })} />
        </>
      ) : (
        // Bell, chats, search: the same three, sizes and spacing as Community's header.
        <View style={styles.header}>
          <NotificationButton size={25} />
          <InboxButton size={27} coaching />
          <SwipePressable accessibilityRole="link" accessibilityLabel="Search coaches and players" onPress={() => router.push({ pathname: '/search', params: { scope: 'coaches' } })} hitSlop={8}>
            <Ionicons name="search" size={23} color={colors.text} />
          </SwipePressable>
        </View>
      )}
    >
      {on && !isGuest ? <SideTabs side={side} onSide={setSide} /> : null}
      <PaneFade of={running ? 'run' : 'join'}>
      {running ? <Run run={events.run} unmarked={events.unmarked} studio={studio} /> : waiting ? (isGuest && !shape.faces ? JOIN : <Places {...shape} ai={aiOn} />) : (
        <>
          {on && !(isGuest && !events.near.length) ? <JoinLead going={events.going} near={events.near} /> : null}
          {on && studio ? null : top}
          {on && faces.length ? <Head title="Coaches" /> : null}
          {toReview ? <LinkRow title={`How was your lesson with ${firstOf(users.find((u) => u.id === toReview.coachUserId)?.name, 'your coach')}?`} line="Leave a review" href={`/lesson?id=${toReview.id}`} /> : null}
          {on ? null : coming.map((l) => <LessonRow key={l.id} lesson={l} />)}
          {faces.length ? <Faces faces={faces} below={on || !!top || !!toReview || coming.length > 0} /> : null}
          {join ? JOIN : <AskField guest={isGuest} first={!asked && !failed} lead={!on && !top && !toReview && !coming.length && !faces.length} free={faces.length > 0} />}
          {aiOn ? <View style={styles.ai}><LinkRow title="AI coach" line="Answers now, plans your week" href="/ai-coach" spoken="AI coach" /></View> : null}
          {failed ? <Note title="Couldn’t load the coaches" line="Check your connection and try again." action={{ label: retrying ? 'Trying…' : 'Try again', onPress: retry }} />
            : !faces.length && !join ? <Note title="No coaches yet" line="Your questions stay up until one answers." /> : null}
          {questions.length && !failed ? (
            <>
              <Head title="Questions" close={aiOn && faces.length > 0} action={more ? { label: 'See all', spoken: 'See all questions', onPress: () => router.push('/coach-questions') } : undefined} />
              {questions.map((item, i) => <QuestionRow key={item.key} item={item} first={i === 0} />)}
            </>
          ) : null}
          {/* Applying to coach needs an account, and a coach has no need of it. */}
          {currentUser?.isCoach || applied || failed || join ? null : <ApplyLine {...application} />}
        </>
      )}
      </PaneFade>
    </Screen>
  );
}

const JOIN = <GuestJoinCard green body="Make a free account to ask a coach about your game and see coaches near you." />;

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  ai: { marginTop: spacing.sm },
});
