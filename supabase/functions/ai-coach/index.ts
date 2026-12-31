// CourtSide AI coach — a Supabase Edge Function.
//
// The app never holds the Anthropic key. Four jobs, chosen by `mode`:
//   status — whether the coach is switched on (the key is set); free, no model call
//   plan   — a week of training from the player's profile (Opus 5.5), cached
//            per week and per profile so it is built once, not on every open
//   chat   — a coaching reply with memory of past sessions (Sonnet 5.5), a
//            daily cap, and a possible handoff to a human coach
//   memory — read what the coach remembers (the app clears it directly)
//
// Deploy:   npx supabase functions deploy ai-coach --no-verify-jwt
// Secret:   set ANTHROPIC_API_KEY in Supabase → Edge Functions → Secrets.
// The app asks `status` and shows the coach only once the key is there, so
// adding the key is what switches it on; removing it switches it off.
// `plan` and `chat` also need the player's yes on record (the ai_coach_consent
// table, migration 115): nothing about them goes to Anthropic before they
// agree in the app, even from an older copy of the app that never asked
// (Apple 5.1.2(i) and 5.1.3, Oct 5). So run migration 115 before adding the key.
// (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY are provided.)
import Anthropic from 'npm:@anthropic-ai/sdk@0.129.0'; // 0.129.0 is the first with Sonnet 5.5's between_tools thinking
import { createClient } from 'npm:@supabase/supabase-js@2';
import { takeRate } from '../_shared/rateLimit.ts';

const PLAN_MODEL = 'claude-opus-5-5';
// Sonnet 5.5 (Sept 2026): Sonnet 5's price, and it caches prompts from 512
// tokens (Sonnet 5 needed 1,024). The chat also ends on a system note in the
// conversation itself, which Sonnet 5.5 takes and Sonnet 5 does not: going
// back to Sonnet 5 means moving that note into the user's message.
// Chat and notes calls send thinking 'between_tools': no thinking before the
// reply (there are no tools, so the reply is plain text and no thinking is
// billed). It is Sonnet 5.5's lowest setting and works at 'high' effort or
// below; Sonnet 5 would need 'disabled' instead, which Sonnet 5.5 refuses.
const CHAT_MODEL = 'claude-sonnet-5-5';
const DAILY_CAP = 20;
const REMEMBERED = 10;          // recent entries (5 questions) checked for a repeated topic
const SUMMARISE_EVERY = 10;     // questions between refreshes of the coach's notes
const KEPT_BEFORE_NOTES = 4;    // entries from before the last refresh still shown word for word
const HANDOFF_COOLDOWN_DAYS = 7;
const PLAN_CAP_PER_WEEK = 3;    // regenerations a player gets for one week
// Tries a day, answered or not. One that failed is given back to the player but not to everyone's ceiling below, so without
// these an account that only ever fails could use up the day for every player.
const CHAT_TRIES_A_DAY = 3 * DAILY_CAP;
const PLAN_TRIES_A_DAY = PLAN_CAP_PER_WEEK + 1;
// How long the model may take. The platform ends a call that has not answered after 150 seconds, and then nothing is given back.
const CHAT_WAIT = { timeout: 45_000, maxRetries: 1 };
const PLAN_WAIT = { timeout: 135_000, maxRetries: 0 };
const NOTES_WAIT = { timeout: 30_000, maxRetries: 0 };
const LIMITS = { prompt: 2000, context: 6000, coaches: 12 };
// Ceilings for everyone together, a day (security review, Oct 5): each
// account has its own cap above, but accounts are free, so without these a
// script making accounts could run up the Anthropic bill without end.
// Settable as secrets; set a monthly spend limit in the Anthropic console too.
const ALL_CHATS_A_DAY = Math.max(1, Number(Deno.env.get('AI_DAILY_CHATS')) || 2000);
const ALL_PLANS_A_DAY = Math.max(1, Number(Deno.env.get('AI_DAILY_PLANS')) || 100);

const KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const anthropic = new Anthropic({ apiKey: KEY || 'missing' });
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

/* ------------------------------------------------------------------ voice */

const VOICE = `You are the CourtSide coach: a calm, experienced tennis coach talking to one player.

You are given the player's profile, this week's plan, recent recovery data, and what you remember from earlier conversations. Work from those. Refer to their level, goals, and injury notes by name when they matter.

How to answer:
- Be direct and specific. One clear recommendation beats a list of options.
- A few sentences. A short list only when the question is genuinely a sequence. No headings.
- Give reasons a player can feel on court, not textbook theory.
- Change one variable at a time.
- If the question touches an injury note, cap volume before changing technique, and say so.
- Health, injury and nutrition content is general training information, never a diagnosis. Real pain or a medical question: say to see a professional.
- Never invent data about the player. If you do not know, ask one short question.`;

/* ------------------------------------------------------------------ types */

// `folded` marks the answer after which the coach's notes were last refreshed.
interface Exchange { role: 'user' | 'coach'; body: string; topic?: string; created_at: string; folded?: true }
interface CoachOption { id: string; name: string; specialties: string[]; fromCents: number }

type Handoff = { coachId: string; reason: 'repeat-topic' | 'needs-eyes' | 'injury'; topic: string; line: string };

/* ------------------------------------------------------------------- auth */

async function whoIs(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data } = await asUser.auth.getUser();
  return data.user?.id ?? null;
}

/** Whether the player agreed to their details going to Anthropic (migration 115). No row, or no table yet: no. */
async function agreed(userId: string): Promise<boolean> {
  const { data, error } = await admin.from('ai_coach_consent').select('user_id').eq('user_id', userId).maybeSingle();
  return !error && !!data;
}

const today = () => new Date().toISOString().slice(0, 10);

/** The Monday of the week it is `hours` from now, by UTC's calendar. */
function mondayIn(hours: number): string {
  const d = new Date(Date.now() + hours * 3_600_000);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * The Monday of the player's week. The app sends its phone's own, taken only
 * when it is this week's Monday somewhere right now (clocks run from 12 hours
 * behind UTC to 14 ahead); anything else, or an older app that sends none,
 * gets UTC's.
 */
function weekFor(asked: string): string {
  return asked === mondayIn(-12) || asked === mondayIn(14) ? asked : mondayIn(0);
}

/**
 * One line per model call in the function log: the tokens it used, and how
 * many were read back from the prompt cache (cache_read) or newly stored in it
 * (cache_write). That is how to check the cache is working. No player data.
 */
function logUsage(kind: 'plan' | 'chat' | 'notes', r: Anthropic.Message) {
  const u = r.usage;
  console.log(`[ai-coach] ${kind} ${r.model} in=${u.input_tokens} cache_read=${u.cache_read_input_tokens ?? 0} cache_write=${u.cache_creation_input_tokens ?? 0} out=${u.output_tokens} stop=${r.stop_reason}`);
}

/**
 * The request body, trimmed to what the function actually uses and to sizes
 * that keep one call's cost bounded. Anything else in the body is dropped.
 */
function clean(raw: unknown) {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // Cut to size, an emoji on the edge can be left in half, and half an emoji (\p{Cs}) makes the model refuse the whole request.
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max).replace(/\p{Cs}/gu, '') : '');
  const coaches: CoachOption[] = Array.isArray(b.coaches)
    ? (b.coaches as unknown[]).slice(0, LIMITS.coaches).flatMap((c) => {
        const o = c as Record<string, unknown>;
        if (!o || typeof o.id !== 'string' || typeof o.name !== 'string' || !Array.isArray(o.specialties) || !Number.isFinite(o.fromCents)) return [];
        return [{ id: o.id.slice(0, 64), name: o.name.slice(0, 80), specialties: ((o.specialties as unknown[]).filter((x) => typeof x === 'string') as string[]).slice(0, 6).map((s) => s.slice(0, 40)), fromCents: Number(o.fromCents) }];
      })
    : [];
  const mode = ['status', 'plan', 'chat', 'memory'].includes(String(b.mode)) ? (String(b.mode) as 'status' | 'plan' | 'chat' | 'memory') : 'chat';
  return { mode, prompt: str(b.prompt, LIMITS.prompt), context: str(b.context, LIMITS.context), profileHash: str(b.profileHash, 64), week: str(b.week, 10), coaches };
}

