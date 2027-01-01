# Garmin: connecting it directly

**Today:** CourtSide has no direct Garmin connection. On an iPhone, Garmin tennis
comes in through Apple Health: Garmin Connect copies each activity there, and
CourtSide reads it with the Apple Watch's. On Android, or with Apple Health off,
Garmin tennis does not reach CourtSide at all.

**After this guide:** a player taps **Connect** on Garmin's row in CourtSide
(**Settings → Health and nutrition**) and logs in to Garmin once. From then on, every tennis
activity they record on their Garmin watch arrives in CourtSide on its own, as
"Tennis detected", the way WHOOP's and Fitbit's do. This works on iPhone and
Android.

**What is already done:** Claude has built the CourtSide side. It is switched
off and stays invisible in the app until Garmin says yes and the keys are in.
Nothing changes for anyone until then.

**What only you can do:** apply to Garmin. That is a business application in
CourtSide's name, and Garmin decides whether to accept it. Sections 1 to 3 below.

---

## Words used here

- **API**: a door one program uses to ask another for data. Garmin's
  **Activity API** is the door CourtSide's server uses to receive a player's
  finished workouts from Garmin.
- **Garmin Connect Developer Program**: Garmin's scheme for companies that want
  that door. You apply, Garmin reviews, and if it says yes you get a login to its
  **Developer Portal** (Garmin's website for developers, like a back office).
  This is not the **Connect IQ** program, which is for apps that run on the watch
  itself. We don't need that one.
- **Business Starter**: the free-to-apply tier of that program, and the one we
  apply for. Its limits are explained in "What Starter gives us" below.
- **OAuth**: the standard way one app asks for another app's data without ever
  seeing the person's password. The player logs in on Garmin's own page, ticks
  what CourtSide may see, and Garmin hands CourtSide's server a key for that
  player.
- **Client ID and client secret**: the two codes Garmin gives CourtSide once it
  is approved. The ID is like a username for CourtSide and the secret is like its
  password. Never post the secret anywhere public.
- **Redirect URL** (also called callback URL): the web address Garmin sends a
  player back to after they say yes. It has to be pasted exactly, letter for
  letter.
- **Push**: Garmin's server sends each new activity to ours the moment the
  watch syncs, like a letter arriving. The opposite is our server going to ask,
  which Starter does not allow.
- **Push URL** (Garmin calls it an "endpoint"): the address Garmin delivers
  those letters to. Ours has a long secret word in it, so only Garmin knows
  where to deliver.
- **Supabase**: the company that runs CourtSide's database and server.
- **Secrets** (in Supabase): a locked drawer on that server where codes like the
  client secret live, so they are never inside the app on anyone's phone.
- **Edge Function**: a small program that runs on Supabase's server when
  something calls it. Two are involved here:
  - `trackers` already handles Fitbit, Oura and Polar, and now Garmin's login.
  - `garmin` is new and only receives Garmin's pushes.
- **Deploy**: copying a program onto the server so it starts running.
- **Migration**: a written, numbered change to the database's structure. This
  one is **258**. It lets the database accept "garmin" as a source and adds an
  on/off switch for it.
- **Switch** (also called a flag): an on/off setting on the server,
  `flag:tennis-garmin`. It can be `off` (nobody), `admins` (only admin accounts,
  for testing) or `on` (everyone). It starts as **off**.

## What it costs, and what is public

- **Applying is free.** Garmin publishes no price for Business Starter. If
  Garmin's form, contract or portal ever asks for money, a card or a fee,
  **stop and tell Claude before you agree to anything.**
- **The application is a business application in CourtSide's name.** Garmin will
  see the company details, website and privacy policy you give, and you will be
  agreeing to Garmin's developer terms for the company.
- **Garmin's paid tier (Business Enterprise) is not needed.** It has
  "commercial terms" (a price you negotiate). Only consider it if you later want
  players' history from before they connected. **That would be billable.**
- **Supabase:** each push runs the `garmin` function once, which is a few times a
  day per Garmin player. That counts toward CourtSide's existing Supabase plan
  (function calls), the same way WHOOP's already do. It should be tiny, but **it
  is usage on a paid account.**
- **Turning the switch to `on` makes Garmin visible to every player.** That is a
  public product change. Claude only does it when you say so.

## What Starter gives us (and doesn't)

- **New activities only.** Tennis recorded after a player connects comes in.
  Tennis from before connecting does not. That needs Enterprise.
- **Push only.** Sessions arrive when the watch syncs with the Garmin Connect
  phone app, usually within minutes of finishing. So Garmin's row in CourtSide
  has no **Sync now** button: there is nothing to fetch.
- **Tennis only.** The watch must record it as **Tennis**. CourtSide ignores
  padel, pickleball, table tennis, squash and badminton. It also ignores
  activities typed in by hand in Garmin Connect.
- **A user limit.** Garmin says Starter has "limited" user capacity and
  publishes no number. Ask Garmin what the limit is once you're approved.

---

## 1. Before you apply: have these ready

Garmin's form asks for all of these on one page, so gather them first.

1. **Company name.** The legal name of the business that runs CourtSide. Garmin
   says the application must come from the organisation that owns or operates
   the app. Its FAQ says individual developers and startups may apply.
2. **Website:** `https://courtsidebase.com`
3. **Privacy policy link:** `https://app.courtsidebase.com/privacy.html`.
   Claude added Garmin to it on Dec 25. **Apply only once that change is live**
   (open the link and search the page for "Garmin").
4. **A business address and a job title** for you as the contact.
5. **Every company that will store or process Garmin data**, "including
   analytics or AI providers". Checked in the code on Dec 25:
   - **Supabase**: the only one that stores or processes it (database and server).
   - **Expo, Apple and Google**: they deliver the "Tennis detected" alert. It
     carries no heart rate, time or length, but name them to be open about it.
   - **Not Anthropic.** The AI coach is sent your profile, plan, questions, and
     sleep and heart rate variability from Apple Health. Nothing from the Garmin
     connection reaches it. **If that ever changes, the privacy policy and
     Garmin need to be told first**: Garmin's agreement has rules for AI.
   - **No analytics tool.** The app has none.

## 2. Fill in Garmin's form

**Why:** this is the request to get into the program. Without Garmin's yes,
nothing else in this guide can happen.

1. On your computer, open
   https://www.garmin.com/en-US/forms/StarterGarminConnectDeveloperAccess/
2. Fill in each box as follows. Where Garmin's wording differs a little, pick
   the closest one.
   - **Company name, website, privacy policy URL:** from section 1.
   - **Contact name, job title, email, business address:** yours.
   - **Primary business service / industry:** fitness and sports. Pick the
     closest option, such as "Health & Fitness" or "Sports".
   - **Overview of your app and how you'll use the APIs:** paste this, and edit
     it if anything is wrong:

     > CourtSide is a social app for tennis players (iPhone, Android and web).
     > Players record a tennis session on their watch and CourtSide turns it into
     > a training log entry they can review and optionally share with friends.
     > We would use the Activity API only, to receive finished activities by
     > push for players who connect their Garmin account. We keep only tennis
     > activities (start and end time, average and maximum heart rate, calories,
     > device name). Before connecting, the app says who will see logged
     > sessions (friends who follow each other with the player, unless they chose
     > otherwise). They can change it to only them at any time. We delete the Garmin record after 30 days; numbers a player
     > shares on a post stay until they delete the post or disconnect. When a
     > player disconnects we delete the Garmin sessions and heart rate, and tell
     > Garmin to stop sending. Garmin data is not sent to any AI or analytics
     > provider, sold, or used for ads.

   - **Business model:** pick whichever is true for CourtSide today, such as
     "Freemium" or "Free".
   - **Contractors / vendors that will process or store Garmin data:** the list
     from section 1, step 5.
   - **Which APIs:** tick **Activity API** only. Leave Health, Training, Courses
     and Women's Health unticked. Asking for less makes review easier, and we
     use nothing else.
   - **Expected users in 12 months:** choose honestly from Garmin's three ranges.
   - **Prior contact with Garmin:** No, unless you've spoken to someone there.
3. Complete Garmin's "I'm not a robot" check yourself. Claude isn't allowed to.
4. **Submit.** This sends a business application in CourtSide's name, so read it
   through once first.
5. Take a screenshot of the confirmation page and keep Garmin's confirmation
   email.

## 3. The wait

Garmin publishes no review time. Some teams hear back in days and others wait
weeks. If Garmin emails asking for more detail, forward it to Claude and you can
draft the answer together.

If Garmin says no, nothing is lost. The iPhone route through Apple Health keeps
working as it does today.

## 4. Once Garmin says yes: inside the Developer Portal

Garmin's portal is private, so its exact buttons can't be checked in advance.
If what you see doesn't match these steps, **send Claude a screenshot** rather
than guessing.

1. Log in to the Developer Portal using the link in Garmin's approval email.
   You'll start in an **evaluation environment**: a test version where only a
   few accounts, such as your own, can connect.
2. **Create the app** (Garmin may call it an "app", "project" or "consumer
   key"). Name: `CourtSide`. Copy the **Client ID** and **Client secret** it
   shows into a private note. You'll paste them into Supabase in section 5.
3. **Redirect URL** (it may be called "callback URL" or "redirect URI"). Paste
   exactly:

   ```text
   https://auth.courtsidebase.com/functions/v1/trackers/callback/garmin
   ```

4. **Push endpoints** (Garmin calls this "Endpoint Configuration"). Before this
   step, ask Claude for **the push URL**. Claude makes a long random secret word
   and gives you the full address. It looks like this, with the secret where the
   X's are:

   ```text
   https://auth.courtsidebase.com/functions/v1/garmin/push/XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
   ```

   - Paste that address for **Activities** (the summary, not "activity
     details"), **Deregistrations** and **User Permissions Change**.
   - Set each to **Push**, not "Ping".
   - Leave every other data type (dailies, sleep, stress, etc.) switched off or
     blank. CourtSide doesn't use them.
5. If the portal asks which permissions the app needs, choose **Activities**
   (it may be called "Activity export") only.
6. **Brand guidelines:** if the portal offers Garmin's "API Brand Guidelines",
   download them and send them to Claude. Garmin has rules about how its name
   appears next to data, and Claude will check CourtSide's wording against them.
   CourtSide writes "Garmin" and the watch's model beside a session's heading
   ("Garmin Venu 3"), never a logo. The model needs migration 308, the matching
   app version and the privacy page that says so, all live before anyone but
   admins connects.

## 5. Paste the codes into Supabase

**Why:** the server needs these codes to talk to Garmin, and they must never be
inside the app itself.

1. Open https://supabase.com/dashboard and pick the CourtSide project.
2. In the left menu, open **Edge Functions**, then **Secrets**.
3. For each code, press **Add new secret**, type the name exactly as written
   below in the **Key** box, paste the code in the **Value** box, and save:

| Key (name)             | Value (paste)                                            |
|------------------------|----------------------------------------------------------|
| `GARMIN_CLIENT_ID`     | Garmin's Client ID (section 4, step 2)                   |
| `GARMIN_CLIENT_SECRET` | Garmin's Client secret (section 4, step 2)               |
| `GARMIN_PUSH_TOKEN`    | The secret word Claude gave you: only the X part of the push URL, without the address before it |

Then tell Claude: "Garmin keys are in".

## 6. Switching it on for you only (Claude does this, when you say go)

Claude asks before each of these, because they change the live server:

1. Run **migration 258** on the database.
2. **Deploy** the new `garmin` function and the updated `trackers` function.
3. Set the switch to **admins**, so only admin accounts see Garmin's Connect
   button.

Then you test it:

1. On your phone, open CourtSide → **Settings → Health and nutrition**. Garmin's row now has
   a **Connect** button.
2. Tap it, log in to Garmin, and on Garmin's page leave **Activities** ticked.
3. Record a short **Tennis** activity on your watch, at least 5 minutes long.
   20 minutes or more also logs itself and buzzes your phone. Then let the watch
   sync with the Garmin Connect app.
4. Within a few minutes, "Tennis detected" should appear in CourtSide's
   Notifications. If it doesn't, tell Claude the time you finished. Claude
   checks the server's records for what Garmin sent.

## 7. Garmin's check before going live

Garmin checks a new integration before it can leave the evaluation environment.
Garmin's pages call this "auto-verification" and don't publish the details. Once
your own test works, follow what the portal says to request production access.
**Send Claude anything Garmin asks for there before you answer it.**

## 8. Open to everyone (Claude does this, when you say go)

**This is a public product change:** every player sees Garmin's Connect button.

```sql
update public.server_settings set value = 'on', updated_at = now() where key = 'flag:tennis-garmin';
```

To hide it again, run the same line with `'off'`. Players already connected
keep their connection, but no new sessions are filed while the switch is off.

---

## Good to know

- **One Garmin, one CourtSide account.** If someone connects the same Garmin
  account to a second CourtSide account, the newer one takes it over. The older
  one is told to reconnect.
- **One alert per session.** A player who also has Apple Health on is still
  alerted once. Garmin copies the same activity into Apple Health, so the
  iPhone's own alert stands in and Garmin's copy is filed quietly. If it
  arrives twice, the app's duplicate rule keeps one.
- **Removing CourtSide in Garmin Connect** turns tennis off for that player. The
  Health page then offers **Reconnect**. Sessions already in CourtSide stay.
- **Disconnect in CourtSide** tells Garmin to stop sending, which Garmin
  requires. It also removes every Garmin session and its alerts. Practice
  sessions the player logged stay.

## Undo

- Set the switch to `'off'` (section 8). That alone hides Garmin.
- To remove it completely, Claude deletes the `garmin` function in Supabase and
  then runs `supabase/rollback/258_undo.sql`. **That removes every Garmin session
  for every player and cannot be reversed.**

---

## For Claude: switching it on

- Make the push secret with `openssl rand -hex 24` (48 characters; the function
  needs at least 32, made only of letters, digits, `-` and `_`). Give it to the
  owner to paste as `GARMIN_PUSH_TOKEN` and into Garmin's portal. Don't write it
  into the repo.
- Order:
  1. Migration 258 (it stops by itself if migration 220 isn't in).
  2. Deploy both functions:

     ```bash
     supabase functions deploy garmin --no-verify-jwt
     ```

     ```bash
     supabase functions deploy trackers --no-verify-jwt
     ```

  3. Set the switch to `admins`.
- The trackers function's `/status` reports Garmin as on only when all three
  secrets are set. The app also needs `flag:tennis-garmin` on for the player.
  The demo build keeps Garmin off on purpose.
- Garmin's push fields aren't published outside the portal. `garmin/activity.ts`
  reads the names integrators use (`activityType` `TENNIS` or `TENNIS_V2`,
  `startTimeInSeconds`, `durationInSeconds`, `summaryId`, …). Check them
  against the first real push in the function's logs, and the portal's
  activity-type list.
- Token address: Garmin's PKCE spec gives
  `https://connectapi.garmin.com/di-oauth2-service/oauth/token`. Some
  integrations use `https://diauth.garmin.com/di-oauth2-service/oauth/token`. If
  the portal names the second one, set the secret `GARMIN_TOKEN_URL` to it. No
  code change is needed.
- Problems are filed in `app_errors` (screen `trackers`, message `[garmin] …`).
