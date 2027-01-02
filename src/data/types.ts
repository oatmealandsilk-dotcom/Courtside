/**
 * CourtSide domain model.
 *
 * Everything in this app is currently backed by in-memory mock data
 * (see src/data/mock/*). These types are written so a real backend
 * (Postgres/Supabase) can be dropped in behind src/data/api.ts without
 * touching the UI layer.
 */

export type ID = string;

/* ----------------------------- Player profile ---------------------------- */

export type SkillSystem = 'NTRP' | 'UTR' | 'ITF';

export type PlayStyle =
  | 'aggressive-baseliner'
  | 'counterpuncher'
  | 'all-court'
  | 'serve-and-volley'
  | 'pusher';

export type Handedness = 'right' | 'left';
export type Backhand = 'one-handed' | 'two-handed';
export type SurfacePreference = 'hard' | 'clay' | 'grass' | 'indoor';

export type FitnessLevel = 'beginner' | 'recreational' | 'competitive' | 'elite';

export interface PlayerGoal {
  id: ID;
  label: string;
  /** ISO date the player wants to hit this by. */
  targetDate?: string;
  done: boolean;
}

export interface Constraint {
  id: ID;
  /** e.g. "Right shoulder", "Only 3 sessions a week", "No gym access" */
  label: string;
  kind: 'injury' | 'schedule' | 'equipment' | 'other';
  /** Free text the coach (human or AI) should respect when planning. */
  note?: string;
  active: boolean;
}

export interface TournamentEntry {
  id: ID;
  name: string;
  /** ISO date. */
  startsAt: string;
  /**
   * The court it is on: setup's preferred surface as the plan was added.
   * Missing when the player had picked none: never a guessed one.
   */
  surface?: SurfacePreference;
  level: string;
  location: string;
  registered: boolean;
}

export interface PlayerProfile {
  /** Set when the intro quiz was finished, so it is never asked twice — even with every optional step skipped. */
  onboardedAt?: string;
  skillSystem: SkillSystem;
  /** NTRP 1.0–7.0, UTR 1–16, ITF 1–3. Stored as a number for sorting. */
  rating: number;
  /**
   * How they play: style, hand, backhand and court, each only as the player
   * tapped it in setup (Dec 15, owner: "Start with nothing picked", "Only
   * what the player taps gets saved"). Missing until they pick one: never a
   * guessed default, and nothing is shown for it.
   */
  playStyle?: PlayStyle;
  handedness?: Handedness;
  backhand?: Backhand;
  /**
   * How fit they say they are, the same way (Dec 15, owner, "Do what u think is best" to: new players show
   * "Recreational fitness" without picking it, start empty too?): missing until they pick one in Game details or
   * the coach's questions; never filled in as Recreational, and nothing is shown for it.
   */
  fitnessLevel?: FitnessLevel;
  preferredSurface?: SurfacePreference;
  /** Sessions the player can realistically commit to each week. Missing when they haven't said. */
  sessionsPerWeek?: number;
  /**
   * Years playing as setup used to ask it, a range kept as one number (under
   * 1 → 0, 1–3 → 2, 4–9 → 6, 10+ → 12; see experienceLabel). Since Oct 5
   * setup asks for `startedYear` instead and fills this in from it (this
   * year minus that one), so an older app still reads something close.
   * Missing when they haven't said: a skipped answer is never filled in for them.
   */
  yearsPlaying?: number;
  /**
   * The year they started playing (Oct 5, owner: "Years playing should be
   * able to say specific year"). Kept in the profile's own bundle, like the
   * rest of it. When set, it is what the app shows ("Playing 9 years, since
   * 2017"); a profile saved before has only `yearsPlaying`, shown as it was
   * until they edit it.
   */
  startedYear?: number;
  goals: PlayerGoal[];
  /** What is in the bag, in the player's own words. Every part optional; nothing shown until something is filled in. */
  gear?: { racket?: string; strings?: string; tension?: string; shoes?: string };
  constraints: Constraint[];
  tournaments: TournamentEntry[];
  /**
   * Set by the server (migration 241) when this player's rating is above the line (features/players/ratingProof) and
   * no admin has approved it yet: the number is left off their profile, and the app shows none for them (never the
   * 3.0 an empty profile would read as).
   */
  ratingCheck?: boolean;
  /**
   * Set by the server (migration 250) on a UTR above the line that no admin has approved yet: unlike other scales its
   * number stays on the profile (with ratingCheck too, so an app from before 250 still shows none), and the app shows
   * it marked "Not verified" (owner, Dec 19: "Also high utr can be displayed but it won't be verified"). Never saved.
   */
  ratingUnverified?: boolean;
  /** Set by the server (migration 250) on a UTR above the line that an admin approved: shown marked Verified. Never saved. */
  ratingVerified?: boolean;
  /** Your own open rating check, laid on from your own row as the app loads. Never anyone else's, never saved. */
  ratingClaim?: RatingClaim;
  /**
   * Your own rating an admin approved, when it is above the line: going back to it needs no new link. `link`: the page on
   * file with it, which a new number on the same scale is checked by. Never saved.
   */
  ratingApproved?: { skillSystem: SkillSystem; rating: number; link?: string };
  /**
   * A UTR or USTA profile link, sent once with the save that needs it. The server files it for an admin and never
   * keeps it on the profile; the app never keeps it here either.
   */
  ratingProofLink?: string;
}

/**
 * Where your own rating's check stands (migration 241): waiting for your link, waiting for an admin, or turned
 * down (the admin's note says why; a new link starts it again).
 */
export interface RatingClaim {
  status: 'needs_link' | 'pending' | 'declined';
  link?: string;
  note?: string;
}

/** One rating waiting for an admin (Settings → Admin → Ratings), from rating_checks_for_review (migration 241). */
export interface RatingCheckEntry {
  userId: ID;
  name: string;
  handle: string;
  system: SkillSystem;
  rating: number;
  link?: string;
  status: 'needs_link' | 'pending';
  submittedAt?: string;
  /** The number approved before, when there is one: the claim is a change from it. */
  approved?: { system: SkillSystem; rating: number };
}

/* --------------------------------- Users --------------------------------- */

export interface User {
  id: ID;
  handle: string;
  name: string;
  bio: string;
  location: string;
  /** Where the profile's city is (migration 49), when it was picked from the search. */
  cityAt?: { lat: number; lng: number };
  joinedAt: string;
  /** Deterministic avatar tint; no network images in the mock build. */
  avatarSeed: string;
  avatarUrl?: string;
  readReceiptsEnabled?: boolean;
  /** Only followers see their posts, hits and stats; following needs a request they accept. */
  isPrivate?: boolean;
  /** Up for a hit: shown as a green ring on the map until this moment (midnight with one tap, or a time they picked). */
  openToHitUntil?: string;
  /**
   * How far they'd like to go for a hit while their ring is on: 5, 10 or 25
   * miles (migration 120). A preference shown on their card, never a filter.
   * Absent: any distance (and always, before migration 120).
   */
  openToHitMiles?: number;
  /** When the handle last changed; it can change again 30 days after. */
  handleChangedAt?: string;
  /** From the age check: a teen account (13 to 17) or an adult one. The date of birth itself is never shown. */
  ageGroup?: 'teen' | 'adult';
  /**
   * Your own account only: you skipped the birthday ("I'm 13 or older",
   * migration 162), so the app does not ask again. With no age on file you
   * get the teen rules until you add one in Settings, Account center.
   */
  birthdaySkipped?: boolean;
  isCoach: boolean;
  /** Reviews reports. Set only from Supabase. */
  isAdmin?: boolean;
  /** Suspended by an admin: cannot post, comment, reply or message. */
  suspended?: boolean;
  followers: number;
  following: number;
  profile: PlayerProfile;
  achievementIds: ID[];
  stats: PlayerStats;
  /**
   * Their streak as their own app last put it up (migration 134): how many
   * days in a row, and the last of those days in their own time zone. Only
   * the number is shared; the sessions and posts behind it stay theirs.
   * Absent for yourself (your own comes from `stats`), for anyone whose
   * streak is under 3 days or over, and before migration 134.
   */
  streak?: PublicStreak;
}

/** A streak as others see it: the number, and the last day it covers ("2026-10-05"). */
export interface PublicStreak {
  days: number;
  through: string;
}

/**
 * Someone you follow who is on a streak, for "Friends on a streak" in the
 * weekly recap (migration 20261006000137): who, and their streak as others
 * see it. Never anything else about them.
 */
export interface FriendStreak extends PublicStreak {
  userId: ID;
}

/** One session you logged: what kind, how long, and for a match whether you won. Private to you. */
export interface PracticeSession {
  id: ID;
  userId: ID;
  /** The calendar day it was played, in your own time zone (YYYY-MM-DD). */
  day: string;
  minutes: number;
  kind: 'practice' | 'match' | 'drills' | 'fitness';
  won?: boolean;
  opponent?: string;
  /** A few words of your own. A session logged from a hit keeps where it was here ("At Alder Park · with Mira"). */
  note?: string;
  /** The tracker session this was logged from (migration 58). */
  activityId?: ID;
  /**
   * Logged for you by the server, privately, from a tracker's tennis session
   * of 20 minutes or more (migration 185, Oct 24): kind 'practice', its
   * length, no place or score yet. "Not tennis? Remove" takes it away for good.
   */
  autoLogged?: boolean;
  /**
   * Only on a session that logged itself: how long the tracker's own recording
   * is, once you have set the length yourself (Dec 14, migration 220, column
   * tracker_minutes; the server's alone to write). Null: you have not, so
   * `minutes` is the tracker's. Absent: any other session, or a server that
   * cannot keep a length yet, and then none can be set (sessionLength.ts).
   */
  trackerMinutes?: number | null;
  /**
   * What a fitness session logged from a workout was, as its short name
   * ('run', 'strength'; see features/activity/workouts.ts), so it can still
   * say "Run" after the workout's own record goes at 30 days (migration 107,
   * column workout). Absent on tennis and on anything logged by hand.
   */
  workout?: string;
  /**
   * When you accepted a tag with "Add to my sessions": the tagger's session
   * this copy came from (migration 62, column from_session_id). Accepting the
   * same session again finds this copy instead of making a second one.
   */
  fromSessionId?: ID;
  /**
   * The score from your side of the net (migration 91, Oct 4): one
   * [your games, their games] per set, a match tiebreak counting as a set
   * (6-4 3-6 10-7 is [[6,4],[3,6],[10,7]]). On any tennis session (a
   * practice or drills too since Oct 6), never a workout. On a match, when
   * one side took more sets, `won` follows it (the server makes sure).
   * Private to you, like the rest of your log; a player tagged on a match
   * reads it from their side (a practice's stays yours alone).
   */
  sets?: MatchSet[];
  /** How a match ended short of a result (MatchEnd); absent for a match played out. */
  ended?: MatchEnd;
  /**
   * The court it was played at, by the map's id for it (migration 130,
   * column court_id): the court tagged on its post, "Played at…", or the hit
   * it was logged from. Private, like the rest of your log; it is how Flyby
   * knows you were there. Absent when you didn't say.
   */
  courtId?: string;
  /**
   * Light it up (Dec 22, migration 260, column lights_court): this session lights its court gold on the map for a few
   * days, as a public post there does, with no name, face or count to anyone. The person's own choice on Log a session.
   */
  lightsCourt?: boolean;
  /**
   * Calories and average heart rate typed in by hand (Oct 8, owner: "yes add
   * it"; migration 154, columns kcal and avg_hr), only on a session logged
   * without a tracker: a tracker's own numbers always win, so a session
   * from one never carries these. Optional, within 1–3000 kcal and 40–220
   * bpm (the database holds the same limits). Private, like the rest of
   * your log; a post shows them only as "Share health data" says, the same
   * as a tracker's. Never counted in streaks, records or anything ranked.
   */
  kcal?: number;
  avgHr?: number;
  /** The hit it was (migration 309), when it is one. Absent before it runs. */
  hitId?: ID;
  /** Logged on someone else's word ("Yes, we played"), and not yet said or changed by you. */
  hitAuto?: boolean;
  createdAt: string;
}

/**
 * One set of a match: [your games, their games], and on a set that went to
 * a tiebreak (7-6, 6-7) maybe a third number, the points its loser won:
 * 7-6(5) is [7, 6, 5] (Oct 10, owner: "You should be able to use () in
 * caption for match score"). The server keeps the games as two numbers and
 * the points in a list of their own (set_tiebreaks, migration 158), so
 * older apps read the games exactly as before; features/activity/score.ts
 * puts them together.
 */
export type MatchSet = [number, number, number?];

/**
 * A match that did not finish (the ScoreBoard, Oct 22): one side retired
 * (side 0 the poster, 1 the other side), or play stopped (rain, light, the
 * court's hour ran out). Its last set is drawn quiet, since nobody took it.
 * Shown only for now: no column keeps it yet, so only the demo carries it.
 */
export type MatchEnd = { how: 'retired' | 'stopped'; side?: 0 | 1 };

/**
 * Your record against one player (head_to_head, migration 91): only matches
 * with a score where you were across the net from each other, one of you
 * logged it and the other accepted the tag. `last` is the newest, your side.
 */
