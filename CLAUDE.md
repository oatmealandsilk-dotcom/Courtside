# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Who you are talking to

The person working on this project has **no coding or computer-science
background**. Assume zero familiarity with programming, databases, servers,
or developer tooling. They are the product owner, not an engineer.

## How to explain things

- **Define every technical term the first time it comes up**, in plain English,
  including ones that feel too basic to bother with: API, SQL, schema, RLS,
  repo, commit, branch, push, environment variable, key, endpoint, migration,
  dependency, package, build, deploy, cache, state.
- **A concrete comparison beats a precise definition.** "A table is a
  spreadsheet tab" lands; "a relation with typed columns" does not.
- **Say what a step is for before saying how to do it.** They should understand
  why they are clicking something.
- **Give exact clicks and exact paste targets.** "Open Settings → API and copy
  the Project URL" beats "grab your credentials".
- **Do not hand over a snippet and assume it lands correctly.** Either make the
  edit yourself, or give the whole file and say exactly where it goes.
- **Flag anything irreversible, public, or billable before it happens.**
- Brevity is fine. Brevity by omitting the explanation is not.

## Division of labour

Claude writes the code and makes the edits. The user does only what Claude
cannot: creating accounts, typing passwords and keys, and approving anything
that publishes publicly or costs money.

## The project

CourtSide — a tennis social app: reels-style feed, community Q&A, human and AI
coaching, direct messages. Expo + React Native + TypeScript, file-based routing
via expo-router.

## Commands

```bash
npm start            # Expo dev server; press i / a / w for iOS / Android / web
npm run web          # dev server, browser only
npm run typecheck    # tsc --noEmit — run before committing
npm run build:web    # static web export to dist/
npm run smoke        # auto-tester: demo web build, clicked through in headless Chrome
```

There are no unit tests and no linter. The safety net is `npm run typecheck`
(keep TypeScript strict-clean) plus the auto-tester, `npm run smoke`
(`scripts/smoke.mjs`): it builds the web app in demo mode (no Supabase, live
backend blocked), drives Chrome at 390px through sign-in, each tab, a post and
its comments, a chat, Settings, Share session, search and the Open to hit
sheet, fails on any page error, console error, blank screen or missing
element, and saves a screenshot per step in `smoke-screenshots/`. Both run on
every pushed branch (`.github/workflows/check.yml`). It finds buttons by their
accessibility labels and visible words, so renaming one it taps (e.g. "Clip
comments", "Go back", "Message text") needs the same change in
`scripts/smoke.mjs`; `npm run smoke -- --verbose` shows each tap.

If dependency versions complain after an upgrade, `npx expo install --fix`
aligns them to the installed Expo SDK.

`npm run phone-motion-check` (also on every pushed branch) finds an animation
calling a function that is not marked `'worklet'`: it closes the app on a phone
and works on the website, so nothing else here would show it.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`, which exports the web
build and publishes it to GitHub Pages at
https://oatmealandsilk-dotcom.github.io/Courtside/. **Pushing to `main` is a
public deploy** — flag it to the user first. The workflow sets
`EXPO_BASE_URL=/Courtside` so assets resolve under the repo subpath, and copies
`index.html` to `404.html` so deep links survive static hosting.

## The second look

A change to sign-up or sign-in, to privacy (who can see what), or to the
database must be read by one fresh Claude subagent before it is merged to
`main` or run on the live database. This is a standing request from the owner,
so start that one subagent without asking. When it applies, what to give it and
what to do with its findings are in `docs/second-look.md`.

## Architecture

Data flows one way, and every layer exists so a real backend can be dropped in
later without touching screens:

1. **`src/data/mock/*`** — in-memory seed fixtures (users, feed, discussions,
   coaches, messages, health).
2. **`src/data/api.ts`** — the fake API seam. Every read goes through here,
   behind an artificial delay so loading states are real, and returns clones so
   screens never mutate seeds. A Supabase backend is being added by replacing
   these function bodies; the signatures and return shapes must stay stable.
3. **`src/store/AppContext.tsx`** — the single state container. It loads one
   `fetchBootstrap()` payload at sign-in and holds **all** state and **every**
   write action (likes, posts, answers, messages, coach requests…). Screens
   never own domain state; they call actions from this context. Notifications
   are filed inside the same setState updaters via `withNotification`, so any
   new user-visible action should compose with it.
4. **`app/*`** — expo-router file-based routes. `(auth)/` is sign-in +
   onboarding, `(tabs)/` is the four main tabs (feed, discuss, coaches,
   profile); everything else (`messages/`, `ai-coach`, `compose`, `post/[id]`,
   …) is pushed on top.

`src/data/types.ts` is the whole domain model in one file — start there when
adding anything new, since it doubles as the future database schema.

### Platform splits

Anything with a `.web.tsx` / `.web.ts` sibling (ReelPlayback, SwipeSurface,
VerticalPager, RouteTransition, MediaPicker, shareOutside, messaging
preferences…) has genuinely different native and browser implementations.
Metro picks the `.web` file on web automatically. **A behaviour change to one
almost always needs the same change in its sibling** — check both before
calling anything done.

### The website's two files

The website's pages come in two files (`src/features/navigation/webPages.tsx`):
the first has the tabs, sign-in and the pages a shared link opens, and shows
as soon as it is in; every other page waits in a second one, fetched quietly
after that. A new page lands in the second by itself. Whatever the tabs,
sign-in or `app/_layout` import goes in the first, so keep big things out of
them: the auto-tester fails when the first download passes its limit
(`FIRST_DOWNLOAD_KB` in `scripts/smoke.mjs`). Think twice before adding an
`import()` of your own: whatever two such files share is moved back to the
front. A page can also mount later than the account now, so wait for `ready`
before an effect acts on what the page has shown.

### The website's kept copy

Someone who has been before opens the website from their own device
(`public/sw.js`, started by `src/lib/instantUpdates.web.ts`): the version from
their last visit shows at once, the newest is fetched on the side for the next
opening. So after a publish the change shows after a reload or two, not a
broken deploy. How to turn it off, and what to mind when changing it:
`docs/kept-copy.md`. Never delete `public/sw.js`. `npm run kept-copy-check`
tests it without a browser.

### Theming

`src/theme/index.ts` defines the token vocabulary (colors, spacing, radius,
typography); `src/theme/ThemeProvider.tsx` defines the palettes — light, dark,
and the four city court themes (Melbourne, Paris, London, New York — ids `ao`,
`roland-garros`, `wimbledon`, `us-open`; never show the tournament names, they
are trademarks). Every palette must supply every key of `lightColors`. Components take
colors from the theme context, never hardcoded hex values, or the slam themes
break silently.

### Other seams worth knowing

- `@/*` is a path alias for `src/*` (see tsconfig.json).
- `src/features/aiCoach/planGenerator.ts` is a deliberately deterministic,
  readable training-plan generator. It takes exactly the inputs a model would
  (profile, constraints, tournament calendar, recovery) and returns a
  structured `TrainingPlan` — swap its body for a model call, keep the shape.
  The chat side has the same seam in `askAiCoach` in `api.ts`.
- No binary assets ship with the repo: avatars are generated from initials and
  photo/video posts render as tinted court cards (`MediaPlaceholder`).
- Health/injury/nutrition content must stay generic training information, not
  medical advice.
