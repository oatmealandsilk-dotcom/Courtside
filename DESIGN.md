---
name: CourtSide
description: A tennis app that reads like a page from the same magazine as the site people joined on.
colors:
  bg: "#F8F7F2"
  bg-elevated: "#F1EFE6"
  surface: "#F4F2E9"
  surface-alt: "#E9E6DA"
  border: "#DCD6C8"
  border-strong: "#B8AF9D"
  text: "#24251F"
  text-muted: "#5D584C"
  text-faint: "#6C665A"
  brand: "#3F7049"
  brand-ink: "#FAF8F0"
  brand-dim: "#E3E7D9"
  court: "#527C56"
  clay: "#A06F53"
  hard: "#3E6982"
  grass: "#748360"
  info: "#3E6982"
  success: "#527C56"
  warning: "#957328"
  danger: "#A34D40"
  open: "#1A8147"
  overlay: "rgba(24, 32, 27, 0.5)"
typography:
  display:
    fontFamily: "system-ui"
    fontSize: "30px"
    fontWeight: 500
    letterSpacing: "-0.6px"
  title:
    fontFamily: "system-ui"
    fontSize: "22px"
    fontWeight: 500
    letterSpacing: "-0.4px"
  heading:
    fontFamily: "system-ui"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-0.2px"
  body:
    fontFamily: "system-ui"
    fontSize: "15px"
    fontWeight: 400
  body-strong:
    fontFamily: "system-ui"
    fontSize: "15px"
    fontWeight: 600
    letterSpacing: "-0.1px"
  small:
    fontFamily: "system-ui"
    fontSize: "13px"
    fontWeight: 400
  small-strong:
    fontFamily: "system-ui"
    fontSize: "13px"
    fontWeight: 600
  caption:
    fontFamily: "system-ui"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.1px"
rounded:
  sm: "8px"
  button: "12px"
  button-compact: "10px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.text}"
    textColor: "{colors.bg}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
  button-secondary:
    backgroundColor: "{colors.surface-alt}"
    textColor: "{colors.text}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text-muted}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.danger}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
  chip:
    backgroundColor: "{colors.surface-alt}"
    textColor: "{colors.text-muted}"
    typography: "{typography.small-strong}"
    rounded: "{rounded.pill}"
    padding: "7px 12px"
  chip-selected:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.brand-ink}"
    typography: "{typography.small-strong}"
    rounded: "{rounded.pill}"
    padding: "7px 12px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: "16px"
  card-feature:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "20px"
    padding: "24px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  input-pill:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.button-compact}"
    padding: "12px 16px"
  empty-tile:
    backgroundColor: "{colors.brand-dim}"
    textColor: "{colors.brand}"
    rounded: "{rounded.lg}"
    size: "56px"
---

# Design System: CourtSide

## Overview

**Creative North Star: "The Same Magazine"**

The app is the second surface of a world that began on the public waitlist page
(`public/waitlist.html`). People signed up on a cream page set in Inter at medium weight, with a
clay-and-grass wash feathering out of the top, dotted rules between sections, pill actions and
hairlines instead of boxes. The app now shares all of it: the face, the ground, the washes, the
pills, the dotted rule and the card. A screen should read like a page from the same magazine as the
site, not like the category's chrome (800-weight screen titles, all-caps eyebrows, bordered cards
stacked as page structure), which is exactly what the previous system was.

What stayed from the earlier world is the material: the six palettes and the recolour-by-slot rule,
the 4px spacing ladder, the 8/12/16/24/pill radius ladder, hairline tan borders, initials avatars
and tinted court placeholders, quiet actions. What changed is the voice on top of it. Type
is now Inter, bundled with the app, and display and title dropped from 800 and 700 to 500 with
tracking that tightens as size grows (since Oct 22 the face is the phone's own, SF Pro; see
Typography). Section breaks are dotted rules. Colour arrives as a wash,
not a fill. One shadow exists on the page: the primary action lifting on a soft shadow of its own
green. And the mark draws itself once, on the success and end cards.

Density is lower than the content would suggest. Lists are rows on hairlines, not cards; a screen
opens with its title, one muted line, and air. Colour is rare enough that a single green button is
the loudest thing on most screens.

**Key Characteristics:**
- The phone's own font (SF Pro on an iPhone) at 400/500/600, display and title at medium weight with
  tight tracking; no black weights. Inter survives only in the CourtSide wordmark (since Oct 22)