export interface HeadToHead {
  userId: ID;
  wins: number;
  losses: number;
  last?: { sessionId: ID; day: string; won: boolean; sets: MatchSet[] };
}

/**
 * A weekly streak you share with one hitting partner (sweep R12, Oct 20;
 * my_partner_streaks, migration 180): the weeks in a row (Monday to Sunday)
 * you were on the same logged session at least once, the tag accepted.
 * Only the two of you ever see it, and only while the teen rules let you
 * see each other (you follow each other, or you are both known adults).
 * Only live ones of 2+ weeks: played this week, or last week with this week
 * still open.
 */
export interface PartnerStreak {
  userId: ID;
  weeks: number;
  /** The longest run the two of you have had. */
  best: number;
  /** Already played together this week; false while the week is still open. */
  thisWeek: boolean;
  /** A milestone (4, 10 or 25 weeks) reached and not yet celebrated on this account. */
  celebrate?: 4 | 10 | 25;
}

/* ------------------------------ Session tags ----------------------------- */

/** In a match: an opponent or a doubles partner. Everyone tagged on a practice is a 'partner' ("with"). */
export type SessionTagRole = 'opponent' | 'partner';

/**
 * Waiting for the tagged person; they said yes (public on posts); they said
 * no (they can still change their mind); they took an accepted tag back off
 * ('removed': final, they cannot put their name back by themselves).
 */
export type SessionTagStatus = 'pending' | 'accepted' | 'declined' | 'removed';

/**
 * Someone tagged in a session from a player's own log (migration 62), as
 * my_session_tags() returns it: every tag you made and every tag of you.
 * Only the tagger and the tagged person ever see one. The session's kind,
 * day and length come with it so the tagged person can see what they are
 * accepting; the tagger's notes, place and free-text opponent never do.
 */
export interface SessionTag {
  id: ID;
  /** The tagger's session. The tagged person cannot open it; these fields are all they get. */
  sessionId: ID;
  taggerId: ID;
  taggedId: ID;
  role: SessionTagRole;
  status: SessionTagStatus;
  /**
   * The tagger took a no (or a removal) off their own log. The tag stays on
   * the server so that person is never asked again on this session, and it
   * can no longer be answered.
   */
  dropped?: boolean;
  /** Your own copy in your log, when you are the tagged person and asked for one. Never set on tags you made. */
  mirroredSessionId?: ID;
  createdAt: string;
  respondedAt?: string;
  kind: PracticeSession['kind'];
  /** YYYY-MM-DD, the tagger's day. */
  day: string;
  minutes: number;
  /** A match's result from YOUR side: the tagger's result on tags you made, the mirrored one on tags of you. */
  won?: boolean;
  /** A match's score from YOUR side, the same way (migration 91). */
  sets?: MatchSet[];
}

/**
 * Why a tag was refused, as tag_session raises it (or session_tag_refusal
 * returns it, for the first six). 'teen_closed': someone not known to be an
 * adult who does not follow you yet. 'declined': they already said no to
 * this session (or took their name off it). 'copy': the session is your
 * copy of someone else's, so it is theirs to tag. 'removed' (an answer, not
 * a tag): the tag was taken off and can no longer be accepted.
 */
export type SessionTagRefusal =
  | 'missing' | 'self' | 'suspended' | 'blocked' | 'teen_closed' | 'signed_out'
  | 'not_your_session' | 'copy' | 'not_a_match_or_practice' | 'bad_role' | 'declined' | 'too_many' | 'rate_limited' | 'removed';

/** One accepted player on a post's session stats, kept by the server (migration 62). */
export interface SessionWith {
  id: ID;
  handle: string;
  name: string;
  role: SessionTagRole;
}

/** Someone picked in "Who you played" on the log sheet: a CourtSide player, and which side of the net they were on. */
export interface SessionPlayer {
  id: ID;
  role: SessionTagRole;
}

/** A tennis session (or, from Apple Health, any workout) a tracker recorded, waiting to be logged. Private to its owner (migrations 58 and 107). */
export interface DetectedActivity {
  id: ID;
  userId: ID;
  source: 'whoop' | 'apple-health' | 'health-connect' | TrackerId;
  /**
   * What it was, as a short name: 'tennis', or since migration 107 any
   * workout from Apple Health ('run', 'walk', 'ride', 'strength', 'hiit',
   * 'yoga', 'swim'…), and since migration 135 from WHOOP too. Put into
   * words by workoutName (features/activity/workouts.ts).
   */
  sport: string;
  /** Its distance in metres, when Health or WHOOP had one (runs, walks, rides, swims; migration 107). */
  distanceM?: number;
  /** The tracker's own id for it (Apple Health's workout id), to match it against the phone's Health list. */
  externalId?: string;
  startedAt: string;
  endedAt: string;
  /** Minutes east of UTC where it was played, when the tracker said. */
  tzOffsetMin?: number;
  minutes: number;
  avgHr?: number;
  maxHr?: number;
  kcal?: number;
  /** WHOOP's own 0–21 score. Only from WHOOP, always called Strain, shown privately only. */
  strain?: number;
  /** 'WHOOP', the Apple device that saved it (such as 'Watch7,1'), or the tracker's own name for itself ('Charge 6'). */
  device?: string;
  /**
   * Minutes in each heart-rate zone, easiest first: [zone 1 Easy, 2 Light,
   * 3 Moderate, 4 Hard, 5 Peak]. WHOOP's (migration 65) and Fitbit's own, and
   * since Oct 15 Apple Health's, worked out on the phone from the workout's
   * heart-rate readings (migration 160, features/activity/appleZones.ts). Only
   * when the heart was heard for at least half the session. Private, like the rest.
   */
  zones?: number[];
  status: 'new' | 'logged' | 'dismissed' | 'duplicate' | 'withdrawn';
  /**
   * The tracker only said "Sport" (Fitbit), so it may well be tennis: asks
   * "Was this tennis?" and is never logged by itself (migration 185).
   */
  unsure?: boolean;
  duplicateOf?: ID;
  sessionId?: ID;
  createdAt: string;
}

/** A health number a post can share: heart rate (average and max), heart-rate zones, Strain (WHOOP only), calories. */
export type HealthShareKey = 'hr' | 'zones' | 'strain' | 'kcal';

/** Where a post's session numbers came from, for its label. */
export type StatsSource = 'whoop' | 'apple-watch' | 'apple-health' | 'health-connect' | TrackerId;

/**
 * The trackers the server's trackers function signs in to (migration 69): tennis sessions only. Garmin since Dec 22
 * (migration 258): signs in the same way, but its sessions are pushed to the server by Garmin (the garmin function)
 * rather than read. Off everywhere, the demo included, until Garmin approves CourtSide and its keys are in
 * (docs/garmin-setup.md).
 */
export type TrackerId = 'fitbit' | 'oura' | 'polar' | 'garmin';

export interface PlayerStats {
  sessionsLogged: number;
  matchesPlayed: number;
  matchesWon: number;
  /** A match logged with no result, or stopped short, is played but neither won nor lost. Left out where every match has a result (the demo's players). */
  matchesLost?: number;
  hoursOnCourt: number;
  currentStreakDays: number;
  longestStreakDays: number;
}

/* ------------------------------ Achievements ----------------------------- */

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface Achievement {
  id: ID;
  name: string;
  description: string;
  tier: AchievementTier;
  icon: string;
  /** Human-readable unlock rule; evaluated in src/lib/badges.ts. */
  rule: string;
}

/* ---------------------------------- Feed --------------------------------- */

/**
 * How a post has done in feeds (feed_post_scores, migration 143), for the
 * ranking: how many people saw it, how many looks, seconds on screen, quick
 * swipe-aways (under 1.5 s), taps through to its author, and whether you saw
 * it on an earlier visit, on any phone. Totals only, the author's own looks
 * left out.
 */
export interface FeedScore {
  viewers: number;
  looks: number;
  watchSeconds: number;
  skips: number;
  profileTaps: number;
  seenByMe: boolean;
  /** When you last saw it, in ms (migration 150); missing before that has run. Only ever your own. */
  mySeenAt?: number;
}

export type PostKind = 'clip' | 'match' | 'session' | 'note' | 'gear' | 'milestone';

export interface MatchResult {
  opponentName: string;
  /** e.g. ["6-4", "3-6", "7-5"] */
  sets: string[];
  won: boolean;
  surface: SurfacePreference;
}

export interface SessionDetail {
  focus: string;
  minutes: number;
  drills: string[];
  /** Missing when the player didn't rate it. */
  intensity?: 1 | 2 | 3 | 4 | 5;
  /** The tracker session it came from (migration 58); the server rebuilds the numbers from it. */
  activityId?: ID;
  /** Where the numbers came from, for the label under them. */
  source?: StatsSource;
  /** The Garmin watch's model ("Venu 3"), which Garmin wants named beside its numbers: only on a session from Garmin's own connection, written by the server (migration 308). */
  model?: string;
  /** Only when the author chose to share heart rate (any age once migration 72 runs; adults only before). */
  maxHr?: number;
  avgHr?: number;
  /** WHOOP's 0–21 Strain, only when the author chose to share it (migration 72). Written by the server. */
  strain?: number;
  /** Calories, only when the author chose to share them (migration 72). Written by the server. */
  kcal?: number;
  /**
   * Which health numbers the author chose to share on this post ("Share
   * health data"): sent by the phone, read and kept by the server (migration
   * 72), which then adds only those numbers from the author's own tracker.
   * Absent on a post from an older app (heart rate then follows maxHr).
   */
  share?: HealthShareKey[];
  /**
   * The session in your own log it came from, when one you logged by hand is
   * attached to a Post or a Clip (Oct 2). It marks that session as posted;
   * the log itself stays private (only its owner can read it, migration 39).
   * The server keeps it, with `kind` and `won`, and strips only tracker numbers.
   */
  sessionId?: ID;
  /** What a session from your log was: practice, a match, drills or fitness. */
  kind?: PracticeSession['kind'];
  /**
   * A workout's short name ('run', 'strength'), on a fitness session from a
   * workout (migration 107): the server writes it from the private row or
   * the log, never the phone's word. Absent on tennis.
   */
  workout?: string;
  /** A workout's distance in metres (runs, walks, rides, swims), written by the server from the private row (migration 107). Never on tennis. */
  distanceM?: number;
  /** A match's result, when you said. */
  won?: boolean;
  /** The session's score (a match's, or since Oct 6 a practice's or drills'), from the author's side, always as their log says it: only the server writes it (migration 91). */
  sets?: MatchSet[];
  /** How a match ended short of a result (MatchEnd); absent for a match played out. */
  ended?: MatchEnd;
  /**
   * The players on the session who accepted their tag (migration 62):
   * opponents first, then partners. Only the server writes it; whatever the
   * phone sends is replaced. Absent when nobody has accepted. Pending and
   * declined names never appear here.
   */
  with?: SessionWith[];
  /**
   * Minutes in each heart-rate zone, easiest first (as DetectedActivity's).
   * Only when the author chose to share them (or, from an older app, beside
   * heart rate), and only from a tracker that recorded them. Written by the
   * server (migrations 65 and 72); "Zones 4–5" is zones[3] + zones[4].
   */
  zones?: number[];
  /**
   * Only on a tracker's post whose session is set shorter than the recording
   * (Dec 14, migration 220): the recording's numbers that were on it, put by
   * until the length is back, and shown nowhere. Written by the server;
   * being there at all says the post was cut short (sessionLength.ts).
   */
  whole?: Pick<SessionDetail, 'maxHr' | 'avgHr' | 'zones' | 'strain' | 'kcal'>;
  /** The day it was played, 'YYYY-MM-DD', date only: never the start time. */
  day?: string;
}

/**
 * scale ≥ 1; x and y are the picture's centre offset as fractions of the frame's width and height. `aspect`: the clip's own
 * width over its height, and `frame`: the frame's, so every place can lay the whole clip out from the crop alone (lib/crop's clipIn).
 * One saved before Dec 30 has no `aspect`, and its `frame` is worked out as it is read (cropFrame).
 */
export interface MediaCrop { scale: number; x: number; y: number; aspect?: number; frame?: number }

