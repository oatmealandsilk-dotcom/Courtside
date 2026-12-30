/**
 * Rule-based stand-in for the AI coach.
 *
 * This is deliberately deterministic and readable: it takes the same inputs a
 * real model would be given (player profile, constraints, tournament calendar,
 * recent recovery/nutrition) and produces a structured TrainingPlan. When a
 * real model is wired up, keep the inputs and the TrainingPlan shape and swap
 * the body of `generatePlan`.
 *
 * TODO(ai): replace with a server call that sends {profile, constraints,
 * tournaments, healthHistory, recentSessions} and returns TrainingPlan JSON.
 */

import type {
  Constraint,
  DailyHealth,
  PlayStyle,
  PlayerProfile,
  SurfacePreference,
  TrainingBlock,
  TrainingDay,
  TrainingPlan,
  TrainingBlockKind,
  TournamentEntry,
} from '@/data/types';
import { daysUntil } from '@/features/players/tennisProfile';

export interface PlanInputs {
  profile: PlayerProfile;
  health: DailyHealth[];
  now?: Date;
}

const STYLE_FOCUS: Record<PlayStyle, string[]> = {
  'aggressive-baseliner': ['First-strike patterns', 'Serve +1 forehand', 'Recovery footwork after the big ball'],
  counterpuncher: ['Depth under pressure', 'Changing direction on the run', 'Finding a first strike of your own'],
  'all-court': ['Transition timing', 'Approach shot quality', 'Volley punch and split step'],
  'serve-and-volley': ['First volley depth', 'Serve placement variety', 'Overhead under pressure'],
  pusher: ['Adding shape and pace', 'Attacking the short ball', 'Net comfort'],
};

const STYLE_PHRASE: Record<PlayStyle, string> = {
  'aggressive-baseliner': 'an aggressive baseline game',
  counterpuncher: 'a counterpunching game',
  'all-court': 'an all-court game',
  'serve-and-volley': 'a serve-and-volley game',
  pusher: "a retriever’s game",
};

const STYLE_NOUN: Record<PlayStyle, string> = {
  'aggressive-baseliner': 'an aggressive baseliner',
  counterpuncher: 'a counterpuncher',
  'all-court': 'an all-court player',
  'serve-and-volley': 'a serve-and-volley player',
  pusher: 'a retriever',
};

const SURFACE_NOTE: Record<SurfacePreference, string> = {
  hard: 'Hard court rewards taking time away. Keep the contact point in front.',
  clay: 'On clay the extra ball is free. Build points rather than ending them early.',
  grass: 'Low bounce means bend and short backswings. Slice is a weapon, not a bail-out.',
  indoor: 'Indoors the ball flies. Margin over the net matters more than usual.',
};

/**
 * No style picked (setup starts with none, Dec 15): the parts of the game every style needs, so the plan never
 * guesses one. A known style's own focus otherwise; an unknown word from an older app counts as none.
 */
const OPEN_FOCUS = ['Depth and direction under pressure', 'The first ball after the serve', 'Recovery footwork between shots'];

const styleOf = (p: Pick<PlayerProfile, 'playStyle'>): PlayStyle | undefined =>
  p.playStyle && Object.prototype.hasOwnProperty.call(STYLE_FOCUS, p.playStyle) ? p.playStyle : undefined;

const surfaceOf = (s: SurfacePreference | undefined): SurfacePreference | undefined =>
  s && Object.prototype.hasOwnProperty.call(SURFACE_NOTE, s) ? s : undefined;

const focusOf = (p: Pick<PlayerProfile, 'playStyle'>): string[] => {
  const style = styleOf(p);
  return style ? STYLE_FOCUS[style] : OPEN_FOCUS;
};

/**
 * How far off a tournament is, by the calendar (daysUntil, as the Tennis profile counts it): "5 days", "1 week", "10 days",
 * "3 weeks". It was counted in blocks of 24 hours rounded up, so a week off read "2 weeks" (sweep Dec 29).
 */