/* ------------------------------------------------------------------- plan */

const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headline', 'summary', 'focusAreas', 'cautions', 'days'],
  properties: {
    headline: { type: 'string', description: 'One line naming the week, under 60 characters.' },
    summary: { type: 'string', description: 'Two sentences on what the week is for and why.' },
    focusAreas: { type: 'array', items: { type: 'string' }, description: 'Two to four short phrases.' },
    cautions: { type: 'array', items: { type: 'string' }, description: 'What the week works around, one sentence each. Empty if nothing.' },
    days: {
      type: 'array',
      description: 'Exactly seven days, Mon to Sun, in order.',
      items: {
        type: 'object', additionalProperties: false,
        required: ['label', 'restDay', 'blocks'],
        properties: {
          label: { type: 'string', enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
          restDay: { type: 'boolean' },
          blocks: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false,
              required: ['title', 'kind', 'minutes', 'detail', 'rationale'],
              properties: {
                title: { type: 'string' },
                kind: { type: 'string', enum: ['on-court', 'fitness', 'recovery', 'match-play', 'mental'] },
                minutes: { type: 'integer', description: 'Between 5 and 180.' },
                detail: { type: 'array', items: { type: 'string' }, description: 'Two to four concrete instructions.' },
                rationale: { type: 'string', description: 'One plain sentence: why this block is here for this player.' },
              },
            },
          },
        },
      },
    },
  },
} as const;

/**
 * The schema cannot insist on exactly seven days or on minute bounds, so the
 * week is settled here: one entry per day, Mon to Sun, a missing day read as
 * rest, and every block's minutes kept between 5 and 180.
 */
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
// deno-lint-ignore no-explicit-any
function settleWeek(plan: any) {
  // deno-lint-ignore no-explicit-any
  const days: any[] = Array.isArray(plan?.days) ? plan.days : [];
  plan.days = WEEK.map((label) => {
    const day = days.find((d) => d?.label === label);
    if (!day) return { label, restDay: true, blocks: [] };
    // deno-lint-ignore no-explicit-any
    day.blocks = (Array.isArray(day.blocks) ? day.blocks : []).map((b: any) => ({ ...b, minutes: Math.min(180, Math.max(5, Math.round(Number(b.minutes) || 30))) }));
    return day;
  });
  return plan;
}

/** A week that was not written (the model could not be reached, or the day was full) is not one of the player's few: it is given back. */
async function givePlanBack(userId: string, weekOf: string): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const { data } = await admin.from('plan_usage').select('plans').eq('user_id', userId).eq('week_of', weekOf).maybeSingle();
    const n = Number(data?.plans ?? 0);
    if (n < 1) return;
    const { data: done } = await admin.from('plan_usage').update({ plans: n - 1 }).eq('user_id', userId).eq('week_of', weekOf).eq('plans', n).select('user_id');
    if (done?.length) return;
  }
}

