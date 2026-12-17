---
version: 1
slug: "app-hit-request-new-tsx"
primary_target: "app/hit-request/new.tsx"
related_targets: ["src/components/hits/HitFormE.tsx"]
---

# Schedule a hit, look E (Court and time first)

Scope: app/hit-request/new.tsx behind HIT_FORM_LOOK 'E' (src/components/hits/HitFormE.tsx). Mode: Operate (native iPhone sheet + web build). Owner: "the scheudl to hit page needs to loook alot better", then "b is a bit better, still need this to be alot better".

Task: a player posts an open hit. Decisions in order: when, where, game; level, players, who sees it and the note are rarely changed. Must keep every field and rule of today's form.

## Direction contract

THESIS: The two decisions that matter are things you can see: the court is a place on a map, the time is a slot in a week that may already have players in it. Refuses the category default of a form of labelled rows.

OWN-WORLD: CourtSide's paper ground, hairlines, ink button. The court arrives as the app's own map picture (CourtMapThumb) with the court pin; with no court yet, the nearest courts are the Courts near you map peeks. Time is a 7-day row and a 4x4 grid of hours with part-of-day words in the gutter. Flat chips (surfaceAlt), chosen = brandDim + brand ring. No shadows except the button.

STORY: Open from Community: the nearest courts as small maps, the week, the hours. Pick a court: it becomes the header map; the grid shows faces where someone already has a hit, and picking that hour offers "I'm in" when it is the quick step's twin (same start to the minute, same game, a spot free); otherwise one plain line says what to pick to join it. Game, level, players, who sees it and a note sit compactly under it. One button names the result.

MOMENT: The hour grid with faces on it, and "Marcus is up for Doubles at 9am here · I'm in".

RISKS: map pictures draw slowly on first open (stand-in shows); grid width at big text (CHROME cap); teen wording; guest prompt.

POLISH (Dec 16, final): Flexible is a quiet row under the strip, never past a sideways scroll. The minutes switch is a size down (36pt pills, 44 with reach) so the answer heading leads. Game is three flat pills; groups and the note are flat on hairlines. Nudged words use brandOn (brand, else link, else ink) so they read at 4.5:1 on every palette. Schedule shows a tick and "Scheduled · …" while the sheet closes.

seed: none (pinned)
