# CourtSide on Android: setting it up

**Updated January 1, 2027.** The app's code is ready for its first Android build.
What is left are accounts and files that only you can make, because they need
your Google login and, once, a payment. This page lists them in order, click
by click. Everything that **costs money** or **makes something public** says
so in bold, right where it happens.

No Android build has been made yet. Nothing is built, paid for or published
until you start it.

## Where things stand

- **Done (code):** everything from the Oct 5 Android work (keyboard, Back
  button, sign-in, photos and videos, Instagram Stories, alerts, the logo and
  launch screen; the list is at the end), and a fresh check on Dec 22 of
  everything built since then (the list is in "What works differently on
  Android"). The app's code was packaged for Android on this Mac without an
  error, and the Android "manifest" (the app's list of permissions, see
  below) was checked line by line.
- **Done (Jan 1):** the app was built for Android and walked through on two
  pretend phones (emulators), Android 16 and Android 10, on GitHub's computers:
  about 40 pages with made-up players. Still to try on a real phone: section 10.
- **Your part:** steps 1, 2, 3, 6, 7 and 8 below.
- **Claude's part:** step 4, the drafts in sections A to D at the end, and
  anything else that needs code. Each only after you say go.

## Words used here

- **Google Play Console**: Google's website for putting apps on Google Play.
  The Android twin of App Store Connect.
- **Build**: one packaged copy of the app, made on Expo's build service (the
  same place the iPhone builds are made). For Google Play it is an **.aab**
  file ("Android App Bundle"): Google turns it into the right download for
  each phone. A **test file** build is an **.apk** instead: a file that can be
  put straight onto an Android phone, for trying the app before Google sees it.
- **Internal testing**: the quickest, most private way to get a build onto
  phones through Google Play. Up to 100 people you list by email. No wait
  for Google's review.
- **Closed testing**: a private release that Google reviews first. New
  personal accounts must run one with 12 or more testers for 14 days before
  the app can go public (step 8).
- **Production**: the public release on Google Play. Anyone can find it.
- **Firebase**: Google's service that delivers push alerts (the lock-screen
  notifications for likes, replies and messages) to Android phones. Apple does
  this for iPhones; on Android it has to be Firebase. Free.
- **google-services.json**: a small file Firebase gives you that tells the app
  which Firebase project it belongs to. Like the address label on a parcel.
- **FCM V1 key** (also called a **service account key**): a second file from
  Firebase, a private one, that lets Expo's push service hand alerts to
  Firebase. Treat it like a password: never post it, never email it.
- **EAS / expo.dev**: Expo's website and build service, where CourtSide's
  builds and push settings already live (the robertzchen account).
- **Environment variable** (on Expo, a **file variable**): a setting kept on
  Expo's website instead of in the code, handed to each build as it is made.
  Expo keeps separate sets for **preview** builds and **production** builds.
- **Package name**: the Android app's permanent ID, `co.courtside.app`, the
  same as the iPhone app's. It can never change once a build is on Google Play.
- **Manifest**: the list, inside every Android app, of what the app may ask
  the phone for (camera, location, contacts…). Google Play reads it and asks
  questions about some of the entries.
- **SHA-1 fingerprint**: a short code (pairs of letters and numbers separated
  by colons) that identifies the key an Android app is signed with. Like the
  serial number on a wax seal.
- **Data safety form**: Google's version of Apple's privacy "nutrition
  label". What you answer there is shown on the app's Play Store page.
- **Background location**: the phone telling the app where it is while the
  app is closed. Google treats it as the most sensitive permission and asks
  for a written reason and a short video (step 9).
- **Migration**: a small, saved change to the database's set-up. It does
  nothing until it is run in Supabase's SQL editor.
- **Main**: the version of the code the live website and the instant updates
  come from. **Merging** work into main puts it there.
- **Workflow / GitHub button**: a job GitHub runs when you press its button
  under **Actions** on github.com. CourtSide already has "Build for App Store"
  and "Send phone update"; this work adds **"Build for Android"**.

## What you do next, in order

1. **Make the Google Play developer account.** **Costs $25, once.** Then
   wait for Google to check your ID (a few days). (Step 1.)
2. **Make the Firebase project** and put `google-services.json` in the
   Courtside folder. Free. (Step 2.)
3. **Give Expo the FCM V1 key.** Free. (Step 3.)
4. **Tell Claude "Android files are ready".** Claude uploads the Firebase
   file to Expo, checks the Android alerts change in the database (migration
   106) and merges this work into main. **Merging into main republishes the
   website.** (Step 4.)
5. **Start the first build** with the "Build for Android" button: first the
   test file (.apk) for your own Android phone if you have one, then the
   Google Play file (.aab). **Each build counts towards Expo's monthly
   builds.** (Step 5.)
6. **Make the app in Play Console and put the .aab in Internal testing.**
   Not public: only the people you list can install it. (Step 6.)
7. **Fill in the store listing and Google's forms**, pasting the drafts in
   sections A to D. (Step 7.)
8. **Personal account only: closed testing with 12 or more testers for 14
   days**, then apply for
   production. **Production is the public release.** (Step 8.)
9. **Only once court detection (background location) is in the app:** the
   background-location declaration and its short video. (Step 9.)

Steps 2 and 3 can be done while Google checks your ID in step 1.

## The order matters

1. **Make every Android build from main.** Android has its own line of
   instant updates (since Jan 1; its name in the code is `android-1.0.0`), so
   an update made for iPhones from older code never reaches Android phones.
   Updates for Android are made from main too. **Flag: merging into main also
   publishes the website** (every push to main does).
2. Step 2 (Firebase file) and step 3 (the FCM V1 key) **before** the first
   build. A build made with the Firebase file but before the key is on Expo
   saves Android push addresses that can never receive anything, and nobody
   would notice: alerts are sent and forgotten.
3. **Migration 106 must be live in Supabase before the first Android build.**
   It makes alerts to Android phones arrive at once, not minutes late, and
   land in the right group. An alert sent to an Android phone without it
   lands in an extra group called "Miscellaneous", which then stays in that
   phone's notification settings for good. Nothing changes for iPhones.
   Claude checks whether it has been run (it was written Oct 5; the later
   alert changes in migration 208 already follow it) and runs it if not.

---

## 1. Make the Google Play developer account (**$25, once**)

**Why:** an app can only go on Google Play from a developer account. Like
Apple's developer account, but Google charges once instead of every year.

**Decide first: company (organization) or personal.** Not decided yet (Jan 1).
A company account belongs to the company: its owners must agree to CourtSide
being published under it, and they do its ID and D-U-N-S steps.