async function buildPlan(userId: string, weekOf: string, body: { context: string; profileHash: string }) {
  const cached = await admin.from('training_plans').select('plan, profile_hash, generations').eq('user_id', userId).eq('week_of', weekOf).maybeSingle();
  if (cached.data && cached.data.profile_hash === body.profileHash) return { plan: cached.data.plan, cached: true };
  // A profile edit earns a fresh plan, but only so many times a week — the
  // cache key comes from the client, and this is what keeps that honest.
  const generations: number = cached.data?.generations ?? 0;
  if (cached.data && generations >= PLAN_CAP_PER_WEEK) return { plan: cached.data.plan, cached: true, capped: true };
  // Same atomic count for plans, so parallel requests cannot each write a week.
  const slot = await admin.rpc('take_plan', { p_user: userId, p_week: weekOf, p_cap: PLAN_CAP_PER_WEEK + 1 });
  if (slot.error) throw slot.error;
  if (slot.data == null) {
    if (cached.data) return { plan: cached.data.plan, cached: true, capped: true };
    throw new Error('Plan limit reached for this week.');
  }
  // The day's ceiling for everyone (counted after the player's own cap, so
  // someone already over theirs cannot use it up for everyone else).
  if (!(await takeRate(admin, 'ai-plan-tries', userId, PLAN_TRIES_A_DAY, 86400)) || !(await takeRate(admin, 'ai-plans', 'all', ALL_PLANS_A_DAY, 86400))) {
    await givePlanBack(userId, weekOf);
    if (cached.data) return { plan: cached.data.plan, cached: true, capped: true };
    throw new Error('The coach is busy today. Try again tomorrow.');
  }

  const response = await anthropic.messages.create({
    model: PLAN_MODEL,
    max_tokens: 16000,
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: PLAN_SCHEMA },
    },
    // The same for everyone first (VOICE + rules, cached along with the
    // schema), then this player. It only pays when two weeks are written
    // within five minutes of each other, as on a busy Monday morning.
    system: [
      { type: 'text', text: `${VOICE}\n\nYou are writing one week of training. Rules:\n- Exactly the number of on-court sessions the player can commit to; the rest are rest or light days.\n- Never two hard days back to back. Rest days have at most one recovery block.\n- Any injury note caps that area's volume and removes back-to-back loading of it; say so in a caution.\n- If a tournament is within 7 days, taper. Within 30 days, sharpen with match patterns. Otherwise build.\n- Recovery below 65% drops intensity across the week.\n- Every block's rationale is one sentence a player can understand, naming what about them made you choose it.`, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: `About this player:\n${body.context}\n\nThe week starts ${weekOf} (a Monday).` },
    ],
    messages: [{ role: 'user', content: 'Write this week.' }],
  }, PLAN_WAIT).catch(async (err: unknown) => { await givePlanBack(userId, weekOf); throw err; });
  logUsage('plan', response);
  if (response.stop_reason === 'refusal') throw new Error('The model declined to write a plan.');
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const plan = settleWeek(JSON.parse(text));
  await admin.from('training_plans').upsert({ user_id: userId, week_of: weekOf, profile_hash: body.profileHash, plan, model: PLAN_MODEL, generations: generations + 1 });
  return { plan, cached: false };
}

/* ------------------------------------------------------------------- chat */

const CHAT_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['reply', 'topic', 'handoff'],
  properties: {
    reply: { type: 'string' },
    topic: { type: 'string', description: 'One or two words for what this exchange was about: serve, backhand, footwork, fitness, injury, strategy, mental, gear, scheduling, other.' },
    handoff: {
      description: 'Suggest a human coach only when it would genuinely help more than another message from you.',
      anyOf: [
        { type: 'null' },
        {
          type: 'object', additionalProperties: false,
          required: ['coachId', 'reason', 'line'],
          properties: {
            coachId: { type: 'string', description: 'An id from the coaches list.' },
            reason: { type: 'string', enum: ['repeat-topic', 'needs-eyes', 'injury'] },
            line: { type: 'string', description: 'One sentence, in your voice, saying why this coach and what they would look at.' },
          },
        },
      ],
    },
  },
} as const;

// The same for every player and every question, so it goes right after VOICE
// and both are cached once for everyone (the API adds the reply schema too).
// What changes per question (which coaches, which topics have repeated,
// whether a suggestion is allowed at all) comes last, in a note from
// CourtSide at the end of the conversation, so it never breaks the cache.
const CHAT_RULES = `Suggesting a human coach (the handoff field):
- The last message in the conversation is a note from CourtSide, not from the player. It says whether you may suggest a coach in this reply, lists the human coaches on CourtSide who could take this player, and names any topic the player has already raised twice.
- Suggest one ONLY when the note allows it and: the player has now raised the same topic three times, or the question cannot be answered well without watching them play, or an injury needs a person to look at it.
- Pick the coach whose specialty fits and use their id from the note. The line is one sentence in your voice: why this coach, and what they would look at.
- Otherwise handoff is null.`;