export function awayWords(days: number): string {
  if (days % 7 && days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const weeks = Math.round(days / 7);
  return `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
}

/*
 * Injuries as people type them ("Where" is an open box: "R shoulder", "Rotator cuff", "Shin splints"), by what the week then
 * spares: serves for one side of the body, jumps and bounds for the other. Whole words where a short one hides in another:
 * "arm" in "warm-up", "hip" in "whiplash", "hand" in "backhand", "shin" in "finishing". Run together ("shinsplints",
 * "lowback", "hipflexor") and commonly misspelled ("ankel", "archillies") as well: none of those spared anything (sweep Dec 30).
 */
const anyOf = (...parts: RegExp[]) => new RegExp(parts.map((part) => part.source).join('|'), 'i');
/** The middle of the body does both. */
const TRUNK = /\babs?\b|abdom(?:en|inal)|\bobliques?\b|\bribs?\b|intercostal|\bcore\b|\bstomach\b|\bside[ -]?strain/;
const ARM_INJURY = anyOf(
  /sh(?:ou|o|u)lde?r|rotator|\bcuff\b|\bslap (?:tear|lesion)|\bdelts?\b|deltoid|scapula|collar ?bone|clavicle|\bac joint|supraspinatus|infraspinatus/,
  // The shoulder's, unless they say it is the hip's.
  /^(?!.*\bhips?\b).*labr(?:um|al)/,
  /\bpecs?\b|pectoral|\blats?\b|\btraps?\b|trapezius|\bneck\b/,
  /elbow|epicondyl|\bucl\b|\bulnar?\b|\b(?:fore|upper|lower)?arms?\b|bicep|tricep/,
  /wrist|\bhands?\b|thumb|finger|\bpink(?:y|ie)\b(?! toe)|knuckle|\btfcc\b|carpal|quervain|scaphoid/,
  TRUNK,
);
const LEG_INJURY = anyOf(
  /knee|\b[amlp]cl\b|menisc|patell|osgood|\bit ?bands?\b|\bitbs?\b|iliotibial/,
  /\bhips?(?:flexors?)?\b|groin|adductor|abductor|psoas|piriformis|\bglutes?\b|glute(?:us|al)|hernia/,
  // "Back", but not "back from a cold" or "back to full training".
  /\b(?:low|lower|upper|mid|middle|bad|sore|stiff|tight|my)[ -]?back\b|\bback(?:s|ache|pain)?\b(?! (?:from|to|into)\b)|\bspin(?:e|al)\b|\btail ?bone\b|coccyx|\bdis[ck]s?\b|lumbar|\bl[45]\b|sciatic|sacroiliac|\bsi joint/,
  /\bham[ -]?strings?\b|\bhamm(?:y|ies?)\b|\bquads?\b|quadricep|thigh|\blegs?\b|\bfemur\b|\bcal(?:f|fs|ves)\b|\bshin(?:s|splints?)?\b|tibia|fibula/,
  /ank(?:le|el)|\bar?chil|\b(?:fore|mid)?foot\b|\bfeet\b|\bheels?\b|plantar|\btoe(?:s|nails?)?\b|metatars|sesamoid|\bbunions?\b|\barch(?:es)?\b|\bsever['\u2019]?s\b/,
  TRUNK,
);

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function block(
  id: string,
  title: string,
  kind: TrainingBlockKind,
  minutes: number,
  detail: string[],
  rationale: string,
): TrainingBlock {
  return { id, title, kind, minutes, detail, rationale };
}

export function generatePlan({ profile, health, now = new Date() }: PlanInputs): TrainingPlan {
  const activeConstraints: Constraint[] = profile.constraints.filter((c) => c.active);
  const shoulderLimited = activeConstraints.some(
    (c) => c.kind === 'injury' && ARM_INJURY.test(c.label),
  );
  const legLimited = activeConstraints.some(
    (c) => c.kind === 'injury' && LEG_INJURY.test(c.label),
  );

  const recentRecovery = avg(health.slice(0, 3).map((d) => d.recovery));
  const recentSleep = avg(health.slice(0, 3).map((d) => d.sleepHours));
  const recentProtein = avg(health.slice(0, 3).map((d) => d.proteinGrams));
  const lowRecovery = recentRecovery > 0 && recentRecovery < 65;

  const nextTournament: TournamentEntry | undefined = profile.tournaments
    .filter((t) => t.registered && daysUntil(t.startsAt, now) >= 0)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];

  const daysOut = nextTournament ? daysUntil(nextTournament.startsAt, now) : undefined;
  const taper = daysOut !== undefined && daysOut <= 7;
  const sharpening = daysOut !== undefined && daysOut > 7 && daysOut <= 28;

  // As many as were picked, 1 to 7. Not given: plan around three a week, a typical club player's rhythm.
  const sessions = Math.max(1, Math.min(7, Math.round(profile.sessionsPerWeek ?? 3)));
  const focusAreas = focusOf(profile).slice(0, sharpening ? 2 : 3);

  const cautions: string[] = [];
  for (const c of activeConstraints) {
    cautions.push(c.note ? `${c.label}: ${c.note}` : c.label);
  }
  if (lowRecovery) {
    cautions.push(
      `Recovery has averaged ${Math.round(recentRecovery)} over three days with ${recentSleep.toFixed(
        1,
      )}h sleep. Intensity is dialled back this week. Earn it back before adding load.`,
    );
  }
  if (recentProtein > 0 && recentProtein < 1.4 * 70) {
    cautions.push(
      `Protein is averaging ${Math.round(recentProtein)}g/day. On heavy weeks that is on the low side for recovery.`,
    );
  }

  const days: TrainingDay[] = [];
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // Spread the available sessions across the week, keeping Sunday light: rest, or with seven picked the easy one.
  const trainingDayIndexes = pickTrainingDays(sessions);

  for (let i = 0; i < 7; i += 1) {
    const isTraining = trainingDayIndexes.includes(i);
    if (!isTraining) {
      days.push({
        id: `d${i}`,
        dayIndex: i,
        label: labels[i],
        restDay: true,
        blocks: [
          block(
            `d${i}-rest`,
            'Active recovery',
            'recovery',
            25,
            ['20 min easy walk or spin', 'Hips and thoracic mobility', 'Shoulder band work, light'],
            'Rest days are where the adaptation happens. Keep it genuinely easy.',
          ),
        ],
      });
      continue;
    }

    const slot = trainingDayIndexes.indexOf(i);
    days.push({
      id: `d${i}`,
      dayIndex: i,
      label: labels[i],
      restDay: false,
      blocks: buildBlocks({
        slot,
        totalSlots: trainingDayIndexes.length,
        profile,
        shoulderLimited,
        legLimited,
        lowRecovery,
        taper,
        sharpening,
      }),
    });
  }

  const headline = taper
    ? `Race week: ${nextTournament?.name}`
    : sharpening && nextTournament
      ? `${awayWords(daysOut)} to ${nextTournament.name}`
      : lowRecovery
        ? 'Rebuild week'
        : 'Base and sharpening week';

  const summaryParts: string[] = [];
  const ratingLabel =
    profile.skillSystem === 'NTRP' ? profile.rating.toFixed(1) : String(profile.rating);
  const style = styleOf(profile);
  summaryParts.push(
    // No rating given: none said.
    `${sessions} ${sessions === 1 ? 'session' : 'sessions'} built around ${style ? STYLE_PHRASE[style] : 'your game'}${profile.rating > 0 ? ` at ${profile.skillSystem} ${ratingLabel}` : ''}.`,
  );
  if (sessions === 7) summaryParts.push('Sunday is a very easy one on purpose, so the other six can count.');
  // A court's note only for a court that was picked: a tournament or a player with none gets none.
  const eventCourt = nextTournament ? surfaceOf(nextTournament.surface) : undefined;
  const ownCourt = surfaceOf(profile.preferredSurface);
  if (nextTournament) {
    summaryParts.push(
      taper
        ? `${nextTournament.name} is ${daysOut === 0 ? 'today' : daysOut === 1 ? 'tomorrow' : daysOut === 7 ? 'a week away' : `${daysOut} days away`}, so volume drops and everything becomes short and sharp.`
        : `${nextTournament.name} is ${awayWords(daysOut ?? 0)} out${eventCourt ? ` on ${eventCourt}. ${SURFACE_NOTE[eventCourt]}` : '.'}`,
    );
  } else if (ownCourt) {
    summaryParts.push(SURFACE_NOTE[ownCourt]);
  }
  // One session a week is a match, with no serve practice to cap.
  if (shoulderLimited && sessions > 1) {
    summaryParts.push('Serve practice is capped and never lands two days in a row.');
  }
  // What low recovery changes (buildBlocks). Race week is as short without it.
  if (lowRecovery && !taper) {
    summaryParts.push('Recovery numbers are down, so sessions are shorter this week.');
  }

  // The week's Monday, as the coach's own week has it (fetchAiPlan): "Week of" over a Mon–Sun strip.
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  return {
    id: `plan-${now.toISOString().slice(0, 10)}`,
    generatedAt: now.toISOString(),
    weekOf: monday.toISOString(),
    headline,
    summary: summaryParts.join(' '),
    focusAreas,
    days,
    cautions,
  };
}

function pickTrainingDays(sessions: number): number[] {
  const patterns: Record<number, number[]> = {
    1: [5],
    2: [1, 4],
    3: [0, 2, 5],
    4: [0, 2, 4, 5],
    5: [0, 1, 3, 4, 5],
    6: [0, 1, 2, 3, 4, 5],
    7: [0, 1, 2, 3, 4, 5, 6],
  };
  return patterns[sessions] ?? [0, 2, 4];
}

interface BlockArgs {
  slot: number;
  totalSlots: number;
  profile: PlayerProfile;
  shoulderLimited: boolean;
  legLimited: boolean;
  lowRecovery: boolean;
  taper: boolean;
  sharpening: boolean;
}

function buildBlocks(args: BlockArgs): TrainingBlock[] {
  const { slot, totalSlots, profile, shoulderLimited, legLimited, lowRecovery, taper } = args;
  const blocks: TrainingBlock[] = [];
  const everyDay = totalSlots === 7;
  const isServeDay = slot % 2 === 0;
  // The week's last session. Every day picked: the one before it, as the last is the easy one.
  const isMatchDay = slot === (everyDay ? totalSlots - 2 : totalSlots - 1);
  const baseMinutes = taper ? 55 : lowRecovery ? 60 : 75;

  if (everyDay && slot === totalSlots - 1) {
    return [
      block(
        `s${slot}-easy`,
        'Easy hit',
        'on-court',
        30,
        ['Mini tennis, then soft crosscourt rallies', 'No serves and no points', 'Stop while it still feels fresh'],
        'Seven days in a row is a lot. Keeping this one easy is what lets the other six count.',
      ),
      block(
        `s${slot}-mobility`,
        'Mobility',
        'recovery',
        15,
        ['Hips and thoracic mobility', 'Easy walk to finish'],
        'The nearest thing to a rest day in your week. Keep it genuinely easy.',
      ),
    ];
  }

  blocks.push(
    block(
      `s${slot}-warmup`,
      'Warm-up',
      'on-court',
      12,
      ['Mini tennis to service line', 'Crosscourt rally, gradual pace', 'Six serves at 50%'],
      'Short, boring, non-negotiable. Cold shoulders are where serve injuries start.',
    ),
  );

  if (isMatchDay) {
    blocks.push(
      block(
        `s${slot}-match`,
        taper ? 'Sharp sets' : 'Match play',
        'match-play',
        baseMinutes,
        taper
          ? ['Two short sets to 4, no-ad', 'Play the patterns you will use in the draw', 'Stop while it still feels good']
          : ['Two full sets against someone who beats you sometimes', 'One tactical rule you must keep all match', 'Write down the score at every changeover'],
        taper
          ? 'Race week is about confidence and timing, not fitness. Leave the court wanting more.'
          : 'Practice only transfers if it is tested under a scoreboard.',
      ),
    );
  } else if (isServeDay) {
    const serveBalls = taper ? 60 : shoulderLimited ? 80 : 120;
    blocks.push(
      block(
        `s${slot}-serve`,
        'Serve block',
        'on-court',
        Math.round(baseMinutes * 0.45),
        [
          `${serveBalls} balls maximum${shoulderLimited ? ' (your cap)' : ''}`,
          'Alternate deuce and ad, targets in the corners',
          'Second serve to the backhand box, 3 sets of 10',
        ],
        shoulderLimited
          ? `Capped at ${serveBalls} balls because of the injury note on your profile. Quality over volume.`
          : 'Serve is the only shot nobody can take away from you. It gets its own block.',
      ),
      block(
        `s${slot}-patterns`,
        'Serve +1 patterns',
        'on-court',
        Math.round(baseMinutes * 0.55),
        [...focusOf(profile).slice(0, 2), 'Live points from the serve, first four shots only'],
        styleOf(profile)
          ? `Built for ${STYLE_NOUN[styleOf(profile) as PlayStyle]}: the first ball after the serve is where your game is decided.`
          : 'The first ball after the serve is where your game is decided.',
      ),
    );
  } else {
    blocks.push(
      block(
        `s${slot}-ground`,
        'Groundstroke and movement',
        'on-court',
        baseMinutes,
        [
          'Crosscourt depth game to 11, ball must land past the service line',
          'Change of direction drill, 4 x 90 seconds',
          'Short ball attack: approach and finish, 20 reps',
        ],
        'Depth and direction change are the two levers that move a rating. Everything else is downstream.',
      ),
    );
  }

  if (!taper && !isMatchDay) {
    blocks.push(
      block(
        `s${slot}-fitness`,
        legLimited ? 'Fitness (low impact)' : 'Off-court fitness',
        'fitness',
        lowRecovery ? 20 : 30,
        legLimited
          ? ['Bike intervals 6 x 1 min', 'Isometric split squat holds', 'Core anti-rotation, 3 sets']
          : [shoulderLimited ? 'Core anti-rotation, 3 sets' : 'Med ball rotational throws 4 x 6', 'Lateral bounds 4 x 6', 'Split squats 3 x 8/side', 'Copenhagen plank 3 x 30s'],
        legLimited
          ? 'Impact work is swapped out because of the injury note on your profile.'
          : 'Rotational power and single-leg control are what actually show up in a tennis point.',
      ),
    );
  }

  blocks.push(
    block(
      `s${slot}-cool`,
      'Cool-down',
      'recovery',
      10,
      shoulderLimited
        ? ['External rotation band work, 2 x 15', 'Sleeper stretch, 2 x 30s', 'Hip flexor and thoracic opener']
        : ['Hip flexor and hamstring, 2 x 30s each', 'Thoracic rotations', 'Two minutes of nasal breathing'],
      shoulderLimited
        ? 'Cuff work every single session is the cheapest insurance you can buy.'
        : 'Ten minutes now beats a week off later.',
    ),
  );

  return blocks;
}
