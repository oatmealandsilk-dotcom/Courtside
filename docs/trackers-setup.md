# Fitbit, Oura, Polar and COROS: setting them up

CourtSide can now pick up tennis sessions from Fitbit, Oura, Polar and COROS
the way it already does from WHOOP: you record tennis on your tracker, and it
shows up in CourtSide as "Tennis detected", ready to log in one tap.

Until a tracker has its keys and its switch is on, the app does not list it
at all (since Oct 4, so Apple's review sees nothing half-built). Nothing
breaks. You can set up one, two, three or all four, in any order.

COROS (added Dec 16) is different from the other three: COROS has to approve
CourtSide first (section 4), and only then does it hand over its codes.

## Words used here

- **Developer app**: a registration on the tracker company's website that says
  "CourtSide is allowed to ask people for their workouts". Like a shop applying
  for a card machine: you do it once, for the whole app, not per player.
  (For Fitbit, this is a project in Google's Cloud Console: see section 1.)
- **Client ID and client secret**: the two codes the tracker gives you when you
  register. The ID is like a username for CourtSide; the secret is like its
  password. Never post the secret anywhere public.
- **Redirect URL** (also called callback URL): the web address the tracker
  sends people back to after they say "yes, let CourtSide see my workouts".
  It has to be pasted exactly, letter for letter.
- **Scopes**: the list of things CourtSide asks to read. We ask for workouts and
  heart rate only.
- **Secrets** (in Supabase): a locked drawer on our server where these codes
  live, so they are never inside the app on anyone's phone.

## What you do, and what Claude does

You: create each developer app (it needs your login and agreeing to their
terms), then paste its two codes into Supabase. Claude: everything else, which
is running the database change (migration 69, and 234 for COROS) and switching
on the server part (the "trackers" function). Claude does those only when you
say go.

---

## 1. Fitbit (through Google)

**Why:** Fitbit belongs to Google now. Fitbit's own developer site stopped
taking new apps, and its old connection switches off for good on
**Oct 30, 2026**. The replacement is Google's **Google Health API**. (An
**API** is a door one program uses to ask another for data: this one is how
CourtSide's server asks Google for a player's Fitbit workouts.) Players sign
in with the Google account their Fitbit is on, and CourtSide only ever reads.

**Read this first: the one big unknown.** Google's own pages say it is "not
onboarding new projects at this time", with no waiting list to join. Nobody
can tell in advance whether a brand-new CourtSide project is let in, and
**every step below can work even when it isn't**: Google only says no the
first time CourtSide asks it for someone's Fitbit data. So the real yes-or-no
test is **the first time you press Connect on Fitbit in CourtSide**, after
the keys are in ("After that", below). If an earlier step already fails, stop
there and tell Claude. Nothing in these steps should cost money: if Google
asks for a card or a billing account at any point, stop and tell Claude.

### Words for this section

- **Google Cloud Console**: Google's website for developers, where an app is
  registered to use Google's services. Like the back office of a shop.
- **Project**: a folder in the Console that holds one app's settings and keys.
- **Google Auth Platform**: the part of the Console that sets up the "Sign in
  with Google" page players see: "CourtSide wants to see your workouts. Allow?"
  (Older screens call it the **OAuth consent screen**. **OAuth** is the
  standard way one app asks for another app's data without ever seeing the
  player's password.)
- **OAuth client**: CourtSide's username and password with Google: a **Client
  ID** (the username) and a **Client secret** (the password).
- **Scope**: one line in the list of what CourtSide asks to read.
- **Test users**: while CourtSide's Google setup is "in Testing", only these
  Google accounts can connect.

### Steps

1. **On your phone first** (why: Google only shares Fitbit data for a Google
   account that has a Google Health profile). Install the **Google Health**
   app from the App Store, open it, tap **Sign in with Google**, and pick the
   Google account your Fitbit is on. If it offers to move your Fitbit account
   to Google, do that. Check your Fitbit workouts show up in it. Every player
   does this once; if someone hasn't, CourtSide tells them what to do when
   they press Connect.
2. Open https://console.cloud.google.com and sign in with the Google account
   that should own CourtSide's Google setup. Accept Google Cloud's terms if it
   asks.
3. **Create the project.** Click the project picker at the top left (next to
   the Google Cloud logo; it may say **Select a project**) → **New project** →
   Project name: `CourtSide` → leave Location as it is → **Create**. When the
   bell at the top right says it's done, open the project picker again and
   click **CourtSide**, so every step below happens inside it.
4. **Switch on the Google Health API** (why: Google refuses every request from
   a project until its API is switched on). Click **☰** (top left) →
   **APIs & Services** → **Library** → type `Google Health API` in the search
   box → click the **Google Health API** result → **Enable**.
   - If it isn't found, the button is grey, or you see an error or a "request
     access" message: **stop here** and send Claude a screenshot. That is
     Google's "not onboarding new projects" block.
   - If **Enable** works, carry on, but that does not yet mean Google has let
     CourtSide in. Only the first Connect ("After that", below) tells.
5. **Start the sign-in page.** **☰** → **APIs & Services** → **OAuth consent
   screen**. This opens **Google Auth Platform**. If it says "Google Auth
   Platform not configured yet", click **Get started**, then:
   - **App information:** App name `CourtSide`; User support email: your
     email → **Next**
   - **Audience:** **External** → **Next**
   - **Contact information:** your email → **Next**
   - **Finish:** tick "I agree to the Google API Services: User Data Policy" →
     **Continue** → **Create**
6. **Branding** (left menu → **Branding**): Application home page
   `https://courtsidebase.com`; Application privacy policy link and Application
   terms of service link: CourtSide's own pages (the same ones the App Store
   listing uses). Under **Authorized domains** click **+ Add domain** →
   `courtsidebase.com` → **Save**. Leave the logo empty for now: adding one
   starts a Google review.
7. **Who may connect** (left menu → **Audience**): check that Publishing
   status says **Testing** and User type says **External**. Under
   **Test users** click **+ Add users**, type the Google email of every admin
   who will test Fitbit (yours first) → **Save**. Do **not** press
   **Publish app** (see "Limits" below).
8. **What CourtSide may read** (left menu → **Data Access**) → **Add or remove
   scopes** → type `Google Health API` in the filter box → tick exactly these
   two rows:
   - `.../auth/googlehealth.activity_and_fitness.readonly`: workouts, with
     their calories, average heart rate and time in each heart-rate zone
   - `.../auth/googlehealth.health_metrics_and_measurements.readonly`: heart
     rate, for a session's highest beat

   → **Update** → **Save**. Both end in "readonly": CourtSide can never change
   anyone's Fitbit data.
9. **CourtSide's key pair** (left menu → **Clients**) → **+ Create client** →
   Application type: **Web application** → Name: `CourtSide server` → leave
   "Authorized JavaScript origins" empty → under **Authorized redirect URIs**
   click **+ Add URI** and paste exactly
   `https://auth.courtsidebase.com/functions/v1/trackers/callback/fitbit`
   (no spaces, no slash at the end) → **Create**.
10. A box shows the **Client ID** (it ends in `.apps.googleusercontent.com`)
    and the **Client secret** (it usually starts with `GOCSPX-`). **Google
    shows the secret only once**: click **Download JSON** straight away and
    keep that file private, or keep the box open for "5. Paste the codes into
    Supabase" below. Never paste either one into chat.

**Supabase secret names:** `FITBIT_CLIENT_ID` (the Client ID) and
`FITBIT_CLIENT_SECRET` (the Client secret). The names still say Fitbit, so
the app's Fitbit button keeps working; the codes inside are Google's.

**After that: the real test.** Tell Claude "Google keys are in". When Claude
says the server part is on, open CourtSide on your phone, signed in as an
admin → **Settings** → **Health and nutrition** → on the **Fitbit** row tap
**Connect** → sign in with the Google account your Fitbit is on → **Allow**.
What CourtSide says next is Google's answer:

- **Fitbit shows as connected:** Google has let CourtSide in. Carry on below.
- **"Fitbit isn't available in CourtSide yet. Try again later."**: Google
  has not let CourtSide's project in (the "not onboarding new projects"
  block). Tell Claude. The server's log then reads
  `[trackers] fitbit identity 403 API_PRIVATE_PREVIEW_ACCESS_DENIED`, and
  there is nothing more to do until Google opens up.