export interface Post {
  id: ID;
  authorId: ID;
  kind: PostKind;
  createdAt: string;
  body: string;
  /** Placeholder media: rendered as a tinted court card, not a network image. */
  mediaLabel?: string;
  imageUrl?: string;
  /**
   * A carousel: every photo in order, set only when there are 2 to 10
   * (owner, Oct 15: "select multiple photos, just posts though"). The first
   * is always imageUrl, the cover, so every place that shows one picture
   * (grids, shares, notifications, older app builds) simply shows the cover.
   */
  imageUrls?: string[];
  /**
   * A carousel with videos in it (migration 256; owner, Dec 22: "in a carousel it can be photos and videos"): one entry
   * per imageUrls slide, the video's address where that slide is a video and '' where it is a photo. A video slide's
   * imageUrls entry is its still, so everything that shows pictures (grids, older builds) shows the carousel as stills.
   * Only set when at least one slide is a video. Read it through features/compose/carousel's slidesOf.
   */
  slideVideos?: string[];
  videoUrl?: string;
  /** Cover image shown before a clip plays and in every grid tile. */
  thumbnailUrl?: string;
  /**
   * A clip's own first kept frame, only when it is not the cover (a cover picked from further in): what a post shows until
   * the clip moves (owner, Dec 14: "Videos on post should not display thumbnail they should display first frame and
   * immediately play"). Unset: the cover is that frame. Read it through features/feed/startPicture, never on its own.
   */
  firstFrameUrl?: string;
  /** How the clip was shot. Landscape plays letterboxed so nothing is cropped; an upright video given the wide frame shows what that frame kept (ClipPlayback). */
  orientation?: 'portrait' | 'landscape';
  /** A trim, in seconds, honoured at playback rather than cut into the file. */
  trimStart?: number;
  trimEnd?: number;
  /** A zoom and shift applied inside the frame at playback — for cutting black edges out of a recording. */
  crop?: MediaCrop;
  /** Posted without sound. */
  muted?: boolean;
  /** Playback rate honoured by the player, never cut into the file: 0.5, 1.5 or 2. Absent means normal speed. */
  speed?: number;
  /** How loud the clip's own sound plays, 0–1. Absent means full; silence is `muted`, not 0. */
  volume?: number;
  taggedUserIds?: ID[];
  match?: MatchResult;
  session?: SessionDetail;
  likedBy: ID[];
  commentIds: ID[];
  tags: string[];
  /** Times this has been watched or opened. */
  views?: number;
  /** Times this has been sent to someone or shared out. */
  shares?: number;
  /** Everyone who bookmarked it, so the count is global rather than per-device. */
  savedBy?: ID[];
  /** Put away by its author. Hidden everywhere except their own archive. */
  archived?: boolean;
  /** Pinned by its author: first in their profile grid. */
  pinned?: boolean;
  /** Where it was, in the author's words. */
  location?: string;
  /** The court it was played on, tagged from the map's courts. Its name is the location too. */
  court?: TaggedCourt;
  /** The author is fine with CourtSide featuring this on its own channels. Kept only when off. */
  featureOk?: boolean;
  /** The author's first post on CourtSide: welcomed with a tag and a nudge up nearby feeds for its first two weeks. */
  isFirst?: boolean;
  /** When the author last changed it; shown as "Edited". */
  editedAt?: string;
  /**
   * Shared to one group only (migration 67): just that group's members can
   * open it, it shows in that group's feed, and never in For you. Fixed once posted.
   */
  groupId?: ID;
  /** Taken down by an admin (migration 108). Only its author and admins still get it, and see it marked. */
  removed?: Removed;
  /**
   * Made by the server for a session that logged itself (migration 193): its
   * card only, shown to the player's chosen audience (features/activity/
   * autoLogSharing). It is not the player posting the session: posting it
   * puts their own post in its place.
   */
  autoLogged?: boolean;
  /**
   * One of those held back until its player chooses who sees them (migration
   * 193): logged on Apple Health's word, or saved privately before 193. Only
   * its player sees it until then.
   */
  autoHeld?: boolean;
}

/** Who sees a session that logged itself (migration 193): friends who follow each other with you, whoever can see your posts, or only you. */
export type AutoLogAudience = 'mutuals' | 'public' | 'private';

/* --------------------------------- Groups -------------------------------- */

/**
 * A group's face (migration 73): a colour by name (the theme turns it into
 * its own shade, so it looks right on every theme), and on it an emoji or,
 * with none, the group's initials; or a photo instead of both. Missing
 * parts read as the default: initials on the theme's accent.
 */
export type GroupColor = 'accent' | 'clay' | 'hard' | 'grass' | 'gold' | 'red' | 'ink';
export interface GroupLook {
  color?: GroupColor;
  emoji?: string;
  /** A photo in the media bucket (or, while it is being made, one still on this phone). */
  photoUrl?: string;
}

/** A member of a group, and whether they are its admin. */
export interface FeedGroupMember {
  id: ID;
  admin: boolean;
}

/**
 * A group with a feed of its own (migration 67): everything its members post,
 * plus what was shared to it only (migration 74). Anyone can start one; its
 * starter is the admin, who says yes to requests and can remove people.
 * Nobody is in more than MAX_GROUPS.
 */
export interface FeedGroup {
  id: ID;
  name: string;
  description?: string;
  /** Ask to join: an admin says yes first. Otherwise anyone with the link is straight in. */
  ask: boolean;
  /** Shows in Find groups (migration 70). Off: only its invite link finds it. Missing before 70 runs, which reads as on. */
  discoverable?: boolean;
  /** Its colour and emoji, or its photo (migration 73). Missing: initials on the accent. */
  look?: GroupLook;
  createdAt: string;
  /** Everyone in it you can see (someone you are blocked with is left out), oldest first. */
  members: FeedGroupMember[];
  /** People asking to join; only filled in for its admins. */
  requests: ID[];
}

/** One person in your practice group, this week (migration 268). */
export interface PracticeGroupRow {
  id: ID;
  /** Days with tennis on them since Monday. */
  done: number;
  /** Days they said they would play; null until they first say. */
  goal: number | null;
  /** Whether this week counts for them: false until the Monday after they first pick. */
  counts: boolean;
  /** They said a number for this very week, rather than carrying the last one over. */
  picked: boolean;
  /** A lower number waiting for next Monday (yours only). */
  next: number | null;
}

/**
 * Your practice group's week (migration 268, my_practice_group): one of your feed groups, where everyone says how many
 * days they will play and the streak is the weeks in a row that everyone did.
 */
export interface PracticeGroup {
  groupId: ID;
  /** The Monday it was read for ("2026-12-21"). */
  week: string;
  /** Weeks in a row, this one included once everyone has done their days. */
  streak: number;
  thisWeekMade: boolean;
  /** Last week isn't done, but can still be logged until the server closes it. */
  lastWeekOpen: boolean;
  /** You first. */
  rows: PracticeGroupRow[];
}

/** Which days someone in a practice group has said they will play (migration 306), 1 for Monday to 7 for Sunday. Null: not said. */
export interface PracticePlanRow { id: ID; now: number[] | null; next: number[] | null; /** Whether last week counted for them. */ last?: boolean }

/** A group's plans, read for the week of `week` (its Monday) and the one after. */
export interface PracticePlans { groupId: ID; week: string; /** You first. */ rows: PracticePlanRow[] }

/**
 * Your practice group's number (migration 272): the hours its people have played between them, in weeks. One total
 * for each week, only of the people who said yes.
 */
export interface GroupHours {
  groupId: ID;
  /** Whether your own hours are in it. */
  on: boolean;
  /** Whether this group's phone alerts reach you. */
  alerts: boolean;
  /** Whether there is a number to show you: not while it is one other person's alone, nor with someone you are blocked with in it. */
  shown: boolean;
  /** How many people's hours are in it. */
  people: number;
  /** The Monday your own hours count from. */
  countsFrom: string;
  /** The Monday these eight weeks began. */
  start: string;
  /** Minutes in each week since then, this one last; empty when not shown. */
  weeks: number[];
  /** The eight weeks before, to beat; null when nothing was played in them. */
  before: number[] | null;
  /** The most minutes in a week, and the most days, each person's own counted. */
  bestWeek: { week: string; n: number } | null;
  mostDays: { week: string; n: number } | null;
}

/** Where a coach's lessons are: a park off the map, or one only typed. */
export interface LessonPlace { id?: string; name: string; lat?: number; lng?: number }

/** A stretch a coach teaches in, every week: Monday 1 to Sunday 7, minutes after midnight by the clock there. */
export interface LessonHours { day: number; from: number; to: number }

/**
 * A length of lesson, and its prices in cents: `price` for one player (null is "ask me"), `duo` and `group` each, for two and
 * for four who come together (null: not offered). Paid to the coach in person: no money moves in the app.
 */
export interface LessonOffer { minutes: number; price: number | null; duo?: number | null; group?: number | null }

/** How many come to a lesson; one of them books. */
export type LessonPeople = 1 | 2 | 4;

/** How a coach's private lessons are set up (migration 290): theirs alone to read whole. */
export interface LessonSetup {
  open: boolean;
  place: LessonPlace;
  hours: LessonHours[];
  tz: string;
  offers: LessonOffer[];
  noticeHours: number;
  /** Dates off, where the coach is ("2027-01-07"). */
  daysOff: string[];
  note: string | null;
}

/** What a coach's page shows of it: the free times of each length, soonest first. Never why another time is not there. */
export interface LessonPage {
  coachId: ID;
  tz: string;
  noticeHours: number;
  place: LessonPlace;
  note: string | null;
  offers: (LessonOffer & { times: string[] })[];
}

/** A coach with a free time, for the open hits list. */
export interface OpenLesson extends LessonOffer {
  coachId: ID;
  coachUserId: ID;
  place: LessonPlace;
  tz: string;
  /** The next free times, three at most. */
  next: string[];
}

/** A private lesson, as its player and its coach see it (nobody else can). */
export interface Lesson {
  id: ID;
  coachId: ID;
  coachUserId: ID;
  /** Null: a time the coach put in for someone who booked outside the app (`heldFor`, for the coach alone). */
  playerId: ID | null;
  heldFor: string | null;
  startsAt: string;
  endsAt: string;
  tz: string;
  people: LessonPeople;
  /** For all of them together. */
  price: number | null;
  place: LessonPlace;
  forChild: boolean;
  note: string | null;
  cancelledBy: 'coach' | 'player' | 'courtside' | null;
  /** You are its coach. */
  yours: boolean;
}

/** One player of a practice, as its coach sees them (migration 289). */
export interface TeamPracticePlayer {
  id: ID;
  /** Null: not answered yet. */
  coming: boolean | null;
  /** Why they can't, in their words: only the coach is given it. */
  why: string | null;
  /** Whether they were there; null until the coach saves it. */
  came: boolean | null;
}

/**
 * One day of a group's practice (migration 289, my_practices): set by a coach who runs the group, asked of everyone in
 * it. Not the weekly streak (PracticeGroup), nor a session you logged (PracticeSession).
 */
export interface TeamPractice {
  practiceId: ID;
  groupId: ID;
  /** The date where the practice is ("2027-01-07"); with practiceId, which one this is. */
  day: string;
  startsAt: string;
  minutes: number;
  place: { id?: string; name: string; lat?: number; lng?: number };
  courts: number | null;
  maxPlayers: number | null;
  note: string | null;
  coachId: ID;
  /** The plan it comes from: weekdays (Monday 1), minutes after midnight there, first and last date, days ahead it asks. */
  days: number[];
  startMin: number;
  tz: string;
  from: string;
  until: string;
  askDays: number;
  calledOff: boolean;
  /** Attendance is saved. */
  saved: boolean;
  /** Yours only: when you last reminded the ones who haven't answered. */
  remindedAt: string | null;
  /** You are its coach. */
  yours: boolean;
  /** Your own answer (a player's), and why not. */
  answer: boolean | null;
  why: string | null;
  /** How many players are asked, and how many are coming. */
  team: number;
  coming: number;
  /** Who is coming, of the people you follow (a player's view). */
  names: ID[];
  /** The whole team; null unless you are its coach. */
  players: TeamPracticePlayer[] | null;
}

/** A practice as its coach sets it. `id` changes one that is there. */
export interface TeamPracticePlan {
  id?: ID;
  groupId: ID;
  days: number[];
  startMin: number;
  minutes: number;
  tz: string;
  from: string;
  until: string;
  place: { id?: string; name: string; lat?: number; lng?: number };
  courts: number | null;
  maxPlayers: number | null;
  askDays: number;
  note: string;
}

/** What a group's invite link shows before you are in it. */
export interface FeedGroupCard {
  id: ID;
  name: string;
  description?: string;
  ask: boolean;
  look?: GroupLook;
  memberCount: number;
  member: boolean;
  requested: boolean;
}

/**
 * A group as Find groups lists it (migration 70, discover_groups): enough to
 * decide whether to join, never who is in it or what they posted.
 */
export interface DiscoverGroup extends FeedGroupCard {
  /** Someone in it lives near your city. */
  near: boolean;
}

/**
 * An invite to a group waiting for your answer (migration 181,
 * my_feed_group_invites): the group's face and who asked you. Join gets you
 * straight in when the inviter's say is enough (an admin's, or anyone's for
 * an open group); otherwise it asks the admins for you. Never says anything
 * about anyone's age.
 */
export interface FeedGroupInvite {
  groupId: ID;
  name: string;
  description?: string;
  ask: boolean;
  look?: GroupLook;
  memberCount: number;
  inviterId: ID;
  /** The inviter's name as the server has it, for when this phone doesn't hold them yet. */
  inviterName?: string;
  createdAt: string;
}

/** What Join or Not now on an invite did. */
export type GroupInviteAnswer = 'joined' | 'requested' | 'already' | 'declined';

/* ------------------------------- Moderation ------------------------------ */

/**
 * Why an admin took something down (migration 108). Their words are in
 * src/features/moderation/reasons.ts.
 */
export type TakedownReason = 'harassment' | 'hate' | 'sexual' | 'violence' | 'spam' | 'impersonation' | 'minor-safety' | 'other';

/**
 * What can be taken down: a post or clip, an Instant ('hit'), a comment on
 * either, a thread ('question') or a reply in one ('answer'), and a public
 * Ask-a-coach question or a coach's reply to it.
 */
export type TakedownKind = 'post' | 'hit' | 'comment' | 'hit-comment' | 'question' | 'answer' | 'coach-question' | 'coach-reply';

