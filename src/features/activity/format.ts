import type { DetectedActivity, HealthShareKey, ID, PracticeSession, SessionDetail, SessionWith, StatsSource } from '@/data/types';
import { localDay } from '@/features/practice/stats';
import { sessionPeople } from './sessionTags';
import { withShare } from './healthShare';
import { duration } from '@/lib/format';
import { canScore, scoreText } from './score';
import { formatDistance, inSentence, isTennisActivity, workoutName } from './workouts';
import { shownName } from '@/features/people/shownName';

/*
 * How a tracker's tennis session (or, from Apple Health, any workout:
 * migration 107) is put into words: its name, its day, its times, where it
 * came from, and the private line of numbers only its owner sees. Plain
 * functions, so the store and the screens say it the same way.
 */

/**
 * What the tracker itself called the session: "Tennis" only because the
 * tracker labelled it tennis (WHOOP's sport name, Apple's Tennis workout,
 * Fitbit's, Oura's or Polar's own activity type; the server files nothing
 * else, migrations 58 and 69), otherwise the tracker's own sport name as it
 * gave it ("Functional fitness"). Never a time of day: "Lunchtime tennis"
 * named something the tracker never said.
 */
export function sportName(sport: string | undefined | null): string {
  const words = (sport ?? '').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Activity';
}

/**
 * The words the server files a tracker's session under in Notifications
 * (migration 107's note_detected_activity): "Run · Tue · 32 min · from your
 * WHOOP"; tennis without its name ("1 hr 24 min · from your WHOOP"); the
 * weekday only when it is found more than 20 hours after it ended. For the
 * demo, which files its own.
 */