- **"That Google account isn't linked to Google Health yet…"**: do step 1 on
  your phone, then tap **Connect** again.
- **"Fitbit was not connected."**: tell Claude, who reads the reason in the
  server's log.

Once it shows as connected, record one real **Tennis** workout on the Fitbit
(or Pixel Watch), let it sync in the Google Health app, and tell Claude, who
checks it arrives as tennis (Google has not written down how a Fitbit "Tennis"
workout is labelled, so one real session settles it). Only what the watch
records counts: tennis typed into the Fitbit app by hand does not come in.
A workout the watch recognised by itself comes in as "Sport" (Fitbit's
automatic recognition has no Tennis): those are offered too, for the player
to log or dismiss. On connecting, and on **Sync now**, CourtSide looks back
30 days. If a player's sessions still don't show, Claude checks the crash
reports for a "[trackers]" line, which says what Google sent instead.

### Limits until Google has checked CourtSide (read before opening Fitbit to everyone)

- **100 people, ever.** A Google setup that Google hasn't verified can be used
  by at most 100 Google accounts in total.
- **Testing** (where these steps leave you): only the test users from step 7
  can connect, and Google makes them connect again every 7 days. When that
  happens, the app turns Fitbit tennis off and offers to connect again.
- **The warning screen.** Testers see "Google hasn't verified this app". Tap
  **Advanced** → **Go to CourtSide (unsafe)**. That is Google's standard
  warning for any app it has not reviewed yet, not a sign anything is wrong.
  On the next page, leave both boxes ticked and tap **Continue**.