/**
 * Taken down, and why. Never who: the database keeps that only in the
 * admins' log. Shown to the author as "Removed: <reason>".
 */
export interface Removed {
  reason: TakedownReason;
  at: string;
}

/** One line of Settings → Admin → Removed (admin_removed, migration 108). */
export interface RemovedItem {
  kind: TakedownKind;
  id: ID;
  /** What it sits under: a comment's post or Instant, a reply's thread or coach question. */
  parentId?: ID;
  authorId: ID;
  /** A few of its words (a thread's or coach question's title). */
  preview: string;
  picture?: string;
  reason: TakedownReason;
  /** The admin's own note, for "Something else". Never shown to the author. */
  note?: string;
  removedAt: string;
  /** The admin who took it down; missing for one taken down before migration 108. */
  removedBy?: ID;
}

/**
 * A post an admin pushed to the bottom of feeds (migration 152): Settings →
 * Admin → Pushed-down posts. Admins only; its author is never told.
 */
export interface DemotedPost {
  postId: ID;
  authorId?: ID;
  /** Its author's @handle, as the server knows it (the app may not have loaded them). */
  authorHandle?: string;
  kind?: PostKind;
  /** A few of its words. */
  preview: string;
  picture?: string;
  demotedAt: string;
  /** The admin who pushed it down. */
  demotedBy?: ID;
  /** The admin's own note. Never shown to the author. */
  note?: string;
}

/**
 * How pushing a post down (or undoing it) went: 'done' (or it already was),
 * 'refused' (not an admin), 'gone' (deleted meanwhile), 'not_ready' (a
 * database without migration 152 yet) or 'failed' (anything else).
 */
export type DemoteResult = 'done' | 'refused' | 'gone' | 'not_ready' | 'failed';

/**
 * Where an author's "Ask for a review" stands (migration 20261006000139):
 * waiting for an admin, looked at again and kept down, or put back.
 */
export type ReviewStatus = 'open' | 'kept' | 'restored';

/**
 * An author asking CourtSide to look again at something taken down, once
 * per take-down. The author reads their own; admins read every open one on
 * Settings → Admin → Removed. Which admin answered is never sent.
 */
export interface ReviewRequest {
  id: ID;
  authorId: ID;
  kind: TakedownKind;
  targetId: ID;
  /** Their own words, up to 300 characters; only admins see them. */
  note?: string;
  status: ReviewStatus;
  /** The take-down this is about: the item's removed `at` when it was asked. */
  removedAt: string;
  createdAt: string;
  closedAt?: string;
}

/* --------------------------------- Stories ------------------------------- */

/** A moment that lasts a day on the rail, then keeps in the author's archive. */
export interface Story {
  id: ID;
  authorId: ID;
  createdAt: string;
  /** Leaves the rail after this, whether or not anyone archived it. */
  expiresAt: string;
  imageUrl?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  /** Placeholder media, same as a post: a tinted court card. */
  mediaLabel?: string;
  caption?: string;
  viewedBy: ID[];
  likedBy: ID[];
  /** Comments on a hit live in the same comment list as post comments, keyed by this id. */
  commentIds: ID[];
  /** Taken down early by the author. Stays in their archive. */
  archived?: boolean;
  /** Taken down by an admin (migration 108). */
  removed?: Removed;
}

export interface Comment {
  id: ID;
  postId: ID;
  authorId: ID;
  body: string;
  createdAt: string;
  likedBy: ID[];
  /** A photo with the comment (shrunk before upload), like Instagram's. */
  imageUrl?: string;
  /**
   * A reply: the top-level comment it sits under. Always top-level, the way
   * Instagram keeps one level: a reply to a reply goes under the same comment
   * and @mentions the person (migration 56). Absent on a top-level comment.
   */
  parentId?: ID;
  /** The comment actually answered (the parent, or a reply in its thread): whose "replied to your comment" this is. */
  replyToId?: ID;
  /** Taken down by an admin (migration 108). */
  removed?: Removed;
  /**
   * Hidden by the Hidden words of whoever owns the post or Instant
   * (migration 117): only its writer (to whom it looks normal) and that
   * owner (under "Hidden comments") ever get it. Never counted.
   */
  hiddenByWords?: boolean;
}

/**
 * Your Hidden words (Settings → Hidden words, migration 117), the way
 * Instagram has them: offensive comments and message requests hidden, and
 * your own words and phrases (up to 100, each up to 30 characters) hidden
 * from comments, message requests or both. `locked`: not known to be an
 * adult, so the two offensive filters stay on (and are stricter).
 */
export interface HiddenWords {
  hideOffensiveComments: boolean;
  hideOffensiveRequests: boolean;
  customWords: string[];
  customInComments: boolean;
  customInRequests: boolean;
  locked: boolean;
}

/** Where a hidden comment or reply sits, as unhide_words names it. */
export type HiddenWordsKind = 'comment' | 'hit-comment' | 'answer' | 'coach-reply';

/* ------------------------------- Discussions ----------------------------- */

export type QuestionTopic = 'general' | 'gear' | 'technique' | 'strategy' | 'injury' | 'fitness' | 'rules' | 'mental';

export interface Question {
  id: ID;
  authorId: ID;
  title: string;
  body: string;
  topic: QuestionTopic;
  createdAt: string;
  tags: string[];
  votes: number;
  votedBy: Record<ID, 1 | -1>;
  answerIds: ID[];
  acceptedAnswerId?: ID;
  views?: number;
  shares?: number;
  savedBy?: ID[];
  /** When the asker last changed it; shown as "Edited". */
  editedAt?: string;
  /**
   * Set when the thread was pulled in from another community rather than
   * posted here. Replies stay on the original site; `replies` is their count.
   */
  source?: ThreadSource;
  /** A poll with the thread (migration 41): its options, the totals so far, and your own pick if you voted. */
  poll?: { options: string[]; counts: number[]; myVote?: number };
  /** A photo or video with the thread itself (migration 255; owner, Dec 22), the same shape as a reply's. */
  media?: { kind: 'photo' | 'video'; url: string; thumb?: string };
  /** Taken down by an admin (migration 108). */
  removed?: Removed;
}

export type ThreadSourceName = 'reddit';

export interface ThreadSource {
  name: ThreadSourceName;
  /** e.g. "r/10s" */
  label: string;
  url: string;
  author: string;
  replies: number;
}

export interface Answer {
  parentAnswerId?: ID;
  id: ID;
  questionId: ID;
  authorId: ID;
  body: string;
  createdAt: string;
  votes: number;
  votedBy: Record<ID, 1 | -1>;
  /** True when written by a verified coach — surfaces a badge in the UI. */
  fromCoach: boolean;
  /** A photo or clip with the reply (see migration 40). */
  media?: { kind: 'photo' | 'video'; url: string; thumb?: string };
  /** Taken down by an admin (migration 108). */
  removed?: Removed;
  /** Hidden by the thread's owner's Hidden words (migration 117): only its writer and the owner see it. */
  hiddenByWords?: boolean;
}

/* --------------------------------- Coaching ------------------------------ */

export type CoachSpecialty =
  | 'serve'
  | 'forehand'
  | 'backhand'
  | 'volleys'
  | 'footwork'
  | 'strategy'
  | 'mental'
  | 'fitness'
  | 'juniors';

export interface CoachService {
  id: ID;
  title: string;
  description: string;
  priceCents: number;
  turnaroundHours: number;
  kind: 'video-review' | 'written-qa' | 'live-session' | 'plan';
}

export interface Coach {
  id: ID;
  userId: ID;
  headline: string;
  credentials: string[];
  specialties: CoachSpecialty[];
  yearsCoaching: number;
  ratingAvg: number;
  ratingCount: number;
  services: CoachService[];
  verified: boolean;
  responseTimeHours: number;
  /** On the Coaching tab for everyone. Off until the coach has services and payouts. */
  listed?: boolean;
  /** Stripe says the coach can be paid. */
  payoutsReady?: boolean;
  /** The coach has started payout setup with Stripe. */
  payoutsStarted?: boolean;
}

/** A before-and-after a coach shows on their page. Numbers are whatever the coach measured. */
export interface CoachResult {
  id: ID;
  coachId: ID;
  /** First name or handle — the client decides how much to show. */
  clientName: string;
  /** "Second serve in", "First-serve speed", "Rally tolerance"… */
  focus: string;
  before: string;
  after: string;
  weeks: number;
  note?: string;
}

export interface CoachReview {
  id: ID;
  coachId: ID;
  authorId: ID;
  /** 1 to 5 */
  rating: number;
  body: string;
  createdAt: string;
}

/**
 * Where a booking stands. awaiting-payment: the player is at Stripe's pay
 * page. submitted: paid, with the coach. in-review: the coach has opened it.
 * answered: done. declined: the coach said no and the money went back.
 * refunded: not answered in time, money back.
 */
export type CoachingRequestStatus = 'draft' | 'awaiting-payment' | 'submitted' | 'in-review' | 'answered' | 'declined' | 'refunded';

export interface CoachingRequest {
  id: ID;
  coachId: ID;
  userId: ID;
  serviceId: ID;
  question: string;
  /** A short label for attached footage ("Video attached"). */
  videoLabel?: string;
  /** The footage itself, when the player attached some. */
  videoUrl?: string;
  status: CoachingRequestStatus;
  createdAt: string;
  response?: string;
  respondedAt?: string;
  /** The coach's own account, so their inbox can find it. */
  coachUserId?: ID;
  /** What was paid, in cents, and CourtSide's share of it. */
  priceCents?: number;
  feeCents?: number;
  paidAt?: string;
  /** When the coach's answer is due; after this the player can get a refund. */
  dueAt?: string;
  refundedAt?: string;
}

/* --------------------------- Health and nutrition ------------------------ */

export type IntegrationProvider =
  | 'cronometer'
  | 'myfitnesspal'
  | 'apple-health'
  | 'whoop'
  | TrackerId
  | 'garmin'
  | 'strava';

export interface Integration {
  provider: IntegrationProvider;
  label: string;
  category: 'nutrition' | 'wearable' | 'activity';
  connected: boolean;
  lastSyncedAt?: string;
  /** When it was connected (health_connections.connected_at): how long a source has had to send anything (features/activity/trackerHelp). */
  connectedAt?: string;
  /** What the AI coach reads from this source once it is wired up. */
  provides: string[];
  /** Tennis sessions switched on for this source (migration 58). */
  readsWorkouts?: boolean;
  /**
   * Every workout too, not only tennis (Apple Health; migration 107, column
   * reads_all_workouts): its own yes to "Workouts from Apple Health", never
   * carried over from the tennis one.
   */
  readsAllWorkouts?: boolean;
}

export interface DailyHealth {
  date: string;
  calories: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
  restingHeartRate: number;
  hrvMs: number;
  sleepHours: number;
  /** 0–100 composite readiness score, as reported by the wearable. */
  recovery: number;
  steps: number;
  /** Which source gave which number, keyed by column ('recovery', 'sleep_hours', 'hrv_ms', …). */
  sources?: Record<string, string>;
}

/* -------------------------------- AI coach ------------------------------- */

export type TrainingBlockKind = 'on-court' | 'fitness' | 'recovery' | 'match-play' | 'mental';

export interface TrainingBlock {
  id: ID;
  title: string;
  kind: TrainingBlockKind;
  minutes: number;
  detail: string[];
  /** Why the AI coach picked this, in plain language. */
  rationale: string;
}

export interface TrainingDay {
  id: ID;
  dayIndex: number;
  label: string;
  blocks: TrainingBlock[];
  /** Empty blocks = deliberate rest day. */
  restDay: boolean;
}

export interface TrainingPlan {
  id: ID;
  generatedAt: string;
  weekOf: string;
  headline: string;
  summary: string;
  focusAreas: string[];
  days: TrainingDay[];
  cautions: string[];
}

export interface AiMessage {
  id: ID;
  role: 'user' | 'coach';
  body: string;
  createdAt: string;
}

/* ------------------------- Ask a coach (open board) ---------------------- */

/**
 * A question addressed to the coaching pool rather than a single coach.
 * Free to post; any verified coach can answer. This is the funnel that turns
 * a struggling player into a paying client.
 */
export interface CoachQuestion {
  id: ID;
  authorId: ID;
  title: string;
  body: string;
  specialty: CoachSpecialty;
  createdAt: string;
  /** Optional clip the player is asking about. */
  videoUrl?: string;
  mediaLabel?: string;
  replyIds: ID[];
  resolved: boolean;
  /** Taken down by an admin (migration 108). */
  removed?: Removed;
}

export interface CoachReply {
  id: ID;
  questionId: ID;
  coachUserId: ID;
  body: string;
  createdAt: string;
  helpfulBy: ID[];
  /** Taken down by an admin (migration 108). */
  removed?: Removed;
  /** Hidden by the asker's Hidden words (migration 117): only the coach who wrote it and the asker see it. */
  hiddenByWords?: boolean;
}

/* --------------------------- Coach applications -------------------------- */

export type CoachApplicationStatus = 'submitted' | 'in-review' | 'approved' | 'rejected';