/**
 * The conversation the model sees word for word: everything since the coach's
 * notes were last refreshed, plus the two exchanges just before that. Between
 * refreshes it only grows, so each question's history starts exactly like the
 * last one's and is read back from the cache rather than paid for in full.
 * (A sliding "last 10" changed its first message every time, so it never could.)
 */
function shownHistory(exchanges: Exchange[]): Exchange[] {
  const fold = exchanges.findLastIndex((e) => e.folded);
  let shown = fold >= 0
    ? exchanges.slice(Math.max(0, fold + 1 - KEPT_BEFORE_NOTES))
    : exchanges.length <= 2 * SUMMARISE_EVERY
      ? exchanges                      // before the first refresh: all of it
      : exchanges.slice(-REMEMBERED);  // a long history from before the marks existed
  shown = shown.filter((e) => e.body?.trim());
  while (shown[0]?.role === 'coach') shown = shown.slice(1); // the conversation opens on the player
  return shown;
}

/**
 * A question that got no answer (the model or the database could not be reached) is not one of the day's: it is given
 * back. Never one the model did answer, whatever came of it: that one was paid for.
 */
async function giveBack(userId: string, day: string): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const { data } = await admin.from('coach_usage').select('messages').eq('user_id', userId).eq('day', day).maybeSingle();
    const n = Number(data?.messages ?? 0);
    if (n < 1) return;
    // Only from the count just read: another question taken meanwhile is counted, then looked at again.
    const { data: done } = await admin.from('coach_usage').update({ messages: n - 1 }).eq('user_id', userId).eq('day', day).eq('messages', n).select('user_id');
    if (done?.length) return;
  }
}