export function detectedNote(a: DetectedActivity, now = Date.now()): string {
  const m = a.minutes;
  const length = m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`;
  const day = Date.parse(a.endedAt) < now - 20 * 3_600_000 && a.tzOffsetMin != null
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.parse(a.startedAt) + a.tzOffsetMin * 60_000).getUTCDay()]
    : null;
  const who = a.source === 'whoop' ? 'your WHOOP'
    : a.source === 'apple-health' ? (/^Watch[0-9]+,[0-9]+$/.test(a.device ?? '') ? 'your Apple Watch' : 'Apple Health')
    : a.source === 'fitbit' ? 'your Fitbit' : a.source === 'oura' ? 'your Oura Ring' : a.source === 'polar' ? 'your Polar' : a.source === 'garmin' ? 'your Garmin' : 'your tracker';
  return `${[isTennisActivity(a) ? null : workoutName(a.sport), day, length].filter(Boolean).join(' · ')} · from ${who}`;
}

/** "Tennis", or a workout's name: "Run", "Strength training" (workouts.ts). */
export const activityTitle = (a: Pick<DetectedActivity, 'sport'>) => (isTennisActivity(a) ? sportName(a.sport || 'tennis') : workoutName(a.sport));

/** The calendar day it was played where it was played, when the tracker said where; otherwise on this phone's clock. */
export function activityDay(a: DetectedActivity): string {
  if (a.tzOffsetMin != null) return new Date(Date.parse(a.startedAt) + a.tzOffsetMin * 60000).toISOString().slice(0, 10);
  return localDay(a.startedAt);
}

/** "6:12 PM" → "6:12" and "pm", so a range can say "pm" once. A 24-hour clock has no mark. */
function clock(at: Date): { time: string; mark: string } {
  const s = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const m = /^(.*?)[\s ]*([AaPp][.]?[Mm][.]?)$/.exec(s);
  return m ? { time: m[1], mark: m[2].replace(/[.]/g, '').toLowerCase() } : { time: s, mark: '' };
}

/** "Today, 6:12–7:36 pm", "Yesterday, …" or "Mon Sep 29, …". `sep` goes between the day and the times. */
export function activityWhen(a: Pick<DetectedActivity, 'startedAt' | 'endedAt'>, now = new Date(), sep = ', '): string {
  const start = new Date(a.startedAt);
  const from = clock(start);
  const to = clock(new Date(a.endedAt));
  const range = from.mark === to.mark
    ? `${from.time}–${to.time}${to.mark ? ` ${to.mark}` : ''}`
    : `${from.time} ${from.mark}–${to.time} ${to.mark}`;
  const day = localDay(start);
  const label = day === localDay(now) ? 'Today'
    : day === localDay(now.getTime() - 86_400_000) ? 'Yesterday'
    // The locale's own order, without its commas, so the one comma left is the one before the times.
    : start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '');
  return `${label}${sep}${range}`;
}

/** "Today, 6:12 pm": only when it started, beside a length its player set (sessionLength.ts), which the recording's end no longer fits. */
export function activityStart(a: Pick<DetectedActivity, 'startedAt'>, now = new Date()): string {
  const from = clock(new Date(a.startedAt));
  return `${dayWords(localDay(a.startedAt), now)}, ${from.time}${from.mark ? ` ${from.mark}` : ''}`;
}

/** Which label a session's numbers carry: an Apple Watch only when the workout says it was saved by one. */
export function statsSourceOf(a: Pick<DetectedActivity, 'source' | 'device'>): StatsSource {
  if (a.source === 'whoop' || a.source === 'fitbit' || a.source === 'oura' || a.source === 'polar' || a.source === 'garmin') return a.source;
  if (a.source === 'apple-health') return /^Watch[0-9]+,[0-9]+$/.test(a.device ?? '') ? 'apple-watch' : 'apple-health';
  return 'health-connect';
}

/**
 * Where a post's numbers came from, in words only, never a logo: WHOOP's
 * own attribution wording, and "From …" for Apple's, so it reads as the
 * source rather than a device tag.
 */
export function sourceLabel(s: StatsSource, model?: string): string {
  switch (s) {
    case 'whoop': return 'Data by WHOOP';
    case 'apple-watch': return 'From Apple Watch';
    case 'apple-health': return 'From Apple Health';
    case 'fitbit': return 'From Fitbit';
    case 'oura': return 'From Oura';
    case 'polar': return 'From Polar';
    case 'garmin': return `From ${garminName(model)}`;
    default: return 'From Health Connect';
  }
}

/** A Garmin watch's model, without "Garmin" in front ("Venu 3"); undefined when Garmin named none. As the server's garmin_model (migration 308). */
export function garminModel(device: string | undefined | null): string | undefined {
  const m = (device ?? '').replace(/\s+/g, ' ').trim().replace(/^garmin( |$)/i, '').slice(0, 40).trim();
  return m && m.toLowerCase() !== 'unknown' ? m : undefined;
}

/** "Garmin Venu 3", the way Garmin's brand guide asks for it; "Garmin" when the model is not known. */
export function garminName(device: string | undefined | null): string {
  const model = garminModel(device);
  return model ? `Garmin ${model}` : 'Garmin';
}

/** What a session's stats say about where they came from: the source, and a Garmin's model (migration 308), never another tracker's. */
export function sourceOf(a: Pick<DetectedActivity, 'source' | 'device'>): Pick<SessionDetail, 'source' | 'model'> {
  const model = a.source === 'garmin' ? garminModel(a.device) : undefined;
  return { source: statsSourceOf(a), ...(model ? { model } : {}) };
}

/**
 * Garmin's brand rules want its name, with the watch's model, beside a screen's heading wherever its
 * numbers show, share pictures too, never only at the foot (Dec 26). The other
 * trackers keep their line where it was: null for them, and for a typed session.
 */
export function headSource(s: Pick<SessionDetail, 'activityId' | 'source' | 'model'>): string | null {
  return s.activityId && s.source === 'garmin' ? garminName(s.model) : null;
}

/** "From your WHOOP", "from your Apple Watch". */
export function fromWho(a: DetectedActivity): string {
  switch (statsSourceOf(a)) {
    case 'whoop': return 'your WHOOP';
    case 'apple-watch': return 'your Apple Watch';
    case 'apple-health': return 'Apple Health';
    case 'fitbit': return 'your Fitbit';
    case 'oura': return 'your Oura Ring';
    case 'polar': return 'your Polar';
    case 'garmin': return `your ${garminName(a.device)}`;
    default: return 'your tracker';
  }
}

/** "171 max bpm · 141 avg · 612 kcal · Strain 14.2" ("3.1 mi · …" first for a run): what only the player sees. Missing numbers are left out; Strain is WHOOP's alone. */
export function privateLine(a: DetectedActivity): string {
  return [
    isTennisActivity(a) ? null : formatDistance(a.distanceM),
    a.maxHr ? `${a.maxHr} max bpm` : null,
    a.avgHr ? `${a.avgHr} avg` : null,
    a.kcal ? `${a.kcal} kcal` : null,
    a.source === 'whoop' && a.strain != null ? `Strain ${a.strain.toFixed(1)}` : null,
  ].filter(Boolean).join(' · ');
}

/**
 * The stats a post carries from a tracker session: time on court always,
 * and only the health numbers the author chose to share ("Share health
 * data", any age), with the list itself. It is the same shape the server
 * rebuilds from the private record (post_session_stats, migration 72), so
 * the copy shown straight away matches what is saved.
 */
export function sessionFromActivity(a: DetectedActivity, share: HealthShareKey[]): SessionDetail {
  return withShare({
    focus: isTennisActivity(a) ? 'Tennis' : workoutName(a.sport),
    minutes: a.minutes,
    drills: [],
    activityId: a.id,
    ...sourceOf(a),
    // The day it was played where it was played (never the time), as the server writes it (migration 65).
    ...(a.tzOffsetMin != null ? { day: activityDay(a) } : {}),
    // A workout says what it was and how far, as the server writes them from the same row (migration 107). Tennis carries neither.
    ...(isTennisActivity(a) ? {} : { kind: 'fitness' as const, workout: a.sport, ...(a.distanceM ? { distanceM: a.distanceM } : {}) }),
  }, a, share);
}

/** A piece of a stats line: words, a player's name (opens their profile), or "+2" for the rest of them (`more`). */
export type StatsBit = { text: string; userId?: ID; more?: boolean };

/** "Mira Okafor", "Mira Okafor and Sam Ortiz", as pieces, each name its own (real names, Dec 15; @handle with no name). */
function nameBits(list: SessionWith[]): StatsBit[] {
  return list.flatMap((w, i) => [
    ...(i === 0 ? [] : [{ text: i === list.length - 1 ? ' and ' : ', ' }]),
    { text: shownName(w), userId: w.id },
  ]);
}

/**
 * Who a post's session was played with, as pieces: "vs Mira Okafor", "with
 * Dev Sharma". Only players who accepted their tag are ever on a post
 * (migration 62), and anyone the viewer blocked is left out.
 */
export function peopleBits(s: SessionDetail, hidden: ID[] = []): { vs: StatsBit[] | null; with: StatsBit[] | null } {
  const { opponents, partners } = sessionPeople(s, hidden);
  return {
    vs: opponents.length ? [{ text: 'vs ' }, ...nameBits(opponents)] : null,
    with: partners.length ? [{ text: 'with ' }, ...nameBits(partners)] : null,
  };
}

/**
 * A post's stats as the pieces of one line, parted by " · ": "1h 24m · with
 * Dev Sharma · 171 max bpm · Data by WHOOP" from a tracker, "Match · Won
 * vs Mira Okafor · 1h 30m" or "Practice with Dev Sharma · 1h 15m" from your
 * own log.
 */
export function statsChunks(s: SessionDetail, hidden: ID[] = []): StatsBit[][] {
  const people = peopleBits(s, hidden);
  if (!s.activityId && s.sessionId) {
    const chunks: StatsBit[][] = [];
    if (s.kind === 'match') {
      // With its score when the log has one (migration 91): "Won 6–4 3–6 10–7".
      const result = [s.won === true ? 'Won' : s.won === false ? 'Lost' : '', scoreText(s.sets)].filter(Boolean).join(' ');
      // "Match · Won vs Mira Okafor", or "Match vs Mira Okafor" with no result given.
      if (result) chunks.push([{ text: 'Match' }], [{ text: result }, ...(people.vs ? [{ text: ' ' }, ...people.vs] : [])]);
      else chunks.push([{ text: 'Match' }, ...(people.vs ? [{ text: ' ' }, ...people.vs] : [])]);
      if (people.with) chunks.push(people.with);
    } else {
      // A practice or drills with a score (Oct 6) reads as a match does: "Practice · 6–4 6–3 with Dev Sharma".
      const score = scoreLine(s);
      if (score) chunks.push([{ text: whatWord(s, s.focus) }], [{ text: score }, ...(people.with ? [{ text: ' ' }, ...people.with] : [])]);
      else chunks.push([{ text: whatWord(s, s.focus) }, ...(people.with ? [{ text: ' ' }, ...people.with] : [])]);
    }
    chunks.push([{ text: duration(s.minutes) }]);
    return chunks;
  }
  // A workout from a tracker says what it was and how far ("Run · 32 min · 3.1 mi"); tennis is as it was.
  const far = s.workout ? formatDistance(s.distanceM) : null;
  return [
    s.workout ? [{ text: workoutName(s.workout) }] : null,
    [{ text: duration(s.minutes) }],
    far ? [{ text: far }] : null,
    people.vs,
    people.with,
    s.maxHr ? [{ text: `${s.maxHr} max bpm` }] : null,
    [{ text: sourceLabel(s.source ?? 'apple-health', s.model) }],
  ].filter((c): c is StatsBit[] => !!c);
}

/**
 * The stats line over a clip, which has one line only: what it was, the
 * result and the time first, so they are never what gets cut, then the
 * first player and how many more ("Match · Won · 1h 15m · vs Mira Okafor +2").
 * From a tracker, its own numbers and where they came from lead.
 */
export function reelStatsChunks(s: SessionDetail, hidden: ID[] = []): StatsBit[][] {
  const { opponents, partners } = sessionPeople(s, hidden);
  const all = [...opponents, ...partners];
  const lead = all[0];
  const people: StatsBit[] | null = lead
    ? [{ text: opponents.length ? 'vs ' : 'with ' }, { text: shownName(lead), userId: lead.id }, ...(all.length > 1 ? [{ text: ' ' }, { text: `+${all.length - 1}`, more: true }] : [])]
    : null;
  if (!s.activityId && s.sessionId) {
    // A match's result and score; a practice's score alone (Oct 6).
    const result = resultWithScore(s) ?? '';
    return [
      [{ text: s.kind ? KIND_LABEL[s.kind] : s.focus }],
      result ? [{ text: result }] : null,
      [{ text: duration(s.minutes) }],
      people,
    ].filter((c): c is StatsBit[] => !!c);
  }
  return [
    [{ text: duration(s.minutes) }],
    s.maxHr ? [{ text: `${s.maxHr} max bpm` }] : null,
    [{ text: sourceLabel(s.source ?? 'apple-health', s.model) }],
    people,
  ].filter((c): c is StatsBit[] => !!c);
}

/**
 * A post's stats in one line of words: "1h 24m · 171 max bpm · Data by
 * WHOOP" from a tracker, "Match · Won vs @miraplays · 1h 30m" from your own log.
 */
export function statsLine(s: SessionDetail, hidden: ID[] = []): string {
  return statsChunks(s, hidden).map((chunk) => chunk.map((b) => b.text).join('')).join(' · ');
}

/** A post carries a session's stats: one from a tracker, or one from your own log. A plain "minutes on court" does not count. */
export const hasSessionStats = (s: SessionDetail | undefined): boolean => !!s && (!!s.activityId || !!s.sessionId);

/**
 * A session posted with no photo or clip (its numbers only). It is dealt into
 * Activities, never For you (Oct 12, owner: "on the for you page, only
 * sessions with videos or pictures can be there. activity tab is all
 * sessions"), and on a profile it sits under Activity, never Posts (Nov 1,
 * owner: "activities without a picture should only go under activities,
 * shouldn't go under posts"). One with a photo or clip goes to both, as on Strava.
 */
export const sessionOnly = (p: { imageUrl?: string; videoUrl?: string; session?: unknown; kind?: string; mediaLabel?: string }) =>
  !!p.session && !p.imageUrl && !p.videoUrl && p.kind !== 'clip' && !p.mediaLabel;

/* ------------------------------------------------- sessions you logged */

export const KIND_LABEL: Record<PracticeSession['kind'], string> = { practice: 'Practice', match: 'Match', drills: 'Drills', fitness: 'Fitness' };

/**
 * "Practice", "Match · Won", "Match · Lost", "Drills", "Run" (a fitness
 * session logged from a run); with a score, "Match · Won 6–4 3–6 10–7"
 * (migration 91) or "Practice · 6–4 6–3" (Oct 6).
 */
export function loggedLabel(s: Pick<PracticeSession, 'kind' | 'won' | 'sets' | 'ended'> & { workout?: string }, withScore = true): string {
  // Without the score where a ScoreBoard beside the words draws it (Oct 22).
  const score = withScore && canScore(s.kind) ? scoreText(s.sets) : '';
  if (s.kind === 'match' && s.ended?.how === 'stopped') return `Match · Unfinished${score ? ` ${score}` : ''}`;
  if (s.kind === 'match' && s.won !== undefined) return `Match · ${s.won ? 'Won' : 'Lost'}${score ? ` ${score}` : ''}`;
  if (score) return `${KIND_LABEL[s.kind]} · ${score}`;
  if (s.kind === 'fitness' && s.workout) return workoutName(s.workout);
  return KIND_LABEL[s.kind];
}

/**
 * The part of the day an hour (0–23) falls in, Strava's way (Oct 25, owner:
 * "Do yes for morning evening afternoon"): Morning 4:00–11:59, Afternoon
 * 12:00–16:59, Evening 17:00–3:59 (a game past midnight is still the evening's).
 */
export function partOfDay(hour: number): 'Morning' | 'Afternoon' | 'Evening' {
  if (hour >= 4 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  return 'Evening';
}

/**
 * The title a post from a session gets when you leave the caption empty:
 * when it started and what it was, "Morning practice", "Afternoon match",
 * "Evening run" (Oct 25, owner), since the post already shows its date.
 * With no start time to go on (a session logged by hand keeps only its
 * day), its weekday, as before: "Thursday practice".
 */
export function sessionTitle(what: string, when: { day: string; startHour?: number | null }): string {
  const lead = when.startHour != null
    ? partOfDay(when.startHour)
    : new Date(`${when.day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' });
  return `${lead} ${inSentence(what)}`;
}

/** The hour (0–23) a tracker's session started where it was played, when the tracker said where; otherwise on this phone's clock (as activityDay). */
export function activityHour(a: Pick<DetectedActivity, 'startedAt' | 'tzOffsetMin'>): number {
  if (a.tzOffsetMin != null) return new Date(Date.parse(a.startedAt) + a.tzOffsetMin * 60000).getUTCHours();
  return new Date(a.startedAt).getHours();
}

/**
 * "Tuesday practice", "Sunday match", "Saturday run": what a post from your
 * log says when you leave the caption empty. Your log keeps the day, not the
 * time, so it is the weekday; given when it started, "Morning practice".
 */
export function loggedTitle(s: Pick<PracticeSession, 'kind' | 'day'> & { workout?: string }, startHour?: number | null): string {
  const what = s.kind === 'fitness' && s.workout ? workoutName(s.workout) : KIND_LABEL[s.kind];
  return sessionTitle(what, { day: s.day, startHour });
}

/** "Today", "Yesterday" or "Mon Sep 29", for a day in your log. */
export function dayWords(day: string, now = new Date()): string {
  if (day === localDay(now)) return 'Today';
  if (day === localDay(now.getTime() - 86_400_000)) return 'Yesterday';
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '');
}