/** Everything we collect to verify a coach before they can take money. */
export interface CoachApplication {
  id: ID;
  userId: ID;
  fullName: string;
  email: string;
  phone: string;
  /** Highest verified rating the applicant holds. */
  utr?: string;
  ntrp?: string;
  /** The applicant's UTR profile page (utrsports.net), for checking the rating. */
  utrLink?: string;
  /** The applicant's USTA page showing their NTRP rating (usta.com). */
  ntrpLink?: string;
  yearsCoaching: number;
  certifications: string;
  /** The résumé's file name, when one was attached (the file itself sits in private storage). */
  resumeLabel?: string;
  /** Where the résumé sits in private storage; only the applicant and admins can open it. */
  resumePath?: string;
  /** What the reviewer wrote when approving or turning it down. */
  reviewNote?: string;
  currentClients: string;
  specialties: CoachSpecialty[];
  references: string;
  about: string;
  status: CoachApplicationStatus;
  createdAt: string;
}

/* ---------------------------------- Tips --------------------------------- */

/** A suggestion from an early user; everyone can vote it up or down. */
export interface Tip {
  id: ID;
  authorId: ID;
  body: string;
  createdAt: string;
  votes: number;
  votedBy: Record<ID, 1 | -1>;
}

/* -------------------------------- Messaging ------------------------------ */

/**
 * What a message is. 'hit-request' is a shared "Looking for a hit" post (not
 * 'hit', which already means an Instant). 'system' is an event line in a
 * group ("Mira added Dev"): only the server writes those (migration 54).
 * 'photo' is one to ten pictures from the camera roll (migration 61).
 */
export type MessageKind = 'text' | 'post' | 'question' | 'profile' | 'court' | 'voice' | 'hit-request' | 'system' | 'photo';

/**
 * One picture in a chat. Chat photos sit on a private shelf only the chat's
 * own members can open (migration 61), so a message keeps where the file is
 * kept, never a public address; the app asks for a short-lived link to show it.
 */
export interface ChatPhoto {
  /**
   * Where it is kept: "<chat id>/<sender id>/<name>.jpg" on the chat-photos
   * shelf. Until it has gone up, the picked file on this phone instead (and,
   * in the demo, a "demo:" picture drawn by the app).
   */
  path: string;
  /** Its size in pixels, so the bubble has the right shape before the picture arrives. */
  w: number;
  h: number;
}

/**
 * What an event line in a group is about, so the app can word it for whoever
 * reads it ("You added Dev", "Mira added you"). The message's body carries a
 * plain sentence too, for app builds older than this.
 */
export interface ChatEvent {
  /**
   * 'called-off': the poster called the hit off (migration 151); the line is theirs, and `hitId` says which hit.
   * 'hit-changed': the poster changed when, where or what it is (migration 276); `title` says how it is now.
   * 'joined-chat': someone in the group joined its chat (migration 273); with `on`, they started it.
   */
  type: 'joined-chat' | 'created' | 'added' | 'removed' | 'left' | 'renamed' | 'photo' | 'admin' | 'joined' | 'called-off' | 'hit-changed';
  /** Who it was done to: the people added or removed, or made an admin. */
  targetIds?: ID[];
  /** 'called-off': the hit that was called off, so its alert can open this chat. */
  hitId?: ID;
  /** The group's new name ('renamed', and 'created' when it was given one). No name on 'renamed' means the name was taken off. */
  title?: string;
  /** 'photo': a new photo (true) or the photo taken off (false). 'admin': made an admin (true) or no longer one (false). */
  on?: boolean;
}

export interface Message {
  openedAtBy?: Record<ID, string>;
  readAtBy?: Record<ID, string>;
  id: ID;
  conversationId: ID;
  senderId: ID;
  body: string;
  createdAt: string;
  kind: MessageKind;
  /** Set when kind is 'post', 'question', 'profile' or 'hit-request' — the shared item. */
  sharedId?: ID;
  /** Set when kind is 'system': what happened in the group. */
  event?: ChatEvent;
  /** One reaction per person, keyed by who left it. */
  reactions?: Record<ID, string>;
  /** When its sender last changed the words; the chat says "Edited" under it. */
  editedAt?: string;
  /** It never reached the server (no signal, or a server error); the chat offers a retry. */
  failed?: boolean;
  /**
   * Set when kind is 'court': where to meet, with the map's id for the court
   * when it came from the courts list, so the card opens that court's page,
   * and how many courts stand there when the list knew it.
   */
  place?: { id?: string; name: string; lat: number; lng: number; count?: number };
  /** Set when kind is 'voice': the recording, how long it runs, and how loud it is along the way (features/voice/levels; migration 274). */
  audio?: { url: string; ms: number; levels?: string };
  /** Set when kind is 'photo': the pictures, in the order they were picked. The words (`body`) are the caption, if any. */
  photos?: ChatPhoto[];
  /**
   * The message this one answers (Reply in the menu a
   * hold on it opens): the chat draws its words as a small quote above this one.
   * Migration 75; cleared by the server when the original is unsent.
   */
  replyToId?: ID;
  /** Yours, on its way to the server: "Sending…" under it until it lands. Never stored. */
  sending?: boolean;
  /**
   * From someone you don't follow, and matching your Hidden words (migration
   * 117): shown as "Hidden message · tap to show", with no alert. CourtSide
   * has no message-requests folder, so this is where Instagram's "Hidden
   * requests" lands. Only you know; the sender is never told.
   */
  hiddenByWords?: boolean;
}

export interface Conversation {
  id: ID;
  /** Two people, or up to 16 in a group (migrations 42 and 54; GROUP_CAP in src/features/messages/groupRules.ts). */
  participantIds: ID[];
  /** A group chat, which may have a name; without one it is called by its members. */
  isGroup?: boolean;
  title?: string;
  /** The group (its page, /g/<id>) this is the chat of (migration 273): its name, picture and people are the group's. Missing on any other chat. */
  feedGroupId?: ID;
  /** Who started the group. */
  createdBy?: ID;
  /** A group's admins: they can remove people and make others admins (migration 54). Missing on a database without it. */
  adminIds?: ID[];
  /** A group's photo, in our own media bucket. */
  photoUrl?: string;
  /**
   * Who in it turned Read receipts off for this chat alone (its Details page;
   * migration 141), you included. Their reading here is never shown, on top
   * of the Privacy switch that turns it off for every chat.
   */
  receiptsOffIds?: ID[];
  /** You muted this chat until then: no alerts, and it stays off the unread badge. Only you can see it. */
  mutedUntil?: string;
  /** You pinned it to the top of your inbox (up to 3), then. Only you can see it (migration 75). */
  pinnedAt?: string;
  /** You marked it unread from the inbox: it shows as new until you open it. Only you can see it. */
  markedUnread?: boolean;
  /**
   * You deleted it from your inbox then: it stays out of the inbox, and what
   * was said before stays out of view, until someone writes in it again.
   * Nothing changes for anyone else. Only you can see it.
   */
  hiddenAt?: string;
  /** A hit's own chat: when that hit is, and whether it was called off (features/hits/pastHits). Missing on any other chat. */
  hits?: { startsAt: string; cancelled?: boolean; place?: HitRequest['place'] }[];
  messageIds: ID[];
  updatedAt: string;
  /** Messages from other people the current user has not opened (event lines never count). */
  unreadCount: number;
}

/**
 * Something sent into chats from the Send-to sheet: a post, thread, profile
 * or hit by its id, a court by where it is, or a message forwarded as it is.
 */
export type ShareItem =
  | { kind: 'post' | 'question' | 'profile' | 'hit-request'; id: ID }
  | { kind: 'court'; place: { id?: string; name: string; lat: number; lng: number } }
  | { kind: 'message'; id: ID }
  /** An invite to a group (its page, /g/<id>): sent as a plain message with the group's link, drawn as a card (features/groups/inviteMessage). */
  | { kind: 'group'; id: ID; name: string };

/* -------------------------------- Payments ------------------------------- */

export type PaymentKind = 'apple-pay' | 'google-pay' | 'paypal' | 'card';

/** A way to pay a coach. No card numbers live here — only a label. */
export interface PaymentMethod {
  id: ID;
  kind: PaymentKind;
  label: string;
  /** "•••• 4242 · exp 09/28" or the account email. */
  detail?: string;
}

/* --------------------------------- Saved --------------------------------- */

export interface SavedItems {
  postIds: ID[];
  questionIds: ID[];
}

/* ------------------------------ Notifications ---------------------------- */

export type NotificationKind =
  | 'like'
  | 'comment'
  /** Someone replied to your comment on a post or an Instant (migration 56). The target is the post or Instant. */
  | 'comment-reply'
  | 'answer'
  | 'coach-reply'
  | 'helpful'
  | 'share'
  | 'follow'
  /** Someone tagged you in a post. */
  | 'tag'
  /** Someone asked to follow your private account. Actor is them; accept or decline on the row. */
  | 'follow-request'
  /** A private account said yes to your request. */
  | 'follow-accepted'
  /** Your own post, hit, or question went live. Actor is you. */
  | 'posted'
  /** CourtSide changed the status of your coach application (in review, approved, not approved). */
  | 'coach-application'
  /** Someone sent a report. Only admins get these. */
  | 'report'
  /**
   * CourtSide took down something of yours (migration 108). Actor is you;
   * the target is what opens it (a comment's post, a reply's thread); the
   * preview is the whole sentence: "Your post was removed for breaking
   * CourtSide's rules: Violence or weapons."
   */
  | 'removed'
  /**
   * How your "Ask for a review" went (migration 20261006000139). Actor is
   * you, from CourtSide; the target is what opens it, as for 'removed'; the
   * preview is the whole sentence: "Your post was restored." or "We looked
   * again and your post stays removed: Spam or scams."
   */
  | 'review'
  /**
   * Admins only: an author asked for a review. Actor is the admin themself
   * (so it never alerts as someone else); the target is what opens the item;
   * the preview is the whole sentence: "@sam wants their post looked at
   * again." Opens Settings → Admin → Removed.
   */
  | 'review-request'
  /** A player paid for one of your services (you are the coach). */
  | 'booking'
  /** Your coach answered your booking. */
  | 'coach-answer'
  /** Money came back on a booking. */
  | 'refund'
  /** Someone upvoted your thread. */
  | 'upvote'
  /** Someone upvoted your reply in a thread. */
  | 'upvote-reply'
  /** Your post passed a view count (10, 25, 50, 100...). Actor is you. */
  | 'milestone'
  /** A new player near you just joined. Actor is them. */
  | 'joined'
  /** Someone said "I'm in" to your Looking-for-a-hit post. */
  | 'hit-join'
  /** The poster invited you to their invite-first or invite-only hit (migration 76). Actor is them; the target is the hit ('hit-request'). */
  | 'hit-invite'
  /**
   * The poster called off a hit you were in (migration 151). Actor is them;
   * the target is the hit ('hit-request'); the preview is when and where,
   * as the server words it: "today at 8:00 AM · Alder Park". A line in the
   * hit's chat says it too ("Sam called off this hit").
   */
  | 'hit-called-off'
  /** The poster changed the time, court or game of a hit you're in (migration 276). Actor is them; the target is the hit; the preview is how it is now: "now Saturday at 6:00 PM · Alder Park". */
  | 'hit-changed'
  /**
   * Someone in your hit tapped "Can't make it" (migration 151): their spot
   * is free again. Actor is them; the target is your hit ('hit-request');
   * the preview is when, and the room now: "today at 8:00 AM · 1 spot open again".
   */
  | 'hit-left'
  /** Someone nearby posted a hit much like yours (or like what your open-to-hit ring says). Actor is them; the target is their hit (migration 53). */
  | 'hit-match'
  /** A tracker picked up a tennis session. Actor is you; the target is the detected activity (migration 58). */
  | 'activity'
  /** The alerts that open the map (migration 60; see MapAlertKind). */
  | MapAlertKind
  /**
   * Someone tagged you in a session from their log (migration 62). Actor is
   * the tagger; the target is THEIR session's id (find your tag with
   * my_session_tags() by sessionId); preview is 'match' or 'practice', for
   * "tagged you in a match" / "in a practice". Filed once per session and
   * person, so a tag taken off and put back never alerts twice.
   */
  | 'session-tag'
  /**
   * Your week on court (migration 130): Mondays at 8am your time. Actor is
   * you; the target is the week's Monday ('YYYY-MM-DD', target kind
   * 'recap'); the preview is the whole line ("6h 15m, 4 sessions — up 2h.
   * Best streak yet.").
   */
  | 'weekly-recap'
  /**
   * Your practice group's last week (migration 275): Tuesdays from 8am your time. Actor is you; the target is the group
   * (target kind 'group'); the preview is the whole line: "5 weeks in a row", "Everyone kept their promise", or, when
   * someone missed, "9 times on court. A new streak starts now." Never who missed.
   */
  | 'group-recap'
  /**
   * Someone in a group invited you to it (migration 181): "Mira invited you
   * to Silver Lake sunrise". Target is the group (target kind 'group'); the
   * preview is its name. Join / Not now on the row while the invite is open.
   */
  | 'group-invite'
  /**
   * An affiliate says they brought you (migration 263): "Gabe says he invited you". Target is the claim (target kind
   * 'referral'). Yes / No on the row while it is still pending; Yes saves them as who invited you.
   */
  | 'referral-claim'
  /** Someone you claimed said yes (migration 263): they now count as yours. Target is them (target kind 'user'). */
  | 'referral-accepted'
  /** For admins: an affiliate reached 5 "no"s on their claims (migration 263). Actor and target are the affiliate. */
  | 'referral-flag';