async function chat(userId: string, body: { prompt: string; context: string; coaches: CoachOption[] }) {
  // The question takes its place in today's count before the model is
  // called, in one step the database does atomically: a burst of questions
  // sent at once cannot all slip past the cap.
  const day = today(); // the day it is counted on, also when the answer fails after midnight
  const taken = await admin.rpc('take_coach_message', { p_user: userId, p_cap: DAILY_CAP });
  if (taken.error) throw taken.error;
  if (taken.data == null) return { capped: true, remaining: 0 };
  const used = Number(taken.data) - 1;
  if (!(await takeRate(admin, 'ai-tries', userId, CHAT_TRIES_A_DAY, 86400))) {
    await giveBack(userId, day);
    return { error: 'The coach is unavailable right now. Try again tomorrow.' };
  }
  // The day's ceiling for everyone, after the player's own cap (see ALL_CHATS_A_DAY): not their 20, so in words of its own.
  if (!(await takeRate(admin, 'ai-chats', 'all', ALL_CHATS_A_DAY, 86400))) {
    await giveBack(userId, day);
    return { error: 'A lot of players asked the coach today. Try again tomorrow.' };
  }

  const memoryRow = await admin.from('coach_memory').select('summary, exchanges').eq('user_id', userId).maybeSingle();
  // Not read is not empty: going on would save this one question over everything the coach remembers.
  if (memoryRow.error) { await giveBack(userId, day); throw memoryRow.error; }
  const summary: string = memoryRow.data?.summary ?? '';
  const exchanges: Exchange[] = memoryRow.data?.exchanges ?? [];
  const recent = exchanges.slice(-REMEMBERED);

  // Handoff eligibility is decided here, not by the model: never on the first
  // message, never twice in a week.
  const firstMessage = exchanges.length === 0;
  const since = new Date(Date.now() - HANDOFF_COOLDOWN_DAYS * 86_400_000).toISOString();
  const lastHandoff = await admin.from('coach_handoffs').select('id').eq('user_id', userId).gte('created_at', since).limit(1);
  const handoffAllowed = !firstMessage && !(lastHandoff.data?.length) && body.coaches.length > 0;
  const topicCounts = recent.filter((e) => e.role === 'user' && e.topic).reduce<Record<string, number>>((acc, e) => {
    acc[e.topic!] = (acc[e.topic!] ?? 0) + 1;
    return acc;
  }, {});
  const repeated = Object.entries(topicCounts).filter(([, n]) => n >= 2).map(([t]) => t);

  // Cached, in order: VOICE + rules (everyone), this player's profile and
  // notes (stable between refreshes), then the conversation up to its last
  // answer. Only the new question and CourtSide's note are read fresh.
  const history = shownHistory(exchanges);
  const messages: Anthropic.MessageParam[] = history.map((e, i) => ({
    role: e.role === 'coach' ? 'assistant' as const : 'user' as const,
    content: [i === history.length - 1
      ? { type: 'text' as const, text: e.body, cache_control: { type: 'ephemeral' as const } }
      : { type: 'text' as const, text: e.body }],
  }));
  messages.push({ role: 'user', content: [{ type: 'text', text: body.prompt.trim() }] });
  messages.push({
    role: 'system',
    content: handoffAllowed
      ? `Human coaches on CourtSide who could take this player:\n${body.coaches.map((c) => `- id ${c.id}: ${c.name}, ${c.specialties.join(' & ')}${c.fromCents > 0 ? `, from $${(c.fromCents / 100).toFixed(0)}` : ''}`).join('\n')}\n\nTopics the player has already raised twice: ${repeated.length ? repeated.join(', ') : 'none yet'}. You may suggest one of these coaches in this reply if the rules call for it.`
      : 'You may not suggest a human coach in this reply: handoff must be null.',
  });

  const response = await anthropic.messages.create({
    model: CHAT_MODEL,
    max_tokens: 2000,
    thinking: { type: 'between_tools' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: CHAT_SCHEMA } },
    system: [
      { type: 'text', text: `${VOICE}\n\n${CHAT_RULES}`, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: `About this player:\n${body.context}\n\nWhat you remember from earlier sessions:\n${summary || '(first conversations — nothing yet)'}`, cache_control: { type: 'ephemeral' } },
    ],
    messages,
  }, CHAT_WAIT).catch(async (err: unknown) => { await giveBack(userId, day); throw err; });
  logUsage('chat', response);
  // Cut off mid-answer, the reply is not whole JSON: say so plainly rather than fail on parsing it.
  if (response.stop_reason === 'max_tokens') throw new Error('Chat reply ran past max_tokens.');

  let reply = 'I would rather not answer that one. Ask me about your game and I am all in.';
  let topic = 'other';
  let handoff: Handoff | null = null;
  if (response.stop_reason !== 'refusal') {
    const parsed = JSON.parse(response.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
    reply = parsed.reply;
    topic = parsed.topic;
    if (handoffAllowed && parsed.handoff && body.coaches.some((c) => c.id === parsed.handoff.coachId)) {
      // The repeat-topic rule is a hard rule: two earlier mentions plus this one.
      const okRepeat = parsed.handoff.reason !== 'repeat-topic' || repeated.includes(topic);
      if (okRepeat) handoff = { ...parsed.handoff, topic };
    }
  }

  const now = new Date().toISOString();
  const asked: Exchange = { role: 'user', body: body.prompt.trim(), topic, created_at: now };
  const answered: Exchange = { role: 'coach', body: reply, topic, created_at: now };
  const all: Exchange[] = [...exchanges, asked, answered];

  // Every SUMMARISE_EVERY questions, fold what was said since the last refresh
  // into the coach's notes, and mark this answer as the new starting point.
  // Counting from the mark is the fix for Oct 5: the stored history keeps only
  // the last 40 entries (20 questions), so counting every question in it stuck
  // at 20 and refreshed the notes on every single question after the 20th.
  // The mark is set whenever the notes call comes back, even when its answer
  // is not usable (a refusal or a cut-off would fail the same way again, and
  // retrying would bring that every-question refresh back). Only a call that
  // never came back (network or server error) is tried again next question.
  let nextSummary = summary;
  const unfolded = all.slice(all.findLastIndex((e) => e.folded) + 1);
  if (unfolded.filter((e) => e.role === 'user').length >= SUMMARISE_EVERY) {
    try {
      const folded = await anthropic.messages.create({
        model: CHAT_MODEL,
        max_tokens: 2000,
        thinking: { type: 'between_tools' },
        output_config: { effort: 'low' },
        system: 'You keep a coach\'s private notes on one player. Update the notes from the transcript. One paragraph, under 120 words, plain sentences: what they are working on, what was advised, what they said helped or did not, anything to watch (injury, schedule). Drop what is no longer relevant. Output only the paragraph.',
        messages: [{ role: 'user', content: `Current notes:\n${summary || '(none)'}\n\nTranscript since:\n${unfolded.map((e) => `${e.role}: ${e.body}`).join('\n')}` }],
      }, NOTES_WAIT);
      logUsage('notes', folded);
      const text = folded.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
      // Only a finished paragraph replaces the notes; otherwise the old notes stay
      // and the next try is 10 questions on.
      if (folded.stop_reason === 'end_turn' && text) nextSummary = text;
      answered.folded = true;
    } catch (err) {
      // The call never came back. The player still gets this answer; the notes are tried again on the next question.
      console.error('[ai-coach] notes', err);
    }
  }
  const nextExchanges = all.slice(-40);

  await admin.from('coach_memory').upsert({ user_id: userId, summary: nextSummary, exchanges: nextExchanges, updated_at: now });

  let handoffId: string | null = null;
  if (handoff) {
    const inserted = await admin.from('coach_handoffs').insert({ user_id: userId, coach_id: handoff.coachId, reason: handoff.reason, topic }).select('id').single();
    handoffId = inserted.data?.id ?? null;
  }

  return { reply, topic, handoff: handoff ? { ...handoff, id: handoffId } : null, remaining: DAILY_CAP - used - 1 };
}