- Warm paper neutrals; never pure white or pure black in the default palette
- Hairlines separate; boxes are for the few things that are genuinely a card
- One coloured shadow on the page, in the brand's own colour, under the round create button and round
  arrow buttons only; the few genuine cards get a hairline edge
- The wash: clay low-left, brand high-right, feathered to nothing, at a screen's opening or inside a card
- Dotted rules for section breaks, drawn in strong tan at 70%
- Six complete palettes, one authored source, no literal hex in a component

## Colors

Warm, low-chroma and close in value, so the content and the wash supply the colour rather than the
chrome. The token block above is the default palette; the six palettes in `ThemeProvider.tsx`
(CourtSide, Night, Melbourne, Paris, London, New York, Clean) each fill every one
of the same slots, and the wash, the mark, the lift shadow and the dotted rule all draw from those
slots so each court arrives in its own colours.

### Primary
- **Club Green** (`brand`): Start and anything live, the round create button, Follow, the arrow on the ask field,
  the sent message bubble, ticks and switches that are on, the mark, the live dot. Muted club
  signage, not sports-brand green.
- **Green Ink** (`brand-ink`): the only colour set on Club Green. Warm off-white in the default
  palette so a filled pill stays in the paper world.
- **Dim Green** (`brand-dim`): the 56px tile behind the mark on the tip and end cards and behind the
  icon of an empty state; the quiet highlight behind a chosen reaction.

### Secondary
The four court surfaces classify; they never fill a button. The wash borrows `clay` for its warm
low-left pool and `brand` for the high-right one, so the wash is the one place clay appears at
scale.
- **Court** (`court`): the game and the success state.
- **Clay** (`clay`): warm brick; the wash's warm half.
- **Hard** (`hard` / `info`): cool blue; the Coaching tab's active tint.
- **Grass** (`grass`): desaturated lawn. `warning` is the Community tab's active tint.
- **Open Green** (`open`): Open to hit, and nothing else. The ring a
  player wears on the map, in the players list and on their card; the dot before a name (and before "You"
  on your own pin) and before "Open to hit today"; the track of the Open to hit switch on your card,
  the one switch not in the brand colour, because it is the switch that puts the green ring on.
  Fresher than the brand so it reads as "up for it now", and green on every court, New York's
  included (the one green that palette carries), because the copy promises "a green ring". Never
  a solid green pill: that is a posted hit's flag.

### Neutral
- **Ball Can Cream** (`bg`): the page and the tab bar.
- **Warm Sand** (`surface`, `bg-elevated`, `surface-alt`): three small steps up from the page. A
  card, a received bubble and a field are `surface`; a pressed inbox row is `bg-elevated`; an
  unselected chip and the secondary button are `surface-alt`.
- **Hairline Tan** (`border`) and **Strong Tan** (`border-strong`): every rule and border. Strong
  tan draws the dotted rule, the secondary button's edge and a field under press.
- **Court Ink** (`text`): all reading text, and the "All" filter chip's fill in the inbox.
- **Muted Ink** (`text-muted`) and **Faint Ink** (`text-faint`): subtitles, previews, metadata,
  placeholders. Both deepened from the previous world to match the waitlist page and hold contrast
  against the wash.

### Named Rules
**The Every-Slot Rule.** Every palette defines every colour key, and no component writes a literal
hex. Styles are authored once against the default palette and recoloured by slot at draw time; a
missing slot leaves a stray colour from the theme the screen was written in, and it looks correct
until someone picks Wimbledon. Only black-on-media surfaces (a video frame, a story) may use a
literal `#000` or `#FFFFFF`, because the picture, not the palette, is their ground.

**The Wash Rule.** Colour at scale arrives as a wash, never as a filled band. The wash is two
radial pools, clay at 42% low-left and brand at 26% high-right (both multiplied by 0.7 on a dark
palette), under a linear fade to the page colour from 35% of its height. It sits behind a screen's
opening moment (Coaching, 360px at 0.85 strength) or inside a card (tip and end cards, 260px at
0.6). It never sits under a scrolling list.

**The Surface Vocabulary Rule.** Clay, hard, grass and court classify. A surface colour on an
action is a category error.

## Typography