| | Company (an LLC) | Personal |
|---|---|---|
| 12 testers for 14 days | No | Yes |
| Google checks you own an Android phone | No | Yes |
| Needs | A D-U-N-S number, a company document, your ID, a website | Your ID |
| Everyone can see | Legal name, address, D-U-N-S number, developer email and phone | Legal name, country, developer email; for a "trader" (section C) also a phone number, and on one of Google's pages the address |
| The store's developer name | CourtSide (it can differ from the legal name) | CourtSide |

Google's pages: testing and the phone check are only for personal accounts
(https://support.google.com/googleplay/android-developer/answer/6112435), what
is shown (https://support.google.com/googleplay/android-developer/answer/13628312).

### Company account, click by click

**First, the D-U-N-S number** (a company's free ID number from Dun &
Bradstreet):

1. Open https://www.dnb.com/en-us/smb/duns/duns-lookup.html and search for
   the company's name and state.
2. **It is there:** note the number, and the legal name and address exactly as
   written. If either is wrong, have Dun & Bradstreet correct it first: Google
   wants an exact match.
3. **It isn't:** open https://www.dnb.com/en-us/smb/duns/get-a-duns.html and
   choose **I'm a Google Developer**. It asks for the legal name, address and
   phone, your name, the kind of company (LLC), the year it started, its
   industry and how many people work there. Free, up to 30 business days;
   **paying to speed it up** makes it up to 8.

**Have ready:** the LLC's formation document, your passport or driving
licence, a phone number you don't mind everyone seeing, and a bank card (not
prepaid).

**Then the account:**

1. On your Mac, open https://play.google.com/console/signup and sign in with
   the Google account that should own CourtSide on Android for good (the one
   used for Firebase).
2. Choose **An organization or business**.
3. **Developer name:** `CourtSide`.
4. **Payments profile** (Google's record of who pays and who owns the
   account): make a new one, for an **organization**, with the D-U-N-S number.
   Type the legal name and address exactly as Dun & Bradstreet has them.
5. **Organization website:** the company's own if it has one, otherwise
   `https://courtsidebase.com`. **Organization phone:** the company's (not
   shown).
6. **Developer email:** `support@courtsidebase.com`. **Developer phone:** the
   one everyone may see. Google sends a code to each; type them in. If a code
   sent to the support address doesn't arrive, tell Claude.
7. Answer the questions about your experience and how many apps (1).
8. Accept the agreement and **pay the $25 registration fee. This is billable
   and cannot be refunded.**
9. Upload the company document and your ID when Google asks, and wait for its
   email saying the account is verified.

Google's pages may ask these in a slightly different order.
Then tell Claude "Play account is ready". Step 8's closed test isn't needed.

**Moving CourtSide to another account later** (say, a CourtSide company):
Google moves the app with its users, ratings and reviews. The new account
costs **$25** too, both accounts must be in good standing, and Google answers
within about two business days. Testers' lists don't move.
https://support.google.com/googleplay/android-developer/answer/6230247

### Personal account, click by click

1. Open https://play.google.com/console/signup as above and choose
   **Yourself**.
2. Fill in **Developer name**: `CourtSide`. This is what the store shows
   under the app's name.
3. Fill in your contact email, phone, and legal name and address as on your
   ID. Google checks them; the address is not shown publicly on a personal
   account that sells nothing.
4. Answer the questions about your Android experience and how many apps you
   plan (any honest answer is fine).
5. **Pay the $25 registration fee** with your card. **This is billable and
   cannot be refunded.**
6. Verify your ID when Google asks (a photo of a passport or driving
   licence), and the codes Google sends to your email and phone.
7. Google may also ask you to **prove you have an Android phone**: install
   the **Google Play Console** app from Google Play on an Android phone, sign
   in with the same Google account, and follow its prompt. If you have no
   Android phone, borrow a friend's for five minutes; signing in to the
   Console app does not touch their own account.
8. Wait for the email saying the account is verified (usually 1 to 3 days).

Then tell Claude "Play account is ready".

## 2. Create the Firebase project and download google-services.json

**Why:** without it, the Android app works but gets no push alerts.

1. Open https://console.firebase.google.com and sign in with the same Google
   account as step 1.
2. Click **Create a project** (on a first visit it may say **Get started with
   a Firebase project**).
3. **Project name:** type `CourtSide`. Tick the terms box if asked, then
   click **Continue**.
4. If it offers **Gemini in Firebase**, switch it off and click **Continue**.
5. On the **Google Analytics** page, switch **Enable Google Analytics for this
   project** to **off**. CourtSide does not use it, and leaving it off keeps
   Google Play's Data safety form shorter. Click **Create project**.
6. Wait for "Your Firebase project is ready", then click **Continue**.
7. On the project's home page, under "Get started by adding Firebase to your
   app", click the **Android** icon (the little robot). If you do not see it,
   click **+ Add app** and choose **Android**.
8. Fill in:
   - **Android package name:** `co.courtside.app` (exactly this, all lower case)
   - **App nickname:** `CourtSide Android`
   - **Debug signing certificate SHA-1:** leave empty
9. Click **Register app**.
10. Click **Download google-services.json**. It lands in your Downloads folder.
    If your Mac named it `google-services (1).json`, rename it to exactly
    `google-services.json`.
