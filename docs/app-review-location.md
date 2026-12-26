# Location features: the case for App Review

Written Dec 22, 2026, for the first App Store build with **friends on the map** back on, **Light up courts I'm at**
and **Offer to log my sessions**. Build 29 was rejected on Dec 4 under guideline **5.1.2(i)** (sharing someone's
personal data without their permission) because of the friends map. This page has:

1. the text to paste into App Store Connect,
2. why each feature is within Apple's rules,
3. apps on the App Store that do similar things,
4. how people turn each one on and off,
5. the short screen recording Apple will want,
6. what else to change in App Store Connect.

No one can promise a pass: reviewers judge each build themselves. The features were shaped to match what App Review
has asked other apps for, listed in section 2.

---

## 1. Paste this into App Store Connect

**Where:** App Store Connect → your app → the new version → scroll to **App Review Information** → **Notes**.

> Thank you for the review of build 29. We changed how CourtSide uses location so that no one is ever shown to
> anyone without their own tap, each time.
>
> 1. Friends on the map. Off by default. The first time you tap "Up to hit" (or "I'm playing here" at a court), the
> app asks "Who can see you on the map?": Friends (only people you both follow) or No one. Your pin appears only after
> that tap, only to people you both follow, and it disappears at 10pm or when you tap Turn off. Nothing is shared when
> you open the app, move, or on a timer. Change it any time in Settings > Privacy center > Who can see you on the map.
>
> 2. Light up courts I'm at. Off by default, turned on with its own switch in Settings > Privacy center > Court
> detection, which explains it first. Only then does iOS ask for Always location. CourtSide uses region monitoring
> (circles around up to 20 nearby courts). It does not declare the location background mode and does not track a
> route. After 2 minutes at a court, the court counts one more player, with no name, photo or pin, not even to
> friends; other players see a count only once 2 or more people are there. Leaving removes you at once. Friends see
> it is you only if you tap "I'm playing here" yourself. With While Using permission it works only while the app is open.
>
> 3. Offer to log my sessions. Off by default, same page. When you leave a court after 20 minutes or more, the phone
> shows a local notification "Log your tennis at [court]?". This is worked out on the phone; nothing is sent, posted or
> shared unless you log it yourself.
>
> 4. Light it up, on Log a session. When you log a session, the app can fill in the court (from where the phone is
> when you log a session played today, read once). A switch under it, "Light it up", off the first time, makes that
> court glow gold on the map for a few days, with no name, photo, pin or count, as a public post at a court does.
> Adults only; off for anyone who chose No one.
>
> Turning a switch off stops it immediately. Location is optional: the map, courts and search all work without it.
> Location is never sold, never used for ads or tracking. Account deletion (Settings > Account center > Delete
> account) deletes everything. The privacy policy covers all three: https://app.courtsidebase.com/privacy#location
> The attached screen recording, from an iPhone, shows each step.
>
> Demo account: [the review account you already give Apple]

(About 2,000 characters; the limit is 4,000. Keep the demo-account line you already use.)

---

## 2. Why each feature is within the rules