**Display / Body / Label Font:** the phone's own font (Oct 22, owner: "iPhone font plus
Instagram"): SF Pro on an iPhone (`system-ui`), the phone's own sans on Android, and the system
stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, …`) in a browser. A system font
takes its weight from `fontWeight`, so one family name serves every weight; Android sets 600 as 500
because Roboto has no semibold. Inter stays bundled for one thing only, the CourtSide wordmark
(`wordmarkFont`, and `black` for the share overlays). The `font(weight)` helper in
`src/theme/index.ts` returns both `fontFamily` and `fontWeight`, and is the only sanctioned way to
set a weight.

**Character:** lighter than it was. Hierarchy still comes from size and weight, but the top of the
scale is medium, not black, and it tightens as it grows. A 30px title at 500 with -0.6px tracking
reads as set, not shouted. SF Pro already tightens itself as it grows (its optical sizes), so it
takes about 60% of the tracking Inter needed; the values below are the code's.

### Hierarchy
- **Display** (500, 30px, -0.6px): a screen's own title, once per screen, at the top of the
  header with 24px above it.
- **Title** (500, 22px, -0.4px): section heads ("Coaches"), the tip and end card titles, sheet
  titles. The Coaching lead ("Ask a coach.") is this style at 24px.
- **Heading** (600, 17px, -0.2px): the head of a grouped list. (An empty state's headline is the
  same size at 500; see Empty State.)
- **Body** (400, 15px): posts, threads, bubbles at 21px line height. Names in rows are body at 500
  and 16px; a field's text is 16px so iOS does not zoom it.
- **Body Strong** (600, 15px, -0.1px): button labels, prices (tabular numerals), anything found while
  scrolling.
- **Small** (400, 13px) and **Small Strong** (600, 13px): subtitles under titles, previews,
  timestamps, links inside cards. Subtitle and card body run at 19px line height.
- **Caption** (600, 11px, +0.1px): stamps and tile labels; the only tracked-out style.

### Named Rules
**The Medium Top Rule.** Nothing above 17px is set heavier than 500. A screen title at 700 or 800
is the previous world and reads as the category's chrome.

**The Tight Top Rule.** Tracking tightens as size grows (-0.6 at 30, -0.4 at 22, -0.2 at 17,
-0.1 at strong body) and opens only at caption size.

**The No-Kicker Rule.** No all-caps eyebrow sits above a heading. A screen opens with its display
title and one muted line beneath it; a section opens with a title and one muted line beneath it.
Uppercase caption survives only as a stamp inside content (a thread's date stamp at 11px, +0.6px)
or as a tile label, never as a lead-in to a heading.

## Layout

A single measured column. On the phone it is the screen with 16px side padding; the header carries
24px above the title and the title's subtitle sits 4px beneath it. On a computer the column is
capped at 700px for a page (630px for the feed beside its rail) with a 220px sidebar (76px
compact); a card caps at 520px and centres.

Spacing runs on a 4px base through 8, 12, 16, 24, 32 and 48. Rows on a hairline carry 15px or 16px
of vertical padding and 12px between avatar and words; the words own the hairline, so it runs from
the text's left edge, not the picture's. A section is a title, a 4px gap, one muted line, then 8px
before its rows. Section breaks are a dotted rule with 24px above and below.

Lists are rows on hairlines, not stacked cards. A screen's structure is type and air; a bordered
container appears only when the thing is genuinely a card (tip, end, apply, a received bubble).

### Named Rules
**The Rows-Not-Boxes Rule.** A list item is a row on a hairline. Wrapping list items in bordered
cards is the previous world. On a page with side padding, `plainList`
(`src/components/plain/settingsCard.ts`) lets the rows' lines run to the edge while their words start
on the page's own margin. A section's title is Body Strong in ink, not small and grey.

**The Label-Above Rule.** A figure sits under its small grey label, about three across, no tile
behind it.

**The One Column Rule.** Past the column cap, extra width stays empty or becomes the rail; it never
widens the reading measure.

## Elevation & Depth

Flat, with one exception. Depth on the page is a hairline and a half-step of surface warmth. The
exception lifts on a soft shadow in its own colour (`shadowColor: brand, opacity 0.28, radius 10,
offset 0/5`): the round create button, the ask field's arrow and the thread's send button.
Because the shadow is the brand colour, it recolours with the palette and reads as a glow rather
than a drop.

Grouped lists and the few genuine cards are the second exception (`lift` in `src/theme/index.ts`,
on about thirty screens): a soft, wide, warm-neutral shadow, `0px 2px 10px rgba(42, 36, 24, 0.045)`,
so a box a shade lighter than the page reads as sitting on it rather than as a smudge. It is written
as CSS `boxShadow`, not `shadowColor`/`shadowOpacity`, because on an iPhone the old props are cut
off by the `overflow: 'hidden'` every grouped list needs for its rounded corners. It is faint by
design (softened Oct 2: on the cream and city courts the cards stood out too much) and all but
disappears on a dark court, which is right. It never makes a card look important; it only seats it.

Things that float over the page rather than sit on it (a sheet, a toast, the upload bar, a
long-press menu, a control over video) keep a neutral black shadow, as before; they are overlays,
not page elements.

### Shadow Vocabulary
- **Lift, small** (`0 5px 10px {brand} @ 0.28`): the round create button and round arrow buttons.
- **Grouped-list lift** (`lift`: `0 2px 10px rgba(42, 36, 24, 0.045)`): grouped lists (the Settings
  look) and genuine cards. Neutral and barely there; the page's only non-brand shadow.
- **Overlay** (`0 6px 16px #000 @ 0.18` and kin): sheets, menus, toasts, the upload bar. Not page
  elements.