11. Click **Next**, then **Next** again (those pages are for programmers;
    Claude's setup already covers them), then **Continue to console**.
12. Open Finder, go to **Downloads**, and drag `google-services.json` into the
    **Courtside** folder on your Desktop. It is never put on GitHub (the
    project ignores that file name).

## 3. Give Expo the FCM V1 key (so alerts reach Android phones)

**Why:** Expo's push service sends CourtSide's alerts. For Android it needs
permission from your Firebase project, and this key is that permission.
**Do this before the first Android build** (see "The order matters").

1. In the Firebase console (same project), click the **gear icon** next to
   **Project Overview** in the top left, then **Project settings**.
2. Click the **Service accounts** tab.
3. Click **Generate new private key**, then **Generate key**. A file with a
   long name ending in `firebase-adminsdk-....json` downloads. This is the
   private one.
4. Open https://expo.dev and sign in to the account that holds CourtSide
   (robertzchen).
5. Click **Projects**, then **courtside**.
6. In the left menu, click **Credentials**.
7. Under **Android**, click **co.courtside.app**. If it is not listed yet,
   click **Add Application Identifier** (or **+**), type `co.courtside.app`,
   and save; then click it.
8. Find **Service Credentials** → **FCM V1 service account key** and click
   **Add a service account key**.
9. Choose **Upload new key**, pick the `firebase-adminsdk` file from Downloads,
   and click **Save**.
10. Move that file from Downloads to the Bin. Expo keeps its own copy, and a
    new one can always be made in step 3.

## 4. Claude's part before the first build (tell Claude "Android files are ready")

Claude does these, in this order, and tells you when each is done:

1. **Uploads `google-services.json` to Expo** as a private file setting
   called `GOOGLE_SERVICES_JSON`, in **both** the **preview** and the
   **production** environments (a test .apk reads the preview set; with the
   file only in production, the test .apk would have no push).
2. **Checks migration 106 is live in Supabase** and runs it if not (see "The
   order matters", point 3).
3. **Merges this Android work into main.** **Flag: this republishes the
   website**, as every push to main does. Claude asks for your OK first.
4. Points Expo's "preview" update channel at the production updates
   (`eas channel:edit preview --branch production`, a setting on Expo's
   website, nothing else), so a test .apk gets instant updates like the
   store copies do. Without it, the .apk stays on the code it was built with.

## 5. The first build

**Flag: each Expo build counts towards your Expo plan's monthly builds, the
same as iPhone builds.** Nothing is started unless you press the button.

**With the GitHub button (works from your phone too):**

1. Open https://github.com/oatmealandsilk-dotcom/Courtside and click
   **Actions** (top of the page).
2. In the left list, click **Build for Android**. (It shows there only once
   step 4 has merged this work into main.)
3. Click **Run workflow** (on the right). Leave **Branch: main**.
4. Under **Which kind of build**, pick one:
   - **Test file (.apk)**: for your own Android phone, before Google is
     involved. Skip it if you have no Android phone: internal testing (step
     6) does the same job through Google Play.
   - **For Google Play (.aab)**: the file step 6 needs.
5. Leave **Send it to Google Play** unticked (Google wants the very first
   .aab uploaded by hand).
6. Click the green **Run workflow**. GitHub hands the job to Expo within a
   minute or two; the build itself takes about 15 to 30 minutes.
7. Follow it at https://expo.dev → **courtside** → **Builds**. When it says
   **Finished**:
   - a **.apk**: open the build's page on your Android phone, tap
     **Install**, and allow the install when Android asks. Remember which
     phones have it: before CourtSide can be installed from Google Play on
     one of them, the .apk has to be uninstalled first (step 6.4).
   - a **.aab**: click **Download** on the build's page. It lands in your
     Downloads folder, ready for step 6.

**Or from the Mac's Terminal** (the same builds, if you prefer):

```bash
npx eas-cli build --platform android --profile preview
```

```bash
npx eas-cli build --platform android --profile production
```

The first is the test file (.apk), the second the Google Play file (.aab).
On the very first Android build Expo makes the app's signing key itself and
keeps it safe; if the Terminal asks "Generate a new Android Keystore?",
answer **Yes**.

## 6. Make the app in Play Console and put the build in Internal testing

**Why:** internal testing puts the real Google Play copy on up to 100 phones
you choose, within minutes, without waiting for Google's review. It is not
public. It is also how you check the build before the 14-day closed test.

### 6.1 Create the app

1. Open https://play.google.com/console and click **Create app**.
2. **App name:** `CourtSide: Tennis Community`. **Default language:** English
   (United States) (or English (United Kingdom); the listing in section A is
   written for either). **App or game:** App. **Free or paid:** Free
   (**this cannot be changed to paid later**).
3. Tick both declarations (Developer Program Policies and US export laws),
   then click **Create app**.

### 6.2 Phones only, for now (tablets and foldables)

**Why:** CourtSide's layout is made for phones (the iPhone app is phone-only
too). Android 16 lets big tablets and the inside screen of a folding phone
turn any app sideways and stretch it, and the app has not been checked that
way. Leaving them out is the safe start; they can be added later.

1. Left menu: **Test and release** → **Reach and devices** → **Device catalog**
   (older screens: **Release** → **Device catalog**).
2. Click the **Tablet** filter (under **Form factor**), tick every tablet
   listed with the box at the top of the list, then **Exclude devices** and
   confirm. Do the same for **Foldable** if it is offered.

### 6.3 Upload the .aab to Internal testing

1. Left menu: **Test and release** → **Testing** → **Internal testing**.
2. Open the **Testers** tab, click **Create email list**. **List name:**
   `CourtSide team`. Add the Gmail address (the Google account they use on
   their Android phone) of each person, separated by commas, and press Enter.
   Click **Save changes**, then tick the list and click **Save**.
3. Open the **Releases** tab and click **Create new release**.
4. If it asks about **app signing**, choose **Use Google-generated key** (the
   recommended option) and continue. Google then keeps the key phones see;
   Expo's key only proves an upload came from you.
5. Under **App bundles**, click **Upload** and pick the **.aab** from step 5.
6. **Release name:** leave Google's suggestion. **Release notes:**
   `First test version of CourtSide.`
7. Click **Next**, read any warnings (a warning about "deobfuscation file" or
   "native debug symbols" is normal and harmless), then **Save and publish**
   (on some screens: **Save**, then **Publishing overview** → **Send changes**).
   **This makes the app installable by the people on your list only.**

### 6.4 Install it

1. Back on **Internal testing** → **Testers** tab, copy the link under
   **How testers join your test** (**Copy link**).
2. Send it to the people on the list. Each opens it on their Android phone,
   taps **Accept invite**, then **Download it on Google Play**.
3. **On a phone that still has the test .apk from step 5**, uninstall it first:
   **Settings → Apps → CourtSide → Uninstall**. The .apk is sealed with
   Expo's key and Google Play's copy with Google's, and Android will not put
   one over the other ("conflicts with an existing package"). After
   installing from Google Play, sign in again.

Then go through section 10 on that phone.

## 7. The store listing and Google's forms

Play Console lists these on the app's **Dashboard**, under **Set up your
app**. Each one is a short form; sections A to D at the end have every
answer, ready to paste. They must all be done before the closed test can be
sent for review (step 8), but none of them is public until production.

1. **Store listing** (left menu: **Grow users** → **Store presence** →
   **Main store listing**): text from section A, plus:
   - **App icon**, **Feature graphic** and **Phone screenshots**: from
     `store/google-play/` (also in the project's Library, folder
     `google-play`). Which is which is in section A under "Pictures".
2. **Store settings** (**Grow users** → **Store presence** → **Store
   settings**): **Category:** Sports. **Tags:** pick Tennis, Social and
   Sports if offered. **Email:** `support@courtsidebase.com`. **Website:**
   `https://app.courtsidebase.com`.
3. **Privacy policy**, **App access**, **Ads**, **Content rating**, **Target
   audience**, **Data safety**, **Health apps**, **Government apps**,
   **Financial features** and the rest: section B (Data safety) and section C
   (everything else).

## 8. Closed testing (12 testers, 14 days), then production

**With a company account, skip the closed test** and go straight to the
production part.

**Why:** Google requires new personal developer accounts to run a closed test
with **at least 12 testers who stay opted in for 14 days in a row** before the
app can go public. (Organisation accounts skip this; go straight to 8.4.)

### 8.1 Make the testers list

1. Left menu: **Test and release** → **Testing** → **Closed testing**.
2. Next to the track called **Closed testing - Alpha**, click **Manage track**.
3. Open the **Testers** tab and click **Create email list**.
4. **List name:** `CourtSide testers`. Add the Gmail address of each tester,
   separated by commas, and press Enter. Use **15 to 20** people, not exactly
   12: if anyone leaves during the 14 days, the count must still be 12 or more.
5. Click **Save changes**. Tick the new list so it is selected for the track,
   fill in **Feedback URL or email address** (`support@courtsidebase.com`),
   and click **Save**.

### 8.2 Send the build for review

1. Still in **Closed testing - Alpha**, click **Create new release**.
2. Click **Add from library** and pick the same .aab already in internal
   testing (no new build needed), or upload a newer one.
3. **Release notes:** `First test version of CourtSide.`
4. Click **Next**, then **Save**.
5. Left menu: **Publishing overview** → **Send changes for review**. Google
   checks it (from a few hours to a few days). **This makes the app
   installable by your testers, still not public.**

### 8.3 Get the testers in, then wait 14 days

1. When the review is done, go back to **Closed testing - Alpha** →
   **Testers** tab, and copy the link under **Join on Android** (or **Join on
   the web**).
2. Send that link to your testers. Each one opens it on their Android phone,
   signed in with the same Gmail address you listed, taps **Become a tester**,
   then **Download it on Google Play**. (A phone with the test .apk: uninstall
   it first, as in 6.4.)
3. The 14 days count from when 12 testers have opted in. They should keep the
   app installed and open it now and then; Google asks what they thought.

### 8.4 Apply for production (**the public release**)

1. After 14 days, the Dashboard shows **Apply for production**. Click it and
   answer the questions about the test (who tested, what feedback came in,
   what changed). Claude can draft the answers. Google replies within about a
   week.
2. Once approved: **Test and release** → **Production** → **Create new
   release**, add the .aab from the library, release notes, **Next**, **Save**,
   then **Publishing overview** → **Send changes for review**. **When Google
   approves it, CourtSide is public on Google Play.**
3. Tell Claude: the website's "Get the app" links point only to the App Store
   today, and Claude adds the Google Play link for Android visitors then (that
   change goes live on the website with the next push to main). Three places say
   "On Android? Use CourtSide on the web": `public/welcome.html` twice, and
   `public/waitlist.html` sends only iPhones to a store; the web app's own button is
   `IPHONE_APP_URL` in `src/features/guest/joinAsk.ts`.

### 8.5 Optional, later: builds go to Google Play without dragging files

So that new builds reach Play Console without you downloading and uploading
them, Google Play needs a "service account" (a robot login) for Expo. Ask
Claude to walk you through it once the first build is up. After that, tick
**Send it to Google Play** on the "Build for Android" button: builds land in
**Closed testing - Alpha** as a **draft**, so nothing reaches testers until
you press the button in Play Console.

### 8.6 The tester kit (personal account only, ready to send)

**Who:** 15 to 20 people with an Android phone who will keep the app for two
weeks. Friends, hitting partners, people from your club. They must be 13 or
over. Google asks whether testers really used the app, so pick people who play.

**1. Ask for their Gmail address:**

```text
Hey! CourtSide is coming to Android and I need a few people to try it first. Do you have an Android phone? If yes, send me the Gmail address you use on it. All you do is install the app, keep it for two weeks and open it now and then.
```

**2. When Google has approved the test, send the link** (put it where it says LINK):

```text
You're in! On your Android phone: 1) Open LINK 2) Tap "Become a tester" 3) Tap "Download it on Google Play". Please keep it installed for at least 14 days, even if you stop using it, or the count starts again. Anything odd or annoying, send me a screenshot.
```

**3. After two or three days:**

```text
Could you try these on CourtSide when you have five minutes? Find a hit near you. Schedule one. Send me a message in the app. Post a photo or log a session. Then tell me one thing you liked and one thing that was confusing.
```

**4. Keep a note as answers come in:** who, what they said, what we changed.
Google asks for exactly this. Claude keeps the list if you forward the replies.

**5. Google's questions when you apply for production** (drafts; the parts in
brackets must be filled in with what really happened):