/** "Today", "Yesterday" or "Sep 29": a day in a few letters, for a small tile. */
export function shortDay(day: string, now = new Date()): string {
  if (day === localDay(now)) return 'Today';
  if (day === localDay(now.getTime() - 86_400_000)) return 'Yesterday';
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).replace(/,/g, '');
}

/**
 * The stats a post carries from a session you logged by hand: how long and
 * what it was (a match with its result). Since Oct 8 a session logged by
 * hand can hold calories and an average heart rate typed into it: those go
 * on only as `share` ("Share health data") says, with the list, exactly as
 * a tracker's do; the server writes them again from your log, never from
 * this copy (migration 154). With no list (a story picture from your log),
 * none go.
 */
export function sessionFromLogged(s: PracticeSession, share: HealthShareKey[] = []): SessionDetail {
  const typed = !s.activityId && (!!s.kcal || !!s.avgHr);
  return {
    focus: loggedLabel({ kind: s.kind, won: s.won, workout: s.workout }),
    minutes: s.minutes,
    drills: [],
    sessionId: s.id,
    kind: s.kind,
    day: s.day,
    // A fitness session logged from a workout says what it was ("Run"), as the server writes it from the log (migration 107).
    ...(s.kind === 'fitness' && s.workout ? { workout: s.workout } : {}),
    ...(s.kind === 'match' && s.won !== undefined ? { won: s.won } : {}),
    // The score goes too, on any tennis session (Oct 6); the server puts the log's own on the post either way (migration 91).
    ...(canScore(s.kind) && s.sets?.length ? { sets: s.sets } : {}),
    // A retired or unfinished match keeps saying so when it is shared or posted.
    ...(s.kind === 'match' && s.ended ? { ended: s.ended } : {}),
    // Typed-in numbers (Oct 8), only those chosen; the list goes whenever the log has any, so the server knows the choice.
    ...(typed ? { share: share.filter((k) => (k === 'hr' && !!s.avgHr) || (k === 'kcal' && !!s.kcal)) } : {}),
    ...(typed && share.includes('hr') && s.avgHr ? { avgHr: s.avgHr } : {}),
    ...(typed && share.includes('kcal') && s.kcal ? { kcal: s.kcal } : {}),
  };
}

