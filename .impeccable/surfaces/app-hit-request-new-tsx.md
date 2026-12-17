---
version: 1
slug: "app-hit-request-new-tsx"
primary_target: "app/hit-request/new.tsx"
related_targets: ["src/components/hits/HitForm1.tsx", "src/components/hits/WhenWheel.tsx", "src/components/hits/WhenWheel.web.tsx", "src/components/hits/HitFormE.tsx"]
---

# Schedule a hit, look 1 (Ready to go)

Scope: app/hit-request/new.tsx behind HIT_FORM_LOOK '1' (src/components/hits/HitForm1.tsx, the wheels in WhenWheel.tsx / .web.tsx). Replaces look E for admins. Mode: Operate (native iPhone sheet + web build). Owner, Dec 17: "1 is best show all screens in 1 like the drop downs", "For the find a hit I like the apple dropdown more where you scroll on their thing for time etc", "Or something more like that in our way. The other stuff are good"; earlier "gotta be intuitive and good uiux". Approved mocks: ~/Desktop/CourtSide-Schedule-Hit-10/1-flow/.

Task: a player posts an open hit in two taps. Every field and rule of today's form stays.

## Direction contract

THESIS: The sheet already knows the answer (your last hit, your court, your game), so it opens filled in; each line is a sentence you can tap to change. Refuses the category default of an empty form of labelled rows.

OWN-WORLD: CourtSide's paper ground, hairlines between lines, ink Schedule button. An open line gets a soft bgElevated ground and a brand icon; its choices unfold under it (Collapse), the other lines shrink to one row and stay. Chosen = brandDim + brand ring or the brand tick disc. No shadows except the button.

STORY: Open: When, Where, Game, Who can join, Add a note, each one line with a quiet second line. Tap When: a day wheel and a time wheel (15 minutes, 6am to 10pm, two weeks) turn in place under a brandDim band; the line and the button follow as they turn. Where: search, your courts, the nearest with distance, courts and lights, Flexible last. A hit already up at that court within the hour, same game, a spot free: "Join Priya's hit instead?" with I'm in above Schedule.

MOMENT: Turning the time wheel and watching "Schedule · Tomorrow 6pm" change under your thumb.

RISKS: wheel inside a scrolling sheet (nested scroll); big text (wheel rows capped at CHROME); Night/city palettes (ground is bgElevated); web wheel needs mouse wheel, drag and arrow keys.

seed: none (pinned)