- How easy was it to recruit testers? `[Easy / not easy]: they are tennis players we know, [number] people.`
- Did testers use the features as expected? `They looked for hits, scheduled them, messaged each other and posted sessions. [What they did more or less of.]`
- What feedback came in, and how? `By message and screenshots, and through Settings > Help in the app. [The main points.]`
- Who is the app for? `Tennis players aged 13 and up, from beginners to competitive players, who want people to play with and a place to talk about tennis.`
- What does it give them? `An easy way to find someone to hit with nearby, agree on a court and a time, and keep track of their tennis.`
- Expected installs in the first year: `[Robert's own guess]`
- What did you change after the test? `[The fixes, from the note in 4.]`
- How did you decide it is ready? `No crashes in the last week of testing, every problem that stopped someone is fixed, and [number] testers still use it.`

## 9. Background location: Google's declaration and video

**When:** only once the court detection work (being built in another
session: CourtSide noticing you have arrived at a court, using
"geofencing", even with the app closed) is in an Android build. Until then
the Android app cannot use location in the background at all (the manifest
blocks it), and this step is skipped. "Friends on the map" uses location
only while the app is open and needs no declaration.

**Why:** Google Play rejects any build that asks for background location
unless the developer has explained, in Play Console, what it is for and
shown it in a short video. Google reviews this by hand and is strict: the
feature must be something the person turns on and clearly benefits from.

**What the app must do first (Claude, in the location work):**

- Before Android's own question, show CourtSide's own screen (Google calls
  it a "prominent disclosure") with words like:
  `CourtSide collects location data to notice when you arrive at a tennis
  court and offer to start your session, even when the app is closed or not
  in use. You can turn this off in Settings.`
  It must say "location", say "even when the app is closed or not in use",
  and have a clear button to agree and one to say no.
- Ask for location "while using the app" first, and only then for "Allow all
  the time" (Android sends people to its Settings page for that).

**The video (you record it, about 30 seconds):**

1. On an Android phone with the build that has court detection, start the
   phone's screen recorder (swipe down twice from the top → **Screen
   record**; on some phones it is in the quick settings' edit list).
2. Record, in one take:
   1. opening CourtSide and turning on court detection where the app offers it;
   2. CourtSide's own disclosure screen, readable for a couple of seconds;
   3. Android's location question, and picking **Allow all the time** in
      Android's Settings page;
   4. the feature working: closing the app, and the "you're at a court" alert
      arriving (for the video it can be filmed at a court, or Claude can add
      a test way to trigger it in a test build).