/* ------------------------------------------- the session's own look (Oct 2) */

/** A duration as figures and units, for big numbers with small units: 42 → 42 m; 84 → 1 h 24 m; 65 → 1 h 05 m. */
export function durationParts(min: number): { n: string; u: string }[] {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return [{ n: String(m), u: 'm' }];
  return [{ n: String(Math.floor(m / 60)), u: 'h' }, { n: String(m % 60).padStart(2, '0'), u: 'm' }];
}

/** "1 hour 24 minutes", for a screen reader. */
export function spokenDuration(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  const hours = h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '';
  const mins = r || !h ? `${r} ${r === 1 ? 'minute' : 'minutes'}` : '';
  return [hours, mins].filter(Boolean).join(' ');
}

/** What it was in a word: "Match", "Practice", or "Tennis" when the post does not say (a tracker's session not logged, a post from before migration 65). */
export const kindWord = (s: Pick<SessionDetail, 'kind'>) => (s.kind ? KIND_LABEL[s.kind] : 'Tennis');

/**
 * kindWord, but a workout says its own name: "Run", "Strength training"
 * (migration 107). Tennis and everything logged by hand read exactly as
 * kindWord. (The pill over a clip keeps kindWord: see pillPieces.)
 */
export const whatWord = (s: Pick<SessionDetail, 'kind' | 'workout'>, fallback?: string) => (s.workout ? workoutName(s.workout) : s.kind ? KIND_LABEL[s.kind] : fallback ?? 'Tennis');