/** 'court': a court you follow, by the map's id for it (migration 60). 'recap': a week, by its Monday (migration 130). */
export type NotificationTarget = 'post' | 'hit' | 'question' | 'coach-question' | 'coach-reply' | 'coach-application' | 'report' | 'coaching-request' | 'profile' | 'hit-request' | 'activity' | 'court' | 'session-tag' | 'recap' | 'group' | 'referral' | 'user' | 'lesson';

/** A court a post is tagged with: the map's id for it, its name, and where it is. */
export interface TaggedCourt { id: string; name: string; lat: number; lng: number }

/**
 * A session being played right now, Strava-style (Oct 6, owner: "click
 * start when they start a session, and finish when they finish"): Start at
 * a court, a clock that runs until Finish, then the usual log, filled in.
 * Starting at a court on the map also checks you in there ("I'm playing
 * here", migration 63), by that sheet's own rules, so friends can see you
 * playing. Kept on this phone only (never on the server) until it is logged
 * or thrown away, so it survives the app closing; the log it becomes is a
 * normal PracticeSession.
 */
export interface LiveSession {
  id: ID;
  /** Whose it is: a phone signed into another account never shows it. */
  userId: ID;
  /** When Start was tapped. */
  startedAt: string;
  /** What it is: the log's tennis kinds (fitness is logged from a tracker or by hand). */
  kind: Exclude<PracticeSession['kind'], 'fitness'>;
  /** The court on the map it was started at, if any. */
  court?: TaggedCourt;
  /** Where it is in words, when it is not a court on the map ("Dad's driveway"). */
  place?: string;
  /** Paused since, while paused: the clock stands still. */
  pausedAt?: string;
  /** Time spent paused before now, in milliseconds (not counted). */
  pausedMs: number;
  /** When Finish was tapped: the clock has stopped and the log is waiting. */
  endedAt?: string;
  /** Whether Start checked you in at the court, so a reopened app can put the check-in back. */
  checkedIn: boolean;
  /** When it last checked you in: a check-in lasts two hours, so a longer session renews it. */
  checkedInAt?: string;
  /** Why the check-in did not go through, when it was tried and refused, in the court sheet's own words. */
  checkInProblem?: string;
  /** When "Still playing?" was last asked (three hours on the clock); asked again two hours after. */
  stillAskedAt?: string;
  /** The hit it times: one clock for everyone in it (migration 309). Finish logs the hit for all of them. */
  hitId?: ID;
  /** How long you said you'd play: the clock stops by itself then. None: until Finish. */
  plannedMinutes?: number;
  /** Started as "Something else" while a hit was on: never tied to it. */
  notHit?: boolean;
  /** Who started the hit's clock, when it wasn't you. */
  startedBy?: ID;
}

/** What became of a hit of yours (migration 309): what you said, its shared clock, and whether it is finished. */
export interface HitPlay {
  hitId: ID;
  /** 'yes': you said so. 'logged': someone else's yes logged it for you. 'out': they said you didn't come. 'no': you said so. */
  said?: 'yes' | 'logged' | 'out' | 'no';
  /** Whose word logged it for you. */
  by?: ID;
  /** Your session of it. */
  sessionId?: ID;
  /** Somebody ended it for everyone, or each of you ended your own. */
  finished: boolean;
  clock?: { startedAt: string; /** None: no limit. */ minutes?: number; endedAt?: string; by?: ID };
}

/** What one player says about a public court on the map. Unsaid is left out. */
export interface CourtNote {
  /** The court's OpenStreetMap id, as the map knows it: "way123456". */
  courtId: string;
  userId: ID;
  lights?: boolean;
  surface?: 'hard' | 'clay' | 'grass' | 'other';
  nets?: 'good' | 'worn' | 'missing';
  /** How busy it usually is: walk on, sometimes a wait, usually busy. */
  busy?: 'quiet' | 'wait' | 'busy';
  photoUrl?: string;
  note?: string;
  updatedAt: string;
}

/**
 * Where a friend checked in, and when (migrations 46, 189): only friends who
 * follow each other see it, only until the check-in ends. seenAt is left out
 * for someone who hides their activity status.
 */
export interface LastSeen {
  userId: ID;
  lat: number;
  lng: number;
  city?: string;
  seenAt?: string;
  /**
   * How exact the spot is, as the server decided for you (map_players,
   * migration 63): 'court' snapped onto the court they were at, 'exact'
   * (you, and people who follow each other with you), 'approx' about a
   * kilometre out. Absent on a database before 63, where every spot is
   * rounded to about a kilometre (so it reads as approx).
   */
  place?: MapPlace;
  /** The court they were at (place 'court'). */
  courtId?: string;
  courtName?: string;
  /** Up for a hit until then (today); absent when not, or before migration 63. */
  openUntil?: string;
  /** While they are up for a hit: how far they'd like to go (5, 10 or 25 miles; migration 120). Absent: any distance. */
  openMiles?: number;
  /**
   * A friend who follows each other with you (map_players, migration 98).
   * Since migration 189 nobody else ever comes back. Absent for yourself.
   */
  mutual?: boolean;
  /** When this check-in ends (until 10pm, or 2 hours late in the day): yours as the server says it (migration 189), a friend's when known (friendUp's withFriendEnd). */
  until?: string;
  /** Playing at their court (place 'court') until then, as they chose it ("here till 6:30pm", migration 204). */
  hereUntil?: string;
}

/** How exact a player's pin is. */
export type MapPlace = 'court' | 'exact' | 'approx';

/**
 * Whether friends may see your check-ins (migration 189): 'mutuals' yes
 * (friends who follow each other), 'none' no. 'nearby' is an answer from
 * before 189 ("Players nearby"); the server treats it as 'mutuals'.
 */
export type MapVisibility = 'nearby' | 'mutuals' | 'none';

/* ---------------------------- Courts (migration 60) ---------------------------- */

/**
 * Who may play at a court. 'unknown' courts are never hidden; 'members' and
 * 'private' (someone's home) are greyed out and never suggested for Play
 * here or Courts near you.
 */
export type CourtAccess = 'public' | 'members' | 'pay' | 'private' | 'unknown';

/** Where a court's access answer came from: the map data, players' reviews, or an admin. Absent while unknown. */
export type CourtAccessSource = 'map' | 'players' | 'admin';

/**
 * What the courts function now sends with each court (absent from a
 * database before migration 60). Nearby courts fold into one pin under the
 * lowest id, and players' answers are saved against that id, so a pin
 * takes these from that court.
 */
export interface CourtAccessInfo {
  access: CourtAccess;
  fee?: boolean;
  indoor?: boolean;
  /** A booking or website link, from the map data or an admin, never from a player. */
  bookUrl?: string;
}

/** A part of the week a court is usually busy, as players say in "Add what you know". */
export type CourtDayPart = 'weekday-morning' | 'weekday-afternoon' | 'weekday-evening' | 'weekend-morning' | 'weekend-afternoon' | 'weekend-evening';

/**
 * One player's facts about one court ("Add what you know"; table
 * court_reviews). Saving again replaces your own, and only you read it back.
 * Unsaid is left out.
 */
export interface CourtReview {
  courtId: string;
  lights?: boolean;
  nets?: 'good' | 'bad';
  surface?: 'good' | 'cracked' | 'wet-prone';
  /** When it is usually busy. An empty list means "never seen it busy". */
  busy?: CourtDayPart[];
  access?: Exclude<CourtAccess, 'unknown'>;
  /** Rules and notes, up to 280 characters. Shown to others, unnamed, only when the author is an adult. */
  notes?: string;
  /** The hit this was added after. The server drops it unless you posted or joined that hit. */
  fromHit?: ID;
  updatedAt?: string;
}

/**
 * Opens the "Add what you know" sheet for a court. The after-hit prompt
 * (the sessions build) calls it with the hit, so the review is linked to it.
 * `name` titles the sheet; without it the sheet takes the hit's place name.
 * The app's own is openCourtReview in features/players/courtLink.
 */
export type OpenCourtReview = (courtId: string, options?: { fromHit?: ID; name?: string }) => void;

/** Everyone's facts about a court, added up, never naming anyone (court_facts). */
export interface CourtFacts extends CourtAccessInfo {
  courtId: string;
  accessBy?: CourtAccessSource;
  /** How many players added something in the last 18 months. */
  players: number;
  lights: { yes: number; no: number };
  nets: { good: number; bad: number };
  surface: { good: number; cracked: number; wetProne: number };
  /** How many players said each part of the week is busy, out of busyAnswers. */
  busy: Partial<Record<CourtDayPart, number>>;
  busyAnswers: number;
  /** Of busyAnswers, how many said they have never seen it busy. */
  busyNever: number;
  /** Up to three notes from adults, newest first, with the day each was written. */
  notes: { text: string; on: string }[];
  updatedAt?: string;
}

/** "How is it right now?" */
export type CourtNow = 'free' | 'wait' | 'full' | 'wet' | 'locked';

/** Right now at a court (court_right_now). */
/**
 * A "How is it right now?" answer that went through: whether the server counted it as given at the court (only those
 * light it up, migration 207). `unchecked`: the server could not check yet (207 not in), so say nothing either way.
 */
export interface CourtNowSaved {
  atCourt: boolean;
  unchecked?: boolean;
}

export interface CourtRightNow {
  courtId: string;
  /** The latest answer in the last 90 minutes, and when. */
  status?: CourtNow;
  statusAt?: string;
  /**
   * The latest answer given AT the court in the last 90 minutes, and when (migration 207: the server works out
   * whether an answer was given there, from where the phone was; it never keeps the spot). Only this lights the
   * court up on the map; `status` above is what the court card says.
   */
  litStatus?: CourtNow;
  litAt?: string;
  /** Other adults checked in there: 0, or 2 and up (one stranger is never shown). Always 0 for a teen. */
  playing: number;
  /** People checked in there who follow each other with you. */
  friendIds: ID[];
  /** Whether you are checked in there. */
  youHere: boolean;
  /** When yours there ends, as you chose it ("How long are you here?", migration 204); absent when not, or unknown. */
  youUntil?: string;
}

/** "6 players follow this court": a count, never names (court_follow_counts). */
export interface CourtFollowCount { courtId: string; followers: number; following: boolean }

/** A court lit on the map, wherever it is (played on lately, or someone there now), to draw it far from the courts loaded round you. */
export interface LitCourt { id: ID; name: string; lat: number; lng: number; lit?: boolean; surface?: string; access?: CourtAccess }
/** A court ring on the map: a real court with a post or open hit there in the last 7 days that you may see (court_rings). */
export interface CourtRing { courtId: string; name?: string; lat: number; lng: number; posts: number; hits: number; lastAt: string }
/**
 * Played here today or yesterday (features/places/playedToday): something public at a court in your own last two days
 * (LIT_DAYS, admins first: the last 7), a post tagged there or an open hit there everyone may see (court_played_today,
 * migrations 205, 213 and 245). `lastAt`: the latest of them, which says which day the court was last played on. `authorIds`: who, so the app can leave
 * out people you muted. `day`: which of your days it was asked on.
 */
export interface CourtToday { courtId: string; posts: number; hits: number; lastAt: string; authorIds: ID[]; day: string }

/** "Sam and Dev, who you follow, play here" (court_people_you_follow): up to 5 people, most recent first. */
export interface CourtRegulars { courtId: string; userIds: ID[] }

/**
 * "What surface?" at a court the map says nothing about (migration 186):
 * your own answer (Hard, Clay or Grass; null before you answer) and the
 * surface the court registered, once five players in a row said the same
 * (null until then). `agree`: how many of the newest answers in a row say
 * the same, after a vote.
 */
export interface CourtSurfaceAnswer {
  surface: 'hard' | 'clay' | 'grass' | null;
  registered: 'hard' | 'clay' | 'grass' | null;
  agree?: number;
}

/**
 * King of the Court (court_kings, migration 130): the most match wins
 * posted at one court in the last 90 days. 'wins': the board is wins (n),
 * `last` the day of the latest; 'regulars': nobody has won there yet, so the
 * board is days with a session posted there (n); 'none': nothing posted
 * there (or a home court). Only public adult accounts are on a board, and
 * never anyone you are blocked with; the server decides who is.
 */
export interface CourtKings {
  courtId: string;
  mode: 'wins' | 'regulars' | 'none';
  /** Up to three, best first. */
  top: { userId: ID; n: number; last?: string }[];
  /**
   * Your own line: your wins here (the same counting), and your place when
   * you are ranked. `over`: ranked, but more than ten are placed above you,
   * so no number ("10+").
   */
  me: { wins: number; rank?: number; ranked: boolean; over?: boolean };
}

/**
 * Someone else who was at the same court on the same day as you (flyby,
 * migration 130): only people the app may show you there, and never a
 * time, only the part of the day.
 */
export interface FlybyPerson {
  userId: ID;
  part: 'morning' | 'afternoon' | 'evening';
  /** Posted there, or (for adults, friends only) checked in there. */
  via: 'post' | 'checkin';
  postId?: ID;
}

/* ------------------------------------------- City boards (migration 196) */