### Named Rules
**The One Shadow Rule.** On the page, only the round create and arrow buttons cast a coloured
shadow. The primary button is flat ink. A grouped list or a genuine card may sit on the shared `lift` and
nothing heavier; rows and fields get a hairline. Any other shadow on a card to
make it look important is a defect.

## Shapes

Roundness scales with the thing: 8px on small marks, 12px on fields and tiles, 16px on cards and the
brand-dim tile, 20px on the feature card (tip, end) and message bubbles (with a 6px corner on the
speaking side), 24px on sheets. Buttons take 12px at full size and 10px
compact, search boxes 10px, everywhere (`buttonShape`, `inputCorner`). Fully round is for circles (faces, the create and send buttons, icon buttons), chips,
switches and small tags.

Rules are hairlines (`StyleSheet.hairlineWidth`) in Hairline Tan. Section breaks are a dotted rule:
1px dotted, Strong Tan at 70% opacity. Cards carry a 1px border; without it the warm surfaces
collapse into one another.

### Named Rules
**The One Corner Rule.** A button with words on it has a 12px corner at full size and 10px compact. A page
never writes its own number: it takes `buttonShape`. A pill-shaped button next to a square one is a
defect, and so is a second height for the same job.

**The Dotted Break Rule.** A break between sections of one screen is a dotted rule, never a solid
one and never a band of surface colour.

## Components

### Buttons
- **Shape:** a rounded rectangle (`buttonShape`). Full size is 44px tall, 12px corners, with a 15px
  label (48px when it is the one action at the foot of a page or sheet); compact is 34px tall, 10px
  corners, with a 14px label. Those are the only sizes.
- **Primary:** ink: Court Ink fill, page-colour label, no shadow. One per screen. Disabled is a quiet
  grey fill, not a faded button. Green is kept for Start and live, Follow, and things that are on.
- **Compact, beside something** ("Join", "Ask", "Accept", "Edit", "Add photo", "Remove"): Warm Sand alt
  fill, Court Ink label, no outline. Never a column of filled ink buttons, and never a green outline.
  The one exception is "Log it" on the Session sheet, which is soft green because the owner asked for
  it to stand out (Dec 15).