- **In production** (Audience → **Publish app**) ends the weekly reconnect,
  but the 100-person cap and the warning screen stay, and Google's rules say a
  public app should not use these health permissions unverified. Claude asks
  before this is ever pressed.
- **More than 100 people** needs **Google's verification**: Google's team
  checks CourtSide's privacy policy, a short demo video and a reason for each
  permission (free, takes several weeks), plus a yearly security check called
  **CASA** (Cloud Application Security Assessment), done by an outside company
  Google approves. **CASA costs money: about US$500–4,500 every year**, and
  takes 2–6 weeks. Nothing here starts without your yes.
- Fitbit's kids' watches (Fitbit Ace) do not work through Google Health.

## 2. Oura

**Why:** so Oura lets CourtSide ask Oura Ring owners for their tennis workouts.

1. Open https://cloud.ouraring.com/oauth/applications and sign in with an Oura
   account (make a free one at https://cloud.ouraring.com if you have no ring).
2. Press **New Application** and fill in:
   - **Display Name:** CourtSide
   - **Description:** Tennis app. Reads your tennis workouts so you can log them.
   - **Contact Email:** your email
   - **Website, Privacy Policy, Terms of Service:** CourtSide's own pages
   - **Redirect URIs:** paste exactly
     `https://auth.courtsidebase.com/functions/v1/trackers/callback/oura`
   - **Scopes** (if it asks): tick **workout** and **heartrate** only.
3. Save. Copy the **Client ID** and **Client Secret** it shows.

Oura may cap a brand-new app at a handful of users until it reviews it. If it
offers a "submit for review" step, that is what lifts the cap.

**Supabase secret names:** `OURA_CLIENT_ID` and `OURA_CLIENT_SECRET`.

## 3. Polar

**Why:** so Polar lets CourtSide read Polar watch exercises marked as tennis.

1. If you have no Polar account, make one at https://flow.polar.com (free).
2. Open https://admin.polaraccesslink.com and sign in with that Polar account.
3. Press **Create client** (or "Create new client") and fill in:
   - **Application name:** CourtSide
   - **Website and contact details:** CourtSide's own
   - **Authorization callback domain / Redirect URL:** paste exactly
     `https://auth.courtsidebase.com/functions/v1/trackers/callback/polar`
4. Accept Polar's terms and create it. Copy the **Client ID** and
   **Client Secret** straight away: Polar may show the secret only once.

Scope CourtSide asks for (automatic): `accesslink.read_all`.

**Supabase secret names:** `POLAR_CLIENT_ID` and `POLAR_CLIENT_SECRET`.

## 4. COROS (needs COROS's approval first)

**Why:** so COROS lets CourtSide read tennis recorded on a COROS watch (the
Tennis mode came to PACE 3, PACE Pro, NOMAD, APEX 2, APEX 2 Pro, VERTIX 2 and
VERTIX 2S in COROS's July 2025 update).

**What is different:** Fitbit, Oura and Polar let you register yourself.
COROS does not: its "Partner API" (the way other apps read COROS workouts) is
for companies it approves, and it shares its technical guide only after
approving. COROS asks for a registered company, a technical contact, a user
base, and standard security and privacy. It publishes no fees and no review
time. The plain-English steps for Robert, with an answer for every question
COROS asks, are in `~/Desktop/CourtSide-COROS-Setup.txt`.

1. Read COROS's page: https://support.coros.com/hc/en-us/articles/53181766856724-Partner-API-Access
2. Fill in COROS's application form, linked from
   https://support.coros.com/hc/en-us/articles/17085887816340-Submit-an-API-Application
3. Also email **api@coros.com** with the company details, a technical contact,
   and the redirect URL, pasted exactly:
   `https://auth.courtsidebase.com/functions/v1/trackers/callback/coros`
4. When COROS approves, it sends a **Client ID** and a **Client Secret** (it may
   call them an "application ID" and "key"), plus its API guide. Paste the two
   codes into Supabase (section 6). Send the guide to Claude.

**Supabase secret names:** `COROS_CLIENT_ID` and `COROS_CLIENT_SECRET`.
Optional, for testing on COROS's test server first: `COROS_API_HOST` =
`https://opentest.coros.com` (delete it to go live).

**Before anyone but admins sees COROS (for Claude):** COROS's guide is private
until approval, so every COROS address and field in the code comes from public
but unofficial sources. They are all in one block,
`supabase/functions/trackers/workouts.ts` → `COROS`, marked "CONFIRM against
COROS's API docs after approval": the sign-in, key, refresh and deauthorize
addresses, the scope, the workout list (`/v2/coros/sport/list`, at most 30
days an ask), the answer's shape (`result` `'0000'`), the codes that mean a
refused key, the Tennis code (`tennisSportTypes`, `tennisModes`), the time
zone unit and the field names in `CorosWorkout`. Check each against the
guide, then record one real tennis session on a COROS watch with an admin
account, and press Sync now on its Health row. If it does not come in as
Tennis, the crash checks show its code: `[trackers] coros named tennis,
codes: <mode>/<subMode>×1` when it came in asking "Was this tennis?", or
`[trackers] coros nothing kept … other workouts: <mode>/<subMode>×1` when it
did not come in at all. That code is Tennis's, so put it in `tennisModes`.
Until then, a COROS workout only **named** tennis comes in asking "Was this
tennis?" (never logged by itself), and nothing else does. Test the key
refresh too (its address, `refresh`, is a guess): in the SQL editor set your
own COROS row's `expires_at` in `tracker_tokens` to two days from now, press
Sync now, and check `expires_at` has moved about 30 days on. If it has not,
the function's log says why. Also check that COROS's tennis lands in Apple
Health as Tennis (COROS app → Profile → Settings → 3rd Party Apps → Data
Sync → Apple Health): if it lands as "Other", take `'coros'` out of
`WRITES_TO_APPLE_HEALTH` in `index.ts`, so the server sends the alert.

## 5. Garmin: nothing to set up

Garmin's own connection needs a business application to Garmin, so it is not
included. On an iPhone, Garmin already works: in the Garmin Connect app, open
**Settings → Connected Apps → Apple Health** and turn on **Workouts**. Garmin
tennis then comes in with Apple Watch's. The app says this on Garmin's row.

---

## 6. Paste the codes into Supabase

**Why:** the server needs the codes to talk to each tracker, and they must
never be inside the app itself.

1. Open https://supabase.com/dashboard and pick the CourtSide project.
2. In the left menu, open **Edge Functions**, then **Secrets**.
3. For each code, press **Add new secret**, type the name exactly as written
   below in the **Key** box, paste the code in the **Value** box, and save:

| Tracker | Key (name)             | Value (paste)            |
|---------|------------------------|--------------------------|
| Fitbit  | `FITBIT_CLIENT_ID`     | Google's Client ID (section 1, step 10)     |
| Fitbit  | `FITBIT_CLIENT_SECRET` | Google's Client secret (section 1, step 10) |
| Oura    | `OURA_CLIENT_ID`       | Oura's Client ID         |
| Oura    | `OURA_CLIENT_SECRET`   | Oura's Client Secret     |
| Polar   | `POLAR_CLIENT_ID`      | Polar's Client ID        |
| Polar   | `POLAR_CLIENT_SECRET`  | Polar's Client Secret    |
| COROS   | `COROS_CLIENT_ID`      | COROS's Client ID        |
| COROS   | `COROS_CLIENT_SECRET`  | COROS's Client Secret    |

Leave out any tracker you have not set up: it simply stays hidden.

Then tell Claude "trackers keys are in".

## 7. Who sees it (Claude does this part)

Each tracker has an on/off switch on the server, the same kind WHOOP has:
`flag:tennis-fitbit`, `flag:tennis-oura`, `flag:tennis-polar`, and
`flag:tennis-coros` (migration 234). When migration 69 runs, each of the first
three starts as whatever WHOOP's is at that moment; COROS's starts as
**admins only** (or off, when Polar's is off) whatever the others are, until
its addresses are confirmed (section 4). Today that means
**admins only**, so you can test with your own tracker before anyone else
sees it. When you are happy, Claude turns a tracker on for everyone with:

```sql
update server_settings set value = 'on', updated_at = now() where key = 'flag:tennis-fitbit';
```

## For Claude: switching it on

1. Run `supabase/migrations/20261003000069_trackers.sql` in the SQL editor
   (safe to run more than once), then its read-only checks at the bottom.
   For COROS, also `supabase/migrations/20261216000234_coros_tracker.sql`
   (after 220 if 220 is going in: 220 and 220's undo both stop while COROS
   is in record_activity, so undo 234 first, then run 234 again after them;
   see its header; undo: `supabase/rollback/234_undo.sql`). Not needed
   before COROS approves.
2. Deploy the function: `supabase functions deploy trackers --no-verify-jwt`
   (like `whoop`: the trackers' redirects carry no app token; the function
   checks the player's token itself on start, finish, sync and disconnect).
3. Check `https://auth.courtsidebase.com/functions/v1/trackers/status` shows
   `{"on": true}` for each tracker whose keys are in (`coros` too, once its
   keys are in).
4. If the function ever needs a different callback address, set the secret
   `TRACKERS_CALLBACK_BASE` (default
   `https://auth.courtsidebase.com/functions/v1/trackers`) and change the
   redirect URL on each tracker's developer page to match (Fitbit's lives in
   Google Auth Platform → **Clients** → **CourtSide server**).
5. Fitbit only: the function's logs say why a Google sign-in failed. A line
   starting `[trackers] fitbit identity 403 API_PRIVATE_PREVIEW_ACCESS_DENIED`
   means Google has not let the project in yet (the app says "Fitbit isn't
   available in CourtSide yet"; `SERVICE_DISABLED` means the same for an API
   not switched on); `ACCOUNT_NOT_LINKED`, or another 403 such as Google's
   "Could not mint UberMint from GaiaMint" (an old Fitbit login agreed instead
   of a Google account), means that player should sign in to the Google Health
   app with Google (the app tells them). Later, `[trackers] fitbit list …` lines
   are Google refusing a sync: only `ACCOUNT_NOT_LINKED` or a missing
   permission turns that player's Fitbit tennis off; anything else is tried
   again on the next sync.

How it works, briefly: the app asks the server for the tracker's sign-in page;
the player says yes on the tracker's site; the tracker sends them back to
`/callback/<tracker>`; the server holds the keys for up to ten minutes until the
phone that started it collects them (so a sign-in link forwarded to someone
else can never put their tracker on the wrong account). From then on, twice an
hour on its own (auto sync, below), each time the app opens (at most hourly
per tracker) and on "Sync now", the server
looks for tennis and files it through `record_activity`, the same path WHOOP
uses, so the same match seen by two trackers files one alert. Disconnecting
removes that tracker's sessions and its stats on posts.

## Auto sync: the server looks twice an hour (Oct 24)

What it is for (owner, Oct 24: "Do auto sync"): before this, a Fitbit, Oura
or Polar session was only found when the player opened the app. Now the
server looks for every connected player twice an hour, app open or not, so
"Tennis detected — log it?" arrives on its own, the way WHOOP's does.

Words: **pg_cron** is the database's alarm clock (it runs a job at set
times); **pg_net** is how the database calls a web address; **Vault** is the
database's locked drawer for secrets.

How it works:

- At 20 and 50 past every hour, the job `courtside-tracker-auto-sync`
  (migration 184) calls `https://auth.courtsidebase.com/functions/v1/trackers/sync-all`.
- `/sync-all` lets in only a call carrying the Vault secret
  `trackers_sync_secret` in its `x-courtside-sync` header. Migration 184 makes
  that secret itself (random, 64 characters) the first time it runs; nobody
  types, copies or sees it. The function asks the database whether a header
  matches (`trackers_sync_ok`, which only the server can call). There is
  nothing to paste into the function's secrets.
- The function answers at once and carries on: every connection that reads
  tennis (with keys, and a tracker whose codes are in), longest since a sync
  first, 4 players at a time, at most 100 seconds per run, skipping anyone
  synced in the last 25 minutes. Each gets the same 36-hour look the phone
  asks for. Twice an hour so an evening session (ending at 9:30pm, say) is
  found before 10pm, not dropped by the night rule below.
- The one-time 30-day catch-up (connections from before the 30-day first
  look, with nothing kept yet) runs from whichever comes first, this or the
  app. Done once: the "nothing kept" note marks it, for every tracker.
- One session, one alert with Apple Health: Polar Flow, Oura and COROS can
  save their sessions into Apple Health, and the iPhone alerts for tennis
  there itself. So for a player who also reads tennis from Apple Health, an
  Oura, Polar or COROS session is filed quietly by the server. (Fitbit does
  not write to Apple Health, so it keeps its server alert. COROS: confirm with
  one real session, section 4.)
- Alerts: only for sessions of **20 minutes or more** (owner, Oct 24: "I like
  only sessions over 20"). This is in the database (migration 183,
  `send_activity_pushes`), so it covers WHOOP's alerts too. Shorter sessions
  still land quietly in To do and Notifications. Not yet the iPhone's own
  Apple Health alert: it still alerts from 5 minutes until the next store
  build (the 20-minute rule is in `modules/workout-watch`, native code).
- The usual rules still apply: one alert per session, only for a session that
  ended in the last 12 hours, never when the player switched these alerts
  off, and **never between 10pm and 7am where it was played: that alert is
  skipped, not held until morning** (the session still waits in To do).
  Holding it until morning needs the owner's OK (a 'held' state in
  `note_detected_activity` plus a 7am pass in `sweep_activities`).
- No double alerts: the phone's own hourly look still runs (quietly, the app
  shows its own banner). Whichever looks first files the session; the other
  finds it already filed (`record_activity` keeps one row per tracker id, and
  `note_detected_activity` answers "already").
- A player whose sync fails is written to the crash reports once
  (`app_errors`, screen `trackers`, at most once a day each), so "check
  crashes" finds it.

For Claude, to switch it on: deploy `trackers` (with `--no-verify-jwt`)
first, then run migrations 183 and 184 (each safe to run twice), then their
read-only checks at the bottom. To stop it:
`select cron.unschedule('courtside-tracker-auto-sync');`