/*
 * The two city board payloads, field for field as city_board() and
 * city_page() send them (migration 196), in the app's camelCase: `perValue`
 * is the server's `per_value`, `weekAgoRank` its `week_ago_rank`, and so on.
 * Nothing in them says where anyone is: ids, counts and day names only, and
 * never anyone's city but your own. Every number but your own is as of
 * yesterday (in Hawaii), so what others see changes once a day.
 */

/** One ranked city on the month's board (city_board().cities: ranked cities only, best first). */
export interface CityBoardCity {
  /** The board's own id for the city ('raleigh-nc'): one of board_cities, never a typed town. */
  id: string;
  name: string;
  /** The 2-letter US state ('NC'). */
  region: string;
  /** Tennis sessions counted this month for players whose profile town is here (as of yesterday). */
  sessions: number;
  /** Players with a counted session this month (as of yesterday). 5 or more, or the city is not ranked. */
  players: number;
  /** Its place by sessions; level cities share one. */
  rank: number;
  /** Sessions per player, to a tenth. */
  perValue: number;
  /** Its place by sessions per player. */
  perRank: number | null;
  /** Its place 7 days ago, this same month (null in a month's first week, or new to the board): "▲2". */
  weekAgoRank: number | null;
  /** Weeks in a row it has climbed ("climbing 3 weeks running"); 0 when not. */
  run: number;
}

/** "Austin passed Los Angeles" (city_board().events): between two cities on the board now, the last 7 days, newest first. */
export interface CityBoardEvent { who: string; passed: string; at: string }

/** Yours on the board (city_board().me): the only line that is up to the minute. */
export interface CityBoardMe {
  /** The board city of the town on your profile, or null (no town, or none the boards know: "pick your town"). */
  cityId: string | null;
  cityName: string | null;
  region: string | null;
  /**
   * The city this month's sessions of yours count for, fixed at your first
   * counted one (null: none yet). After a move it can differ from `cityId`:
   * your month stays where it began, unnamed.
   */
  countsFor: string | null;
  /** Your city has a row on the board. */
  ranked: boolean;
  /** Your counted sessions this month, today's included (up to the last refresh, every 15 minutes). */
  sessions: number;
  /** How many of those your city's total already holds (up to yesterday): the phone adds the rest to your own city. */
  inTotal: number;
  /** Your city is not ranked yet: how many more players it needs ("needs 2 more players"). Never says whether 0 or 1 others are there. */
  playersNeeded: number | null;
}

/** The month's board (city_board(p_month)). */
export interface CityBoard {
  /** 'YYYY-MM-01'. */
  month: string;
  /** When the board was last worked out (every 15 minutes); null before the first time. */
  refreshedAt: string | null;
  /** The last day late logs still count ('YYYY-MM-DD', the 3rd of the next month). */
  openUntil: string;
  cities: CityBoardCity[];
  events: CityBoardEvent[];
  me: CityBoardMe;
}

/** The city a page is about (city_page().city): ranked, or (your own only) not yet. */
export interface CityPageCity {
  id: string;
  name: string;
  region: string;
  /** Null: not ranked yet (only its own players can open it). */
  rank: number | null;
  /** How many cities are ranked this month: "3rd of 15". */
  of: number;
  /** Ranked only. */
  sessions?: number;
  players?: number;
  perValue?: number;
  perRank?: number | null;
  weekAgoRank?: number | null;
  run?: number;
  /** Not ranked: how many more players it needs. */
  playersNeeded?: number;
}

/** A row of Top players (city_page().top): never you (your row is `me`), at most 5 and fewer so no one's own count can be worked out. */
export interface CityPageTop { userId: ID; sessions: number; rank: number }

/** A face after the ringed ones in Up to hit (city_page().fill). */
export interface CityPageFill {
  userId: ID;
  /** "Usually weekends / evenings / mornings": 6 of their last 10, at least 4. */
  habit: 'weekends' | 'evenings' | 'mornings' | null;
  /** The last day they played ('YYYY-MM-DD'), never today and at most about a week back; else null. */
  lastDay: string | null;
  /** Their sessions this month, only when they are also on Top players; else null ("Active this month"). */
  sessions: number | null;
}

/**
 * One of a city's Most active courts (city_page().active_courts, migration
 * 198): courts only, never people, days or times. A visit is one player there
 * one day (a session logged there, an open hit posted there or "I'm playing
 * here"), counted only for courts 3+ different players used this month, worked
 * out once a week. `lat`/`lng`: the court's own map spot, for its page.
 */
export interface ActiveCourt {
  courtId: string;
  name: string;
  lat: number;
  lng: number;
  visits: number;
}

/** The city's most watched clip this month (city_page().clip): a public adult's, checked for you. */
export interface CityClip { postId: ID; authorId: ID; views: number }

/** One city's page (city_page(p_city, p_month)). `city` null: no such city, or not one you may open. */
export interface CityPage {
  month: string;
  refreshedAt: string | null;
  city: CityPageCity | null;
  top: CityPageTop[];
  /** Yours, when it is your city (or the one your month counts for): your place among the rows shown and you, and your sessions. */
  me: { rank: number | null; sessions: number; inTotal: number } | null;
  fill: CityPageFill[];
  /** Up to hit today, ringed: your own city's Find Players rule; another city, friends who follow each other with you only. */
  up: ID[];
  /** Most active courts this month, most visits first (at most 5); empty when none have 3+ different players yet. */
  activeCourts: ActiveCourt[];
  clip: CityClip | null;
}

/** Which personal record (features/records/records.ts). */
export type RecordKey = 'week' | 'streak' | 'month' | 'win' | 'match';

/** One personal record: its number, and what holds it. Private to you. */
export interface PersonalRecord {
  key: RecordKey;
  /** Minutes (week, match), days (streak), sessions (month), games (win: your games minus theirs). */
  value: number;
  /** The session that holds it (win, match). */
  sessionId?: ID;
  /** The first and last day it covers ('YYYY-MM-DD'): a week's Monday and Sunday, a streak's days, a month's first day, a session's day. */
  from: string;
  to: string;
  /**
   * The day it reached its number: the last session in a week or a month
   * that holds it, a streak's last day, a session's own day. Never in the
   * future (a week's Sunday can be), so it is what "new this week" goes by.
   */
  reached: string;
}

/** Your personal records; one is absent until there is enough to count (a week of an hour, a streak of 3 days…). */
export type Records = Partial<Record<RecordKey, PersonalRecord>>;

/** One of "Your courts" on Find Players, with what is new there (my_courts). */
export interface FollowedCourt {
  courtId: string;
  name?: string;
  lat: number;
  lng: number;
  access: CourtAccess;
  followedAt: string;
  /** Others' posts tagged there in the last 7 days. */
  newPosts: number;
  upcomingHits: number;
  nextHitAt?: string;
  status?: CourtNow;
  statusAt?: string;
  lastAt?: string;
  /** You are checked in there ("I'm playing here"), so its card can say "You're here". */
  youHere?: boolean;
}

/**
 * The alerts that open the map, each with its own switch in Settings. Part
 * of NotificationKind, so app/notifications.tsx lists them with the rest.
 *   map-friend-hit  someone you follow turned on open to hit; actor them, target their profile
 *   map-new-hit     a new open hit near you; actor the poster, target the hit ('hit-request')
 *   map-new-player  a new player shared their spot near you; actor them, target their profile
 *   court-activity  a new hit or post at a court you follow; actor the poster, target the court ('court')
 *   friend-court    a friend who follows you back said "I'm playing here" at a court; actor them, target the
 *                   court ('court'), preview the court's name (migration 208). Several friends at one court fold
 *                   into one row. Under the same switch as map-friend-hit (push_map_friends).
 * At most one a day from the three map- kinds together, and one a day from court-activity; friend-court has
 * its own rules (one per session at a court, migration 208).
 */
export type MapAlertKind = 'map-friend-hit' | 'map-new-hit' | 'map-new-player' | 'court-activity' | 'friend-court';

/** One switch each in Settings for those alerts (user_state push_map_friends, push_map_hits, push_map_players, push_courts). On unless turned off. */
export interface MapAlertPrefs { pushMapFriends: boolean; pushMapHits: boolean; pushMapPlayers: boolean; pushCourts: boolean }

/** When someone is usually free to hit ("When are you free?", migration 307): theirs alone, never shown to anyone else. */
export interface FreeTimes {
  /** day * 3 + part: Monday 0 to Sunday 6; morning 0, afternoon 1, evening 2 (features/hits/freeTimes). */
  slots: number[];
  /** Every week, or only for the 7 days from when they were saved. */
  everyWeek: boolean;
  /** The last day they count for ("2027-01-05"), when not every week. */
  untilDay?: string;
}

/** "Looking for a hit": someone wants a game, and says when, where and at what level (migration 43). */
export interface HitRequest {
  id: ID;
  authorId: ID;
  startsAt: string;
  /**
   * Where: a court picked from the courts list carries the map's id for it (no migration: place is jsonb); a typed place has only a name.
   * "Flexible" (Oct 25, features/hits/flexible): no court yet, picked together in the hit's chat. It has no id, lat or lng,
   * only `flexible`, the town it is near ("Cary") and a rough `area` (a town-sized square, 0.05°, never the map's spot:
   * migration 187), used only to say how far it is. The name reads "Court flexible · near Cary".
   */
  place: { id?: string; name: string; lat?: number; lng?: number; flexible?: true; near?: string; area?: { lat: number; lng: number } };
  levelMin?: number;
  levelMax?: number;
  format: 'singles' | 'doubles' | 'hit';
  /** How many people the poster is looking for. */
  spots: number;
  /** What the poster calls it ("Open doubles", "Point play"; migration 281): it leads the card, its time beside it. Left out: the time leads. */
  title?: string;
  note?: string;
  /** The group chat the joiners land in, once someone has joined. */
  conversationId?: ID;
  cancelled?: boolean;
  createdAt: string;
  joinedIds: ID[];
  /**
   * People in it that this account may not see (a teen who joined, to
   * someone they do not follow: migration 95). They still take a spot, so
   * spots left and "2 in" count them (joinedCount). Left out: none.
   */
  hiddenJoins?: number;
  /**
   * Who sees it first (migration 76). Left out: everyone, as every hit was
   * before. 'invite_first': only the players invited (and, with
   * includeGroups, the people in the poster's groups) until opensAt, then
   * everyone, unless it is full by then. 'invite_only': never anyone else.
   * 'save_spot' (migration 267): everyone sees it, as 'everyone' (which is what the database calls it), with a spot kept for
   * each player invited until savedUntil.
   */
  audience?: HitAudience;
  /** When an invite-first hit opens to everyone: the earlier of an hour after posting and three hours before it starts. The server's. */
  opensAt?: string;
  /** 'save_spot': until when the invited players' spots are kept. The server's. */
  savedUntil?: string;
  /** 'save_spot': how many invited players have not joined yet. Each keeps a spot while one is free (savedSpots). */
  savedFor?: number;
  /** Spots were saved on it once and no longer are. Only once per hit (save_hit_spots), so it takes no more invites. */
  savedBefore?: boolean;
  /** The people in the poster's groups (Groups, migration 67) see it too. */
  includeGroups?: boolean;
  /** Who was invited. The poster has the whole list; an invited player only themselves. */
  invitedIds?: ID[];
  /** It comes round every 1, 7 or 14 days (migration 277): once it has been played, the server posts the next. Left out: just once. */
  repeats?: 1 | 7 | 14;
  /** Everyone sees it, only this group can join it (migration 280). Left out: anyone can. */
  forGroup?: HitGroup;
}

/**
 * The group a hit is for, as far as you may know it: a group kept out of Find groups has no id or name here for someone
 * outside it. `member`: whether you are in it; left out when that could not be read.
 */
export interface HitGroup { id?: ID; name?: string; look?: GroupLook; member?: boolean; requested?: boolean }

/** Who sees a hit first: 'everyone' is the same as leaving it out. */
export type HitAudience = 'everyone' | 'save_spot' | 'invite_first' | 'invite_only';

/* ------------------------------ Shared links ----------------------------- */

/** What a link shared outside the app can point at. */
export type ShareKind = 'post' | 'profile' | 'hit-request' | 'question' | 'court' | 'group';

/** The few things a stranger sees about a person on a shared link (migration 68). */
export interface SharePerson { id: ID; name: string; handle: string; avatarUrl?: string; location?: string; isCoach?: boolean }

/** One post as a small picture tile on a shared profile or court. */
export interface ShareTile { id: ID; kind: PostKind; body?: string; imageUrl?: string; thumbnailUrl?: string; orientation?: 'portrait' | 'landscape'; /** A clip's, once the server sends it. */ crop?: MediaCrop }

/**
 * The read-only look a shared link gives someone with no account
 * (share_preview, migration 68). `open: false` says nothing else: a private
 * account, a teen, something taken down or never there all read the same.
 * `gone` is a hit that is over or called off.
 */