3. Upload it to YouTube as **Unlisted** (not Public): YouTube → **Create** →
   **Upload video** → under **Visibility**, choose **Unlisted** → **Save**.
   Copy its link. Unlisted means only people with the link can see it.

**The declaration (Play Console):**

1. Left menu: **Policy and programs** → **App content**.
2. Find **Location permissions** (it appears after an .aab that asks for
   background location is uploaded) and click **Start**.
3. Answer:
   - **Which features use background location:** "Court detection: when the
     player turns it on, CourtSide notices they have arrived at a tennis
     court they saved or play at, and sends one alert offering to start a
     session there. It uses the phone's geofencing (a circle around each
     court), not continuous tracking."
   - **Why it needs background access:** "Players arrive at the court with
     the phone in their bag and the app closed. The alert is only useful at
     the moment they arrive."
   - **Video link:** the unlisted YouTube link.
4. Click **Save**, then send the release for review as usual.

Also update the Data safety form then (section B already counts location as
collected, so only its note changes), and the privacy policy's location
paragraph (Claude).

## 10. What to try on the first Android test copy

Most of the Android work could only be checked by reading the code, because
this Mac cannot run Android. On the first copy (the .apk or the internal-
testing one), these are worth a minute each:

- **Typing:** a chat (the box sits right on the keyboard; the emoji keyboard
  is the same height), sign-up's lowest boxes, setup's lowest boxes, a
  post's caption, the birthday page, Account center's password sheet,
  comments and thread replies.
- **Back button:** on the birthday page opened from the group form's "Add
  your birthday" (it should go back, not close the app); in a chat with the
  emoji keyboard or the + tray open; in the posting screen (a session's post
  asks "Discard post?"); on a sheet (it slides down); on Community with a
  search open; during setup; on the map with a court card open.
- **Posting:** a photo, a video, a carousel of several, reordering them, and
  a session. A very long video: on Android there is no "Trim to under a
  minute" offer (iPhone only), so it should say clearly that it is too big.
- **Photos and videos:** pinch and swipe-down on a full-screen photo; move and
  zoom in the profile-photo crop; close a full-screen video and check the
  clip on the page is still playing; rounded corners on clips in cards.
- **The map:** courts and players near you, a court's card, the court glow.
- **Instagram Stories** from Share, with and without Instagram installed.
- **Google sign-in**, and Account center afterwards (it stays put).
- **Alerts:** a message from another phone while CourtSide is closed, then
  Settings → Apps → CourtSide → Notifications shows Messages, Likes replies
  and follows, and Reminders.
- **Look:** the launch (the mark should not move as the app opens), the
  leaning logo, bold titles in the same typeface as on iPhone, the tab bar in
  the theme's colour, the New York theme's status bar, Match phone with the
  phone in dark mode.
- **Settings → Leave a review**: opens CourtSide's Google Play page (it shows
  "not found" until the app is on a Play track you are testing).
- **An HDR clip** from a Pixel or Samsung (see 11), viewed on the website and
  an iPhone afterwards.

## 11. What works differently on Android (Dec 22 check)

Everything below is deliberate and safe: the app checks for the missing part
and shows something sensible instead. None of it blocks the first build.

**Needs a different approach on Android (later, each needs a new build of
both apps; see 12):**

- **Apple Health → Health Connect.** Apple Health exists only on iPhone. On
  Android the equivalent is **Health Connect** (Samsung Health, Pixel Watch,
  Fitbit, Garmin's Android app, and others write into it). Until it is
  added, Android players get their sessions from WHOOP and the other
  trackers, and the Health page shows the Apple Health rows only to someone
  who connected it on an iPhone. Adding it means a new package, the
  manifest's health permissions, and Google's **Health apps** declaration
  listing each kind of data read (you, in Play Console).
- **"Workout detected" alerts** (an iPhone module that Apple Health wakes up
  when a workout is saved). On Android this would come from Health Connect
  too, so it waits for the above.
- **Volume buttons turning a clip's sound on** (an iPhone module). On Android
  the speaker button on the clip does it. An Android version is a small
  native addition.
- **The launch screen's last look** (an iPhone module that remembers the
  theme for the next launch). Android uses its own launch screen in the
  light or dark look, which is what the iPhone did before.
- **Sign in with Apple:** no button on Android (Apple does not offer one
  there). Someone who made their account with Apple sees a line telling them
  to set a password on the iPhone first (Settings → Account center → Set a
  password) and then sign in with that email.
- **Trimming a long clip while picking it:** iPhone only (Apple's own
  trimmer). Android says the clip is too big; trim it in the phone's Gallery
  app first.
- **Trackers:** where the iPhone says "WHOOP or Apple Watch", Android says
  "WHOOP" (Apple Watch works only with an iPhone; fixed Dec 22).
- **Saving a clip or picture to the gallery:** Android's share sheet has no
  "save", so a post's menu says **Share original** and Share has no Save
  button (needs `expo-media-library`, see 12).