/** "Won", "Lost", or null when it was not a match with a result. */
export const resultWord = (s: Pick<SessionDetail, 'kind' | 'won' | 'ended'>) =>
  (s.kind === 'match' && s.ended?.how === 'stopped' ? 'Unfinished' : s.kind === 'match' && s.won !== undefined ? (s.won ? 'Won' : 'Lost') : null);

/** A tennis session's score, "6–4 3–6 10–7", or null when it has none (migration 91; a practice's or drills' too since Oct 6). Never a workout's. */
export const scoreLine = (s: Pick<SessionDetail, 'kind' | 'sets'>): string | null => (canScore(s.kind) && s.sets?.length ? scoreText(s.sets) : null);

/** "Won 6–4 3–6 10–7", "Won", "6–4 6–3" (a score with no winner given, or a practice's), or null. */
export function resultWithScore(s: Pick<SessionDetail, 'kind' | 'won' | 'sets' | 'ended'>): string | null {
  const words = [resultWord(s), scoreLine(s)].filter(Boolean).join(' ');
  return words || null;
}

/**
 * The small line over a session's numbers: "MATCH · FRI OCT 2", "PRACTICE ·
 * TODAY", "RUN · TODAY". Just "TENNIS" when the post says neither what it was nor which day.
 */
export function sessionEyebrow(s: Pick<SessionDetail, 'kind' | 'day' | 'workout'>, now = new Date()): string {
  return sessionHeading(s, now).toUpperCase();
}