| Apple's rule (App Review Guidelines) | What it asks | How CourtSide meets it |
|---|---|---|
| **5.1.2(i)** Data use and sharing | No sharing someone's personal data without their permission. | Friends on the map is a tap each time, only to people you both follow, gone at 10pm. Light up shares no name with anyone: only a count, and only once 2 or more people are there. Logging sends nothing. |
| **App Review's own wording to map apps** (seen in other apps' rejections) | "require users to manually check-in each time they wish to have their location displayed on a map; there should be no option to enable automatic check-ins." | Friends see you only after "Up to hit" or "I'm playing here", tapped each time. The automatic part, the court's glow and count, never shows who you are. This is the change made because of that wording. |
| **5.1.1(ii)** Permission | Consent even for anonymous data; an easy way to take it back; honest purpose strings. | Each feature has its own switch, off until turned on, and turning it off stops it at once. The location texts iOS shows were rewritten to say exactly this (the old ones said "never in the background"). |
| **5.1.1(iv)** Access | Don't push people into permissions; offer another way if they say no. | Apple's Always prompt comes only from the switch's own tap, never at launch, and with no "Not now" card in front of it. Without location the map is still searchable by place. |
| **5.1.5** Location services | Use location only when directly relevant; explain it. | Used only for courts near you, Up to hit, and the two court features, each explained on its own switch. |
| **2.5.4** Background services | Only use background abilities for what they are meant for. | No background modes at all. Region monitoring wakes the app without one (Apple's own docs). An extra "background fetch" that a package added by itself was taken back out. |
| **5.1.1(i)** Privacy policy | Says what is collected, why, for how long, how to delete. | Updated Dec 22: the "Court detection" part of the Location section. |
| **5.1.1(v)** Account deletion | Delete your account inside the app. | Already there (Account center → Delete account); arrivals at courts are deleted with it. |

---

## 3. Apps on the App Store that do similar things

- **PickledIn** (pickleball, on the App Store): automatically checks you in and out when you arrive at or leave a
  pickleball court, so players see who is playing. This is the closest one to Light up, and it goes further: it shows
  who you are, where CourtSide shows only a count.
- **Snapchat (Snap Map)**: friends see you on a map. Off by default, friends only, Ghost Mode to hide.
- **Strava (Beacon)**: shares where you are during a workout you started, with people you pick, and stops when you finish.
- **Life360**: family location with Always permission.
- **Google Maps (Timeline)**: remembers places you've been, in the background, off by default.
- **Apple Watch** (Apple's own, so not a review precedent): notices a workout and *asks* whether to record it, the
  same as "Offer to log my sessions".

What they have in common, and CourtSide copies: off until you turn it on, a clear way to turn it off, sharing only
with people you chose, and automatic detection that asks rather than posts.

---

## 4. How people turn each one on and off

| Feature | Turn on | Turn off |
|---|---|---|
| Friends on the map | Tap **Up to hit** on the map (or **I'm playing here** on a court), then choose **Friends**. | Tap **Turn off**, or Settings → Privacy center → Who can see you on the map → **No one**. It also ends by itself at 10pm. |
| Light up courts I'm at | Settings → Privacy center → **Court detection** → **Light up courts I'm at**, then allow location (Always lets it work with the app closed). | The same switch. Also: the phone's Settings → CourtSide → Location → While Using or Never. |
| Offer to log my sessions | Settings → Privacy center → **Court detection** → **Offer to log my sessions**. | The same switch. |

---

## 5. The screen recording Apple will want

A reviewer can't go to a tennis court, so Apple asks for a video when a feature needs a real place. **Record it on
your iPhone** (Control Center → the record button), at or near a court, about 1 to 2 minutes. Show:

1. Settings → Privacy center → Court detection, with both switches off.
2. Turning **Light up courts I'm at** on, and Apple's location prompts appearing straight away (choose **Change to Always Allow**).
3. The map with the court lit, and its count with no name.
4. Walking away (or turning the switch off) and the court going back.
5. Turning **Offer to log my sessions** on, and the "Log your tennis at …?" alert after leaving a court (a shorter
   stay works for the recording if you ask me for a test switch).
6. **Up to hit** on the map: the "Who can see you on the map?" choice, then **Turn off**.

Attach it in App Store Connect → App Review Information → **Attachment**.

---

## 6. Also in App Store Connect

- **App Privacy** (the "nutrition label"): make sure **Precise Location** is listed as *Linked to you*, used for
  *App Functionality*, and *not* used for tracking.
- **Version number:** 1.0 is already released, so the next one is 1.0.1 (`version` in `app.config.js`). Leave `runtimeVersion` at 1.0.0, or phones on older builds stop getting instant updates.
