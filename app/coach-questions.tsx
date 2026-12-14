import React from 'react';
import { Redirect } from 'expo-router';

import { AllQuestions } from '@/features/coaching/coachesFirst/AllQuestions';
import { useCoachesFirst } from '@/features/coaching/coachesFirst/reach';

/** "See all" on the Coaching tab with the coaches first (its switch: features/coaching/coachesFirst/reach). */
export default function CoachQuestions() {
  return useCoachesFirst() ? <AllQuestions /> : <Redirect href="/coaches" />;
}