/** The same line in normal words: "Practice · Today". */
export function sessionHeading(s: Pick<SessionDetail, 'kind' | 'day' | 'workout'>, now = new Date()): string {
  const kind = whatWord(s);
  return s.day ? `${kind} · ${dayWords(s.day, now)}` : kind;
}

/** "on court", or "active" for a gym session. */
export const onCourtWord = (s: Pick<SessionDetail, 'kind'>) => (s.kind === 'fitness' ? 'active' : 'on court');

/**
 * What the pill over a clip says, in the order it gives way: the time never,
 * then the third piece (heart rate, or the first player when there is no
 * heart rate), then the result (or what it was).
 */
export function pillPieces(s: SessionDetail, hidden: ID[] = []): { time: string; result: string; third: string | null } {
  const { opponents, partners } = sessionPeople(s, hidden);
  const lead = opponents[0] ?? partners[0];
  const first = lead ? (lead.name?.trim().split(/\s+/)[0] || `@${lead.handle}`) : '';
  return {
    time: duration(s.minutes),
    // The pill on clips stays as it was (owner, Oct 5: leave it): a match's result and score, otherwise
    // what it was. A practice's score (Oct 6) is on its card and in its stats, not on the pill.
    result: (s.kind === 'match' ? resultWithScore(s) : null) ?? kindWord(s),
    // (A Garmin's heart rate goes with its name, or not at all: Garmin's brand guide.)
    third: s.maxHr ? [headSource(s), `${s.maxHr} bpm`].filter(Boolean).join(' ') : lead ? `${opponents.length ? 'vs' : 'with'} ${first}` : null,
  };
}
