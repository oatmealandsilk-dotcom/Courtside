---
version: 1
slug: "app-hit-request-new-tsx"
primary_target: "app/hit-request/new.tsx"
related_targets: ["src/components/hits/HitDraftCard.tsx","src/components/hits/HitFormParts.tsx"]
---

# Schedule a hit (full page), look C

Scope: app/hit-request/new.tsx behind HIT_FORM_LOOK 'C'. Mode: Operate (native iOS sheet, same on web).
Task: post an open hit (when, where, game, level, spots, who sees it, note) in as few taps as the defaults allow.
Constraints: every field and rule of today's page; theme slots only (six palettes); 44pt targets; big-text caps; no opacity on glass parents; words "Schedule a hit" / "Schedule".
Seed: none (pinned) — direction C named by the owner's workflow.

## Direction contract

THESIS: The hit card players will see is the form. The sheet opens on that card, drawn in Open hits' own vocabulary, and every part of it is a slot you tap; one editor opens under it. Refuses the settings-list of labelled rows and the grey summary box.

OWN-WORLD: CourtSide card (surface, hairline border, 12 corner), "Your hit" in brand, time 20/500, court 15/500 with muted miles, surface dot, ink-on-brandDim spots tag. Slots carry a dotted underline (the Dotted Break motif); the open slot turns into a brandDim token. Editors are flat on the sheet: pills on surfaceAlt, chosen in brandDim with a brand ring, rows on hairlines, no lift.

STORY: You see your hit as others will before you touch anything; each tap changes one visible thing; Schedule names the result.

MOMENT: The value you change rolls into place on the card, and Schedule turns into "Scheduled" with a tick before the sheet leaves.

MOTION: 180–220ms ease-out rolls (translate + fade on the text only), editor enters 8pt up; transforms only, Reduce Motion respected.

AVOID: boxes inside the card, kickers, shadows on chips, a dead disabled button, a second summary of the same facts.