- **Secondary:** Warm Sand alt fill, Court Ink label, no border, no shadow: the compact button at full size.
- **Ghost:** transparent, Muted Ink label. Also appears as a bare Small Strong link ("Back to the
  top", "See everyone's tips and vote →") centred under a primary button.
- **Danger:** transparent, Danger red label and border; destructive actions are outlined, never
  filled.
- **Press:** scales to 0.97; loading keeps the label and adds a court spinner in the label colour.
- **Word and icon buttons** ("See all", a ×, a face and a name): `Press`. Dims at once under the
  finger and eases back over 160 ms as it lifts. Rows in a list take the Warm Sand alt tint instead.
  Nothing that can be tapped is ever silent.
- **Copy:** the button itself says "Copied" with a drawn tick for a beat (`CopyMark`), in a width that
  never changes. No toast.
- **Round icon button:** 38px (arrow, send) or 50px (create), Club Green, Green Ink glyph, the small
  lift shadow.

### Chips
- **Unselected:** Warm Sand alt fill, Muted Ink label, Hairline Tan border, 7px/12px.
- **Selected:** Club Green fill and Green Ink label by default; a caller may pass a tint (the inbox
  filter uses Court Ink so the row of chips stays quiet next to the green create button).

### Cards / Containers
- **Standard card:** `surface`, 16px corners, 1px Hairline Tan, 16px padding.
- **Feature card (tip, end, success):** `surface`, 20px corners, 1px Hairline Tan, 24px padding,
  16px gap, max 520px, `overflow: hidden` so the wash inside it clips to the corners. Layout is
  the waitlist's: a 56px brand-dim tile with the mark, title at 22/500, one Small body at 19px
  line height, a field if it asks for something, one primary button, one ghost link.
- **Rows:** no container; a hairline above each row after the first.
- **Hit card** (`HitCard`, Oct 7): `surface`, 20px corners, the soft lift, 16px padding. Head: the
  poster's 40px face, the name (Club Green "Your hit" on your own), the time at 20/500, and the
  paper plane and flag as bare Faint Ink icons that only show a disc when pressed. Then the court
  as a line of its own (a 26px brand-dim tile with the court glyph, the name at 15/500 wrapping to
  two lines, the distance muted and held to the name's last word so it never sits alone), and the
  game and level on one Small line with the room left as a small 6px-cornered tag at its end: ink
  on Dim Green ("1 spot left"), or empty with a Strong Tan hairline and Muted Ink ("Full"), since a
  grey fill is all but Dim Green on the cream and Melbourne courts. A tag is not a pill, because it
  cannot be pressed. Under a hairline, who's in as overlapping 26px faces and words ("You and Sam
  are in"), then one 38px button: primary "I'm in", secondary "Chat", or "Call off" as an outline in
  Hairline Tan with the word in Danger red. Your own hit with people in it has two: who's in takes
  the first line in full ("Sam, Marcus and Priya are in") and Chat and Call off share the second,
  equal widths. A full hit you are not in has no button and a muted time. Lists show yours first,
  then open, then full.

### Inputs / Fields
- **Field:** `surface` fill, 1px Hairline Tan, 12px corners, 16px/12px padding, 15px text.
  Multiline fields set a min height (96px on the tip card).
- **Search box:** `inputCorner`: Community's 10px corner on every page and sheet, the glyph first, the
  words muted. Never a grey well on one page and an outline on the next.
- **Ask field:** the same corner, 16px text, 52px min height, with a round green arrow inside. Press
  darkens the border to Strong Tan.
- **Thread composer:** a fully round field with a 38px round send button that only lifts when there is text.
- **Post field** (`PostHitField`: Community's "Looking for a hit?", a court page's "Play here?"):
  Coaching's question box again, the hit glyph at its start in brand and the round green arrow at
  its end; it opens the hit form. It heads every Open hits list, in place of a small link beside the
  title; with none open, the section's muted line says so and one Small line under the field says
  what happens next.

### Lists that change
- A row that is taken away (unblocked, undone, answered) folds shut and the rest glide up (`FoldList`);
  after the last one, the empty note comes in its place.
- An answer that opens under its row glides open and its arrow turns with it (`Collapse`,
  `FoldChevron`). With Reduce Motion on, both simply happen.

### Navigation
- **Phone:** four tabs on Ball Can Cream under a hairline, labels at 10.5px Small Strong in Faint
  Ink. The active tab takes a tint: brand for Home and Profile, `info` for Coaching, `warning` for
  Community. A 50px round green create button sits in the centre and shrinks to 0.86 as the bar
  ducks on scroll.
- **Computer:** a 220px sidebar (76px compact) replaces the bar; the active item sits on `surface`.
- **Header:** back chevron, display title, one Small muted subtitle; on a pushed screen the title
  compacts to Title size beside the chevron.

### The Soft Tint
A few alerts in Notifications wear a pale gradient while new (`SpecialTint`: green at 20%, a city court's own
brand there, thinning into gold at 12%, in a rounded row), and lead the New section. Only good news about you or your people that does not come every
day (`features/notifications/special`): your week, your group's kept week (words alone, 20 in from the edge, its faces at the right), someone in for your hit, someone who joined from your link. Never
likes, plain follows or bad news. The next time the page opens they are rows like the rest.

### The Wash (signature)
`Wash` in `src/components/Wash.tsx`: an SVG of two radial gradients (clay low-left, brand high-right)
under a vertical fade to the page colour, absolutely positioned at the top of its parent and
non-interactive. `Screen` takes `wash` to place it behind the header (360px, 0.85); the feature
card places it inside itself (260px, 0.6). It reads the theme, so the four slam palettes wash in
their own court colours and Night pulls the opacity to 70%.

### The Drawn Mark (signature)
`MarkDraw`: the CourtSide mark as strokes, drawing itself in when a success or end card appears:
court outline over 640ms, then the net at 360ms, then the post at 540ms, on an exponential ease-out
(`cubic-bezier(0.22, 1, 0.36, 1)`). It is the one authored moment on those cards. Under Reduce
Motion it appears already drawn. Sits in the 56px brand-dim tile at 30px.

### The Live Dot (signature)
`LiveDot`: an 8px brand dot with a ring that leaves it every 1.8s (scale to 2.8, fading from 55%),
the waitlist scoreboard's "in play" mark, for anything still waiting on a person ("Awaiting a
coach"). Still under Reduce Motion.

### The Promise (signature)
`PromiseMark`: a practice group's weekly promise, drawn at its size. Each day is a seventh of the
ring, so only all seven close it; the disc widens 9px a day. Held to make it (`HoldToPromise`, 1s
for one day up to 2.8s for seven, a firmer tap with each day), it finishes with one to three thin
rings that leave it, further for more days and never over the words. The same mark shows the week
once it is kept (`KeptPromise`). One day is a small promise, never a poor one: the days not
promised are not drawn.

### The Open Ring (signature)
Open to hit, on the map (`markers.ts`) and on a card (`OpenRing`): the face, a gap, then a 2.5px
`open` ring. Switched on, the ring draws itself clockwise from the top (0.75s), the face pops once,
and a soft halo breathes out from it every 2.8s, each pin on its own beat. Off, the ring unwinds
and the halo fades. Only a real switch from off to on pops the face; a pin that appears already
open never does. A plain pin is calm by contrast: the face in a page-coloured ring, and your own
pin carries a small "You" tag; open, a green dot slides in before it and "· Open to hit" after it,
the same idiom as everyone else's name tag. Reduce Motion: the ring fades in whole and the halo
holds still.

### Empty State
The "no boxes" look (Nov 28, owner; `EmptyState` spot 3, `features/noBoxes`): no tile. A quiet mark,
the Ionicon at 28px (32px when the note is the whole page) in Faint Ink, or the CourtSide mark at
30px in Strong Tan when no icon is given; then a 17px/500 headline (28px when it is the page), one
muted line at 14px/20px capped at 340px, all centred, and the way out as the compact ink button
24px under it. 48px of vertical air unless a page around it places it. The 56px brand-dim tile
described in earlier versions belongs to the feature card (tip, end, success), not to empty
states.

### Court Placeholders
Unchanged from the previous world: avatars are initials on one of six muted tints chosen from the
handle; media with nothing loaded is a tinted court card. No binary imagery ships.

## Do's and Don'ts

### Do:
- **Do** set weight through `font('500')` and the typography scale; never a bare `fontWeight`.
- **Do** open a screen with its display title and one muted line, with the wash behind it only if
  it is that screen's opening moment.
- **Do** build lists as rows on hairlines with the line starting at the words.
- **Do** break sections with `DottedRule`.
- **Do** keep the lift shadow to the primary action and round brand buttons, in the brand colour.
- **Do** use the feature card (tile, title, body, one button, one link, wash inside) for success and
  end moments.
- **Do** take every colour from the theme so all six palettes keep working.
- **Do** give every animated flourish a Reduce Motion path that lands on the finished state.

### Don't:
- **Don't** set a title at 700 or 800, or use a display size above 30px on a screen title.
- **Don't** put an all-caps kicker or eyebrow above a heading.
- **Don't** put the wash under a scrolling list, or on every screen by default.
- **Don't** add a neutral or black shadow to anything that sits on the page.
- **Don't** stack bordered cards as page structure.
- **Don't** write a literal hex in a component outside a black-on-media surface.
- **Don't** use a court surface colour (clay, hard, grass, court) as an action colour.
- **Don't** ship imagery or an icon font; the mark is drawn, icons are vector, avatars are initials.