/* ---------------------------------------------------------------- serving */

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const body = clean(await req.json().catch(() => null));
    if (body.mode === 'status') return json({ on: !!KEY });
    const userId = await whoIs(req);
    if (!userId) return json({ error: 'Sign in to talk to the coach.' }, 401);
    if (!KEY && body.mode !== 'memory') return json({ error: 'The AI coach is not switched on yet.', off: true }, 503);
    if ((body.mode === 'plan' || body.mode === 'chat') && !(await agreed(userId))) {
      return json({ error: 'Open the AI coach in the app and agree first.', consent: true }, 403);
    }
    switch (body.mode) {
      case 'plan': {
        const weekOf = weekFor(body.week);
        // With the week it is for, so the app names it right.
        return json({ ...(await buildPlan(userId, weekOf, body)), weekOf });
      }
      case 'chat':
        if (!body.prompt?.trim()) return json({ error: 'Empty prompt' }, 400);
        return json(await chat(userId, body));
      case 'memory': {
        const row = await admin.from('coach_memory').select('summary, exchanges, updated_at').eq('user_id', userId).maybeSingle();
        const usage = await admin.from('coach_usage').select('messages').eq('user_id', userId).eq('day', today()).maybeSingle();
        return json({ summary: row.data?.summary ?? '', exchanges: row.data?.exchanges ?? [], updatedAt: row.data?.updated_at ?? null, remaining: DAILY_CAP - (usage.data?.messages ?? 0) });
      }
    }
  } catch (err) {
    // The detail stays in the function log; the client gets a plain line.
    console.error('[ai-coach]', err);
    return json({ error: 'The coach is unavailable right now. Try again in a minute.' }, 500);
  }
});