**Works the same on Android (checked):** the map (it is drawn by the app
itself, not Google Maps, so no Google Maps key or bill), video playback,
the photo and video picker (Android's own Photo Picker, no permission
question), the camera, voice notes, haptics (the little vibrations),
Instagram Stories, contacts, alerts, the rating box (Google's own), and
Settings → Leave a review (Google Play's page, added Dec 22).

### Google's rules with dates (Jan 1)

- **January 27, 2027, location:** apps that use precise location explain why in
  a form (answer ready in section C). The new "location button" is only for
  apps made for Android 17; ours is made for 16, which Google accepts today.
- **January 27, 2027, contacts:** the same, only for apps made for Android 17.
- **February 15, 2027, size:** an app with more than 10 MB of code must leave
  out what it never uses. Switched on (`plugins/withAndroidShrink.js`).
- Moving the app to Android 17 (Google usually asks by the end of August)
  brings the location button and the contacts form with it.

## 12. Later: things that need a new build of both apps

These need a new native part (a "package with phone code"), so they only
arrive with a new build, and the iPhone and Android builds must move to a
new version together (bump `version` in app.config.js). None is needed for
the first Android release.

- **Health Connect** (see 11).
- **Volume buttons for sound** on Android (see 11).
- **Saving a clip or picture to the gallery** (`expo-media-library`).
- **HDR clips from Android cameras.** iPhones turn HDR clips into normal ones
  as they are picked; Android does not, so an HDR clip from a Pixel or
  Samsung could look washed out. Check on the first test copy (10). If it
  does, the fix is a small manifest setting or a converter package. Until
  then: turn **HDR video** off in the camera's settings before filming.
- **Shared links opening in the app** ("App Links": a post, profile or group
  link from app.courtsidebase.com opening in the Android app). The iPhone app
  does not do it either today. It takes a build, a small file on the website,
  and Google Play's app-signing fingerprint.
- **A "Continue with Apple" button on Android** (optional): needs an Apple
  "Services ID" and a signing key added to Supabase (the key expires every
  six months).
- **A smaller Android download:** `react-native-maps` is still installed but
  no screen uses it (the map is the app's own). Removing it makes the Android
  app smaller and drops Google's maps library from it; it needs a build of
  both apps, so it goes with the next version bump.

### Two small faults to fix with the first Android build (found Dec 29)

Both were found by reading the code, not on a phone, and only Android phones
have them. They are for Claude to fix; nothing for you to do.

- **Fixed Jan 1: a see-through picture turned black behind.** It gets white
  now, as on iPhones and the website (a small patch to the photo tool's
  Android half, `patches/expo-image-manipulator+57.0.20.patch`).
- **A photo or video just taken for a post can be lost.** A phone short of
  memory may close CourtSide while its camera is on top. A chat then finds the
  picture again; Create does not. For Claude: `captureFromCamera` in
  `src/components/MediaPicker.tsx` should leave a note the way a chat does
  (`src/features/messages/pendingPick.ts`), so the app opens Create again with
  what `getPendingResultAsync` gives back.

### Only if Claude later switches to Google's own Android sign-in button

Skip this for now. Today Google sign-in on Android returns to the same
address as on iPhone (`courtside://auth`), which Supabase already allows, so
there is nothing to set up. A built-in Android Google button (the "one tap"
sheet) would need Google to know the app's SHA-1 fingerprints:

1. **Two fingerprints to collect** (they exist only after the first Android
   build and the first upload to Google Play):
   - **Expo's (upload key):** expo.dev → **Projects** → **courtside** →
     **Credentials** → **Android** → **co.courtside.app** → under **Build
     Credentials**, copy the **SHA-1 Fingerprint**.
   - **Google Play's (app signing key):** Play Console → CourtSide → **Test
     and release** → **App integrity** → **App signing** → under **App
     signing key certificate**, copy the **SHA-1 certificate fingerprint**.
2. Open https://console.cloud.google.com and pick the Google Cloud project
   that holds CourtSide's Google sign-in (the one whose client ID is pasted
   in Supabase under **Authentication** → **Sign In / Providers** → **Google**).
3. Go to **Google Auth Platform** → **Clients**, click **+ Create client**.
4. **Application type:** Android. **Name:** `CourtSide Android (Play)`.
   **Package name:** `co.courtside.app`. **SHA-1 certificate fingerprint:**
   paste Google Play's one. Click **Create**.
5. Repeat step 4 with the name `CourtSide Android (Expo)` and Expo's SHA-1.

---

## A. Store listing text (ready to paste)

**Where:** Play Console → **Grow users** → **Store presence** → **Main store
listing**. Copy only what is inside the grey boxes. Checked against the app on
January 1, 2027. If weeks have passed, ask Claude to check it again: the
listing must only describe what is in the app.

### App name (limit 30)

```text
CourtSide: Tennis Community
```

27 characters, the same as the App Store. The name under the icon on phones
stays "CourtSide".

### Short description (limit 80)

```text
Find players near you, set up a hit, and talk tennis with people who play.
```

74 characters. Shown under the name on the store page. Google forbids words
like "best", "#1" or "free" here.

### Full description (limit 4,000)

```text
CourtSide is the social app for tennis. Find someone to hit with, set up a hit in a minute, and talk tennis with people who actually play. Growing the game, one rally at a time.

FIND SOMEONE TO HIT WITH
• Find a hit: open hits near you, one court at a time. Like one? Tap "I'm in."
• Schedule a hit: pick a court, a day and who can join. Singles, doubles or just hitting, once or every week.
• Say when you like to play, and hear about it when a hit fits.
• Up to hit: one tap shows friends who follow you back where you are, until 10pm or until you turn it off. Nothing is shared until you tap.
• A map of tennis courts near you, with the weather.
• Location is optional and only used while the app is open. Strangers never see where you are. Choose Friends or No one any time.

POST YOUR GAME
• Photos and clips, with your score and session stats.
• Start a session when you get to the court, or log one you've already played. Every session counts toward your streak.
• Tag the people you played. Once they accept, your head-to-head record shows on your profiles.
• Turn a session into a share card for your Instagram story.

TALK TENNIS
• Discussions by topic: gear, technique, strategy, injuries, fitness, rules and the mental game. Vote up the replies that help.
• Join up to three groups, each with its own feed, for your club, your team or your regular crew.
• Direct messages and group chats with photos, voice notes and reactions.

YOUR PROFILE
• Your posts and clips, with a tennis profile: your rating, play style, favorite surface and what you're working toward.
• Go private any time. Then only followers you approve see your posts.

MAKE IT YOURS
Seven looks: the warm CourtSide original, Night, Clean, and four city courts: Melbourne blue hard court, Paris clay, London grass and a New York night session.

SAFETY FIRST
• CourtSide is for ages 13 and up. Teen accounts start private, only people a teen follows can start a chat with them, and on the map teens show only a rough area, only to friends who follow each other, and only when they tap.
• Report posts, profiles, threads, comments and messages. Block or mute anyone.
• Hidden words can hide offensive comments and messages from people you don't follow (always on for under-18s). Slurs and threats can't be posted.
• No ads. We don't sell your data or track you across other apps.

Training, injury and fitness content on CourtSide is general information, not medical advice.

Terms of Service: https://app.courtsidebase.com/terms.html
Privacy Policy: https://app.courtsidebase.com/privacy.html
```

2,569 characters. Left out on purpose: Apple Health (not on Android), WHOOP
(its sign-in may still be limited to a small test group; add it once it is
open to everyone), the AI coach, paid lessons and Garmin (switched off for
members), and tournament names (trademarks; the themes use city names).

### Pictures

All in `store/google-play/`, in the sizes Google asks for
(https://support.google.com/googleplay/android-developer/answer/9866151):

- **App icon:** `icon-512.png`, the same icon as the app.
- **Feature graphic:** `feature-graphic-1024x500.png` (made by `make-banner.js`).
  Alt text (the words read aloud to people who can't see it):
  `A tennis court from above, one player on the left and an open spot on the right.`
- **Phone screenshots:** `screenshots/`, upload them in the order of their
  numbers. They show the Android app with made-up players, taken by the "Try on
  Android" workflow.

### What's new / release notes (each release, limit 500)

```text
First version of CourtSide for Android.
```

---

## B. Data safety form (ready to answer)

**Where:** **Policy and programs** → **App content** → **Data safety** →
**Start**. These answers belong to the app, not to a build: they can be
corrected any time. Checked January 1, 2027 against the privacy policy of December 31.
They match the App Store's privacy label (store/
app-store-listing.md, section 4), translated into Google's categories.

**Words Google uses:**

- **Collected**: the data leaves the phone (to CourtSide's server or a
  company working for it). At CourtSide almost everything is.
- **Shared**: handed to a **different** company for its own use. Companies
  that only work for CourtSide (Supabase for the database, Expo for alerts,
  the map's place search and weather) do **not** count as sharing.
- **Processed ephemerally**: used for a moment and thrown away, never kept.
- **Required or optional**: whether someone can use the app without giving it.

### Page 1: Data collection and security

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (everything goes over HTTPS) |
| Which methods of account creation does your app support? | **Username and password** and **OAuth** (Google sign-in). Leave others unticked. |
| Delete account URL | `https://app.courtsidebase.com/privacy.html#delete-account` |
| Do you provide a way for users to request that some or all of their data is deleted, without requiring them to delete their account? | **Yes** (people delete their own posts, messages and photos, and turning Location off deletes their spot on the map) |

### Page 2: Data types (tick exactly these)

- **Location:** Approximate location, Precise location
- **Personal info:** Name, Email address, User IDs, Phone number, Other info
- **Health and fitness:** Health info, Fitness info
- **Messages:** Other in-app messages
- **Photos and videos:** Photos, Videos
- **Audio:** Voice or sound recordings
- **Files and docs:** Files and docs
- **Contacts:** Contacts
- **App activity:** App interactions, In-app search history, Other user-generated content
- **App info and performance:** Crash logs, Diagnostics
- **Device or other IDs:** Device or other IDs

Leave unticked: Financial info (the Shop's clothes are paid for on Printful's own
page, a different company's checkout the app only opens; CourtSide never receives
the card, the address or the order), Calendar, Web browsing, Installed apps (the app only
checks on the phone whether Instagram is there, for Share; nothing is sent),
Emails, SMS, Music files, Race and ethnicity and the other Personal info
boxes, Other actions, Other app performance data.

### Page 3: For each type

Every type: **Collected: Yes**. Purposes are Google's names.

| Data type | Shared? | Ephemeral? | Required? | Purposes | What it is |
|---|---|---|---|---|---|
| Approximate location | No | No | Optional | App functionality, Personalization | The town on a profile, the rough area kept for teens while they are up to hit, the rounded point sent for the weather, courts and hits near you |
| Precise location | No | No | Optional | App functionality | An adult's spot on the map after tapping Up to hit, shown to friends until 10pm and deleted within 15 minutes of ending; checking you are at the court for "I'm playing here" (read once, not kept). |
| Name | No | No | Required | App functionality, Account management | Display name; the name Google shares at sign-in |
| Email address | No | No | Required | App functionality, Account management | Sign-in and password resets. Never shown to others. |
| User IDs | **Yes** | No | Required | App functionality, Account management, Advertising or marketing | Account ID and @handle. Shared: the @handle credits a post CourtSide reposts on its Instagram (see Photos). |
| Phone number | No | No | Optional | App functionality, Account management | A number linked in Settings, checked with a texted code. Never shown. |
| Other info | No | No | Optional | App functionality, Fraud prevention, security, and compliance | Date of birth, for the age check. Never shown. |
| Health info | No | No | Optional | App functionality | From a connected tracker (WHOOP): recovery, sleep, heart rate variability, heart rate during sessions. Food totals from a file the person picks. Private injury notes. |
| Fitness info | No | No | Optional | App functionality | Workouts and sessions, matches, streaks, the tennis profile |
| Other in-app messages | No | No | Optional | App functionality | Direct messages and group chats |
| Photos | **Yes** | No | Optional | App functionality, Advertising or marketing | Posts, chat photos, profile photos. Shared: a post left on "Let CourtSide feature this on its Instagram" may be reposted on CourtSide's Instagram. |
| Videos | **Yes** | No | Optional | App functionality, Advertising or marketing | Clips and session videos; shared as for Photos |
| Voice or sound recordings | No | No | Optional | App functionality | Voice notes, and the sound on clips |
| Files and docs | No | No | Optional | App functionality | A coach applicant's résumé |
| Contacts | No | No | Optional | App functionality, Personalization | Who follows whom (Google counts that as contacts), and Find friends: phone numbers and emails from the phone's contacts, checked and then thrown away |
| App interactions | No | No | Required | App functionality, Analytics, Personalization | Likes, saves, votes, follows, what you've seen and for how long (orders the feed, deleted after about two months), which days the app is opened (daily totals) |
| In-app search history | No | No | Optional | App functionality | Post and place searches (not saved by CourtSide, but the services' logs keep them a few days) |
| Other user-generated content | No | No | Optional | App functionality | Captions, comments, threads, replies, polls, bios, court notes, reports, coach applications |
| Crash logs | No | No | Required | App functionality | CourtSide's own error reports |
| Diagnostics | No | No | Required | App functionality | The same reports: screen, app version, phone model, Android version |
| Device or other IDs | No | No | Required | App functionality, Fraud prevention, security, and compliance | The phone's push address, and a scrambled copy of it to catch invite fraud. **Not** the advertising ID (the app has none). |

**Why Photos, Videos and User IDs say "Shared":** reposting a member's post
on CourtSide's Instagram hands it to Instagram, a different company. Apple's
label calls this "Developer's Advertising or Marketing"; Google calls it
sharing. Saying so is the safe side. If the Instagram switch is ever turned
off for everyone, change those three to **Shared: No**.

When you click **Next** on the last page, Google shows a preview of the store
page's Data safety section. Click **Submit**.

---

## C. The other App content forms

**Where:** **Policy and programs** → **App content**. Each has a **Start**
button. Checked against Google's pages on January 1, 2027. Google may show
them in another order, or ask one not listed here: send Claude a screenshot.

- **Privacy policy:** `https://app.courtsidebase.com/privacy.html`
- **App access (sign-in details):** **All or some functionality is restricted**.
  Click **Add instructions**: name `Reviewer account`, then the email and
  password of a login made for Google's checkers. **Make a new one for Google**
  (on the website, as an adult, with a few follows), so changing it never
  locks Apple's checkers out of theirs. Type the password only into Google's
  page, never into a chat or the code. In **Any other information**:

  ```text
  Sign in with email. Everything works with location off. The map is the Community tab. Tap + to find or schedule a hit, log a session or post. Nobody appears on the map unless they tap Up to hit, and then only to friends who follow each other. To delete an account: Settings > Account center > Delete account.
  ```

- **Ads:** **No, my app does not contain ads.**
- **Content rating:** click **Start questionnaire**. Email:
  `support@courtsidebase.com`. Category: **All other app types** (pick the
  social networking one instead if it is offered: it asks the same things).
  Violence, sexuality, language, controlled substances, gambling: **No** to
  each. **Can users interact or exchange content?** **Yes** (chats, comments,
  posts). **Does it share the user's location with other users?** **Yes** (the
  map, when they tap). **Can users buy digital goods?** **No** (the Shop sells
  clothes, not digital things). **Web browser or search engine?** **No**. If it
  asks: people can be blocked **(Yes)**, people and posts can be reported
  **(Yes)**, chat is checked for slurs and threats **(Yes)**. Then **Save** →
  **Next** → **Submit**. Expect a rating around "Teen" / 12+.
- **Target audience and content:** ages **13–15, 16–17 and 18 and over**
  (not under 13: the app is for 13 and up). **Could the app unintentionally
  appeal to children?** **No**. This keeps CourtSide outside Google's
  Families programme, which is for apps aimed at children.
- **Child safety standards:** required only for apps in the Social or Dating
  category (https://support.google.com/googleplay/android-developer/answer/14747720).
  CourtSide goes in **Sports**, so it should not be asked. If it is, stop and
  tell Claude: it needs a public page with our rules against child abuse
  material, and the name of a person Google can write to, which is for Robert
  to agree to.
- **News apps:** **No**.
- **Data safety:** section B.
- **Government apps:** **No**.
- **Financial features:** **My app doesn't provide any financial features.**
- **Health apps:** tick **Activity and fitness tracking** (sessions,
  workouts, heart rate from a tracker) and, if listed separately, **Sleep**
  (WHOOP's sleep on the Health page). Not a medical app. Health Connect:
  **not used** (until it is added, see 11).
- **Advertising ID:** **No** (the app does not use it; the build removes it).
- **Photo and video permissions:** should not be asked: the app uses
  Android's Photo Picker and asks for no photo permission. If it is asked
  anyway, tell Claude before answering.
- **Foreground service permissions:** should not be asked either (the app
  runs nothing in the background). If it is, tell Claude.
- **Precise location** (new: asked of every app that uses it, from January 27,
  2027, https://support.google.com/googleplay/android-developer/answer/16909972):

  ```text
  CourtSide helps tennis players find each other at a court. When an adult taps Up to hit, friends who follow each other see where they are on a map of courts, so they can meet and play, until 10pm or until they turn it off. "I'm playing here" checks once that the person is standing at that tennis court. Courts are a few hundred meters apart and often sit side by side, so an approximate location (a few kilometers) cannot tell which court someone is at or lead a friend to it. Location is read only while the app is open and only after a tap. It is never read in the background. Players under 18 share only an approximate area. The app works fully with location refused.
  ```

- **Contacts** (asked only of apps made for Android 17; ours is made for 16, so
  not yet, https://support.google.com/googleplay/android-developer/answer/16935362).
  If it appears, choose **friend matching**:

  ```text
  Find friends shows which of the person's contacts already play on CourtSide. It is optional and starts only when they tap it. Matching needs the phone numbers and emails of the whole address book, because the person does not know in advance who has an account; picking contacts one at a time cannot answer that. The numbers and emails are checked on our server and deleted at once. Nothing is saved, and no one is messaged.
  ```

- **Background location permissions:** step 9, only once court detection ships.
- **Trader status** (new: asked as the developer account is made; older accounts
  by February 1, 2027,
  https://support.google.com/googleplay/android-developer/answer/17594752):
  Google asks whether the account acts as a business ("trader"). **This is a
  legal statement, so it is Robert's to make, not Claude's.** What speaks to
  it: the account belongs to an LLC, and the app's Shop sells clothes. A
  trader's contact details and D-U-N-S number are shown to everyone on Google
  Play from March 1, 2027, which a company account shows anyway.

---

## D. For Claude: the Android facts this guide rests on

- Manifest (Dec 22, from `npx expo config --type introspect`): CAMERA,
  RECORD_AUDIO, coarse and fine location, READ_CONTACTS,
  POST_NOTIFICATIONS, VIBRATE, INTERNET, MODIFY_AUDIO_SETTINGS, and the
  picker's storage permissions capped at Android 12 (maxSdkVersion 32).
  Removed with `tools:node="remove"`: SYSTEM_ALERT_WINDOW, every
  READ_MEDIA_*, WRITE_CONTACTS, ACCESS_BACKGROUND_LOCATION, AD_ID. No
  FOREGROUND_SERVICE_* permission (expo-location's service is declared but
  has no permission, so Play asks no foreground-service question).
- **Court detection on Android** (for the location session): geofencing
  needs `ACCESS_BACKGROUND_LOCATION`, which `android.blockedPermissions` in
  app.config.js removes today. Take it out of that list and set
  `isAndroidBackgroundLocationEnabled: true` on the expo-location plugin, or
  geofences silently never fire on Android. Geofencing needs no foreground
  service. Android 11+ must ask for background separately, after
  while-in-use, and only after the prominent disclosure (step 9). The iPhone
  purpose strings that say "never tracks you in the background" must change
  in the same build.
- The JS bundle exports for Android (`npx expo export --platform android`)
  with no error (Dec 22).
- The three local modules (`modules/launch-look`, `volume-keys`,
  `workout-watch`) are Apple-only and loaded with
  `requireOptionalNativeModule`, so Android gets null and the callers do
  nothing.
- `react-native-health` is only required behind `Platform.OS === 'ios'`
  (src/features/health/appleHealth.ts).

## What the Oct 5 Android work changed (for reference)

All of it is Android-only unless it says otherwise, and the generated iPhone
project is identical to before.

- **Keyboard:** Android draws the app under the keyboard (always, in this
  Expo version) and never shrinks the window, so every page makes room for
  the keyboard itself.
- **Back button:** steps back inside a page (chat panels, Create's steps,
  setup, sheets, searches, the map's cards) instead of closing it.
- **Sign-in:** Google returns to the same address as on iPhone, with PKCE
  (a one-time code only this phone can use); password-manager autofill; a
  line for Apple-account people.
- **Photos and videos:** gestures in full-screen viewers and the photo crop;
  Android's own Photo Picker with no permission question; exact cover frames;
  rounded, croppable video; the camera's instant is mirrored like its preview.
- **Instagram Stories** straight into Instagram.
- **Alerts:** three channels, on-time delivery (migration 106), a Settings row
  when alerts are off, the in-app banner standing aside under Android's own
  windows, read chats' alerts cleared.
- **Look:** the leaning logo, Inter Bold, the launch screen's mark staying
  put, the theme's own glass colour, brand-green cursor, light status-bar
  icons over black pages and New York's navy (that one on iPhone too).
- **Instant updates** go to both platforms; crash reports name the Android
  phone.