export interface SharePreview {
  kind: ShareKind;
  open: boolean;
  gone?: boolean;
  author?: SharePerson;
  post?: {
    id: ID; kind: PostKind; body: string; createdAt: string;
    imageUrl?: string; videoUrl?: string; thumbnailUrl?: string; orientation?: 'portrait' | 'landscape';
    /** How its clip was cut in the editor, once the server sends it. */
    crop?: MediaCrop;
    /** Demo posts carry a court card instead of a picture. */
    mediaLabel?: string;
    likes: number; comments: number; courtName?: string; courtId?: string; location?: string;
    /** `source` and `model` only for a Garmin's session (migration 308). */
    session?: { minutes?: number; focus?: string; kind?: PracticeSession['kind']; source?: 'garmin'; model?: string };
  };
  profile?: {
    bio?: string; followers: number; posts: number; skillSystem?: SkillSystem; rating?: number;
    /** A UTR above the line no admin has approved yet (migration 250): shown marked Not verified. Never with `rating`. */
    unverifiedRating?: number;
    /** `rating` is a UTR above the line an admin approved (migration 250): shown marked Verified. */
    ratingVerified?: boolean;
    openHits: number; recent: ShareTile[];
  };
  hit?: {
    id: ID; startsAt: string; format: HitRequest['format']; spots: number; spotsLeft: number;
    /** None left, and this many of them only saved for someone invited (migration 287). */
    spotsSaved?: number;
    /** Only the people in its group can join (migration 280). Which group is never said here. */
    groupOnly?: boolean;
    levelMin?: number; levelMax?: number; title?: string; note?: string; place: { id?: string; name: string; lat?: number; lng?: number };
  };
  question?: { id: ID; title: string; body: string; createdAt: string; answers: number };
  court?: { name?: string; openHits: number; posts: number; players: number; recent: ShareTile[] };
}

/**
 * One open hit on the peek (owner, Oct 17: "Build the peek"): what someone
 * with no account sees before they sign up (peek_hits, migration 163). Only
 * hits a stranger may see (a public host known to be an adult, open to
 * everyone, nobody but adults in it, in the next 7 days, a spot left), and
 * only this much about them: never a handle, a photo, a last name, the note,
 * who else is in, or any coordinates.
 */
export interface PeekHit {
  id: ID;
  startsAt: string;
  format: HitRequest['format'];
  spotsLeft: number;
  levelMin?: number;
  levelMax?: number;
  /** The host's own scale for the level (NTRP, UTR or ITF). */
  skillSystem?: SkillSystem;
  court: {
    /** A court on the map's list (an OSM id), when the hit was posted at one. */
    id?: string;
    name: string;
    /** The court's town ("Raleigh"), when the server can tell it. */
    area?: string;
  };
  /** How far, in km, when the visitor tapped "Use my location" (to about a kilometre). */
  km?: number;
  /** The host's first name, nothing more. */
  hostFirst: string;
}

export interface Notification {
  id: ID;
  /** Who should see this. */
  userId: ID;
  /** Who caused it. Never the recipient. */
  actorId: ID;
  kind: NotificationKind;
  /** What was acted on, and which screen opens it. */
  targetId: ID;
  targetKind: NotificationTarget;
  createdAt: string;
  read: boolean;
  /** Snippet of the thing, cached so a row reads well on its own. */
  preview?: string;
}

/* ---------------------------------- Auth --------------------------------- */

export interface Session {
  userId: ID;
  onboardingComplete: boolean;
}

/** What a player who joined through someone's link still has to do before they count (migration 85). */
export type InviteeMissing = 'setup' | 'verify' | 'come-back' | 'do-thing' | 'expired' | 'blocked';

/** Someone who joined through my link or code, as I see them on the Invite screen. */
export interface Invitee {
  id: ID;
  handle: string;
  name?: string;
  avatarUrl?: string;
  joinedAt: string;
  /** Set once they counted ($1). */
  countedAt?: string;
  /** For those not counted yet, in the order they meet them. */
  missing?: InviteeMissing[];
}

/**
 * What an affiliate picked for a reward step they reached (migration 244,
 * affiliate_reward_picks; owner, Dec 17: "each tier people should be able to
 * switch for something"). One per step. Theirs to change until the owner
 * marks it sent.
 */
export interface RewardPick {
  /** Whose: only Admin → Invites needs it (an affiliate only ever gets their own). */
  affiliateId: ID;
  /** The step, in counted players (25, 50, 75). */
  tier: number;
  /** The piece's id (src/features/invite/affiliate.ts, REWARD_ITEMS): 'cap', 'hoodie'…, or 'cash' (the step's cash instead). */
  item: string;
  /** 'cream' or 'green'; none for cash. */
  colour: string | null;
  /** 'XS'…'XXL', or 'one-size' for the cap; none for cash. */
  size: string | null;
  pickedAt: string;
  /** Set once sent: then it can no longer be changed. */
  sentAt?: string;
}

/** What the pick sheet saves. */
export type RewardPickInput = Pick<RewardPick, 'tier' | 'item' | 'colour' | 'size'>;

/**
 * An affiliate's own numbers (migration 147, my_affiliate_stats): the paid
 * invite partners named in the server's 'affiliates' list. The same counts
 * Admin → Invites shows for them. Only ever the signed-in person's own.
 */
/**
 * "Who did you bring?" (migration 263): someone who joined in the last 3 days an affiliate can say they brought.
 * `status`: how the affiliate's claim on them stands; none yet when absent. 'accepted' also when they are already theirs.
 */
export interface ReferralCandidate {
  id: ID;
  handle: string;
  name?: string;
  avatarUrl?: string;
  joinedAt: string;
  status?: 'pending' | 'accepted' | 'declined' | 'closed';
}
export type ReferralClaimResult = 'ok' | 'already' | 'declined' | 'gone' | 'limit' | 'not-affiliate' | 'offline';
export type ReferralAnswerResult = 'accepted' | 'declined' | 'already' | 'gone' | 'offline';
/** For admins (migration 263): one affiliate's claims, and whether 5 "no"s flagged them. */
export interface AdminReferralRow {
  id: ID;
  handle: string;
  name?: string;
  avatarUrl?: string;
  claims: number;
  accepted: number;
  declined: number;
  pending: number;
  flaggedAt?: string;
  /** The @handles of the latest people who said no, newest first. */
  saidNo: string[];
}

export interface AffiliateStats {
  /** Joined through their link or code (not deleted, not suspended). */
  invited: number;
  /** Counted: real players, at their rate each (migration 80's rule). */
  qualified: number;
  /** Players paid for so far, and what that came to. */
  paid: number;
  paidCents: number;
  /** Counted but not paid yet. */
  owed: number;
  owedCents: number;
  /** Paid plus owed: everything they have made. */
  earnedCents: number;
  /** What one player is worth to them, in cents: 100, or their own rate (migration 249; Anthony's is 125). */
  rateCents: number;
  lastPaidAt?: string;
  /**
   * Their short code, when the owner gave them one (migration 157): typed at
   * "Invited by?" or carried as courtsidebase.com/?ref=<code>, it credits them
   * exactly as their @handle does. Absent: their code is their @handle.
   */
  code?: string;
  /** Downloads from their link (migration 242). Absent before it runs. */
  link?: LinkDownloads;
}

/**
 * Downloads from an affiliate's link (migration 242, link_download_counts;
 * owner, Dec 17: "downloaded with your code but didnt credit you. ythose
 * could be 50c per" — "worth .5 of a person"). Apple's count of first-time
 * App Store downloads through their link (ct=ref-<handle or code>) since the
 * links went straight to the App Store, a day or two late and only once a
 * row has 5 or more people. The money and players fields above stay the
 * players' own; these are the downloads' (the page adds them up).
 */
export interface LinkDownloads {
  /** First-time downloads Apple counted through their link. 0 until Apple's numbers arrive. */
  downloads: number;
  /** Of those, how many used their code: players credited to them since, never more than `downloads`. */
  usedCode: number;
  /** Didn't use their code: downloads − credited sign-ups, never below 0. */
  uncredited: number;
  /**
   * Of those, how many count (50¢ each, half a player on the ladder): at most
   * `capPerPlayer` for each real player of theirs who joined since (owner,
   * Dec 17: "yes add the cap").
   */
  counted: number;
  /** Real ($1) players of theirs who joined since the links changed, and the cap they make (capPerPlayer each). */
  realPlayers: number;
  cap: number;
  /** The cap's number (3), as the server sets it. */
  capPerPlayer: number;
  /** Downloads paid for so far, and what that came to. */
  paid: number;
  paidCents: number;
  /** Counted but not paid yet. */
  owed: number;
  owedCents: number;
  /** What one is worth, in cents (50). */
  rateCents: number;
  lastPaidAt?: string;
}

/** A CourtSide player found in your phone's contacts (migration 88). `phone`/`email` is the contact detail that matched, as you sent it. */
export interface ContactMatch {
  id: ID;
  handle: string;
  name?: string;
  avatarUrl?: string;
  phone?: string;
  email?: string;
}

/**
 * "How did you find CourtSide?" (Oct 18, migration 166): the one optional
 * answer at setup. Kept privately on the server; only counts are shown.
 */
export type FoundVia = 'instagram' | 'tiktok' | 'facebook' | 'friend' | 'app_store' | 'other';

/**
 * One piece in the Shop (Dec 17, owner: "Can we make a merch section in our store" … "Do A for now"): a thing in one
 * colour, made to order by the print partner (Printful), whose own checkout opens over the app at `buyUrl`. The list
 * is the server's (the merch_items table, migration 243: one row each), so pieces, prices and links change without an
 * app update. The same piece in another colour is another item with the same `name`; its page offers both.
 */
export interface MerchItem {
  id: string;
  /** "Hoodie", "Cap". Items with the same name are one piece in different colours. */
  name: string;
  /** "Cream", "Green". */
  colour: string;
  /** US dollars, as 67 or 54.99. Absent only on a piece that is coming soon. */
  price?: number;
  /** An https picture of the piece; without one (or while it fails to load) a tinted court card stands in. */
  imageUrl?: string;
  /**
   * All its pictures, in the print partner's order (front, back, then the sides), swiped through on its page (Dec 19,
   * owner: "Should be able to see front of sweatshirt design": the hoodie's main picture is its back print). Absent,
   * and its page shows `imageUrl` alone.
   */
  images?: string[];
  /** The print partner's https checkout page for exactly this piece and colour. Absent only on a piece that is coming soon. */
  buyUrl?: string;
  /** Shown, but not for sale yet: "Coming soon" in place of the price and no Buy. */
  soon?: boolean;
  /** The sizes it can be ordered in with an affiliate's code (migration 282). Absent: no code on this piece. */
  sizes?: string[];
}

/** Codes in the Shop (migration 282), as the server says for me: off, or what a code takes off and what shipping costs then. */
export type ShopDeal = { on: false } | { on: true; discountPercent: number; shippingCents: number };

/** An affiliate's code that works for me: whose it is and what it takes off. */
export interface ShopCode {
  code: string;
  name: string;
  discountPercent: number;
}

/** An affiliate's own sales in the Shop (migration 282, my_shop_sales). Never who bought. */
export interface ShopSales {
  on: boolean;
  sold: number;
  earnedCents: number;
  paidCents: number;
  owedCents: number;
  lastPaidAt?: string;
  discountPercent?: number;
  cutPercent?: number;
  /** On top of the percentage, for each piece. */
  cutFixedCents?: number;
}

/** Admin: the switch and the amounts for codes in the Shop. The amounts are null until the owner sets them. */
export interface ShopSettings {
  who: 'off' | 'admins' | 'everyone';
  discountPercent: number | null;
  cutPercent: number | null;
  /** Dollars on top of the percentage, for each piece sold. */
  cutFixedCents: number;
  shippingCents: number | null;
}

/** Admin: one paid Shop order. The address is not here: it is on the payment in Stripe. */
export interface ShopOrder {
  id: ID;
  item: string;
  colour: string;
  size: string;
  code: string;
  listCents: number;
  priceCents: number;
  shippingCents: number;
  totalCents?: number;
  cutCents: number;
  /** False: paid with Stripe's pretend money while trying it out. */
  live: boolean;
  paymentIntent?: string;
  paidAt: string;
  /** Ordered at Printful by hand. */
  placedAt?: string;
  /** Given back so far; refundedAt once that covers the piece. */
  refundedCents?: number;
  refundedAt?: string;
  disputedAt?: string;
  buyer?: string;
  affiliate?: string;
}

export interface ShopAdmin {
  settings: ShopSettings;
  orders: ShopOrder[];
  affiliates: { id: ID; handle: string; name: string; sold: number; earnedCents: number; paidCents: number; owedCents: number; /** Paid out more than they have earned (a refund after a payout): comes off what they make next. */ overCents?: number }[];
}

/** Admin: is Stripe ready to take Shop money? `live` is real money; `webhook`, its messages reach us. */
export interface ShopPayments {
  stripe: boolean;
  live: boolean;
  webhook: boolean;
}

/** The point of a photo to keep in sight when it is cut to a tall shape: 0 to 1 from its top left. */
export interface PhotoFocus { x: number; y: number }

/** One photo of a player's own photo bank (migration 312). Everyone who can see their posts sees it, unless they switched their bank off. */
export interface BankPhoto {
  id: ID;
  /** Where it is kept on the private shelf; in the demo, the picture itself. */
  path: string;
  width: number;
  height: number;
  focus: PhotoFocus;
  /** Their half of a head to head: shown to people they have a confirmed match with even when the bank is off. One at most. */
  match: boolean;
  /** Taken out of everyone else's sight by an admin. */
  hidden?: boolean;
}
