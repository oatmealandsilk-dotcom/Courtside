import type { HitRequest, User } from '@/data/types';
import { hitShort } from '@/features/hits/format';
import { isClosedCourt, type Court } from '@/features/players/courts';
import { initials } from '@/lib/format';
import { faceAt } from '@/lib/smallCover';
import { quietTintFor } from '@/components/ui/Avatar';
import { colors, withAlpha } from '@/theme';
import { LESS_AI } from '@/theme/look';
import { surfaceKind } from '@/features/places/courtSurface';
import { PLAYED_TODAY_GLOW, playedDot, playedFade, playedLight, playedLook, playedShort, playedTodayTone, type PlayedDay, type PlayedLook } from '@/features/places/playedToday';

/**
 * A court pin's colour by what it is played on (Oct 24, owner: "the courts near me hard grass
 * clay"): hard blue, clay orange, grass green, turf, carpet and synthetic a neutral grey. A court
 * the map says nothing about keeps the court colour. Read on each draw, so it follows the theme.
 */
export function courtTone(court: Court): string {
  if (!LESS_AI) return colors.court;
  const kind = surfaceKind(court.surface);
  return kind === 'hard' ? colors.surfaceHard : kind === 'clay' ? colors.surfaceClay : kind === 'grass' ? colors.surfaceGrass : kind ? colors.surfaceOther : colors.court;
}

/*
 * The pins, as HTML: MapLibre draws markers as DOM, in the browser and
 * inside the phone's web view alike, so one builder serves both.
 */
const FONT = "font:600 11px -apple-system,BlinkMacSystemFont,system-ui,sans-serif";

/**
 * A picture address made safe to sit inside url('…') in a style attribute
 * (security review, Oct 5): https only, and nothing in it can end the
 * string, the url( ) or the attribute. A player writes their own avatar
 * address, and these pins are HTML, so a crafted one could otherwise run
 * script on everyone who sees their pin. Anything else: no picture.
 */
const safePicture = (url?: string): string => {
  if (!url || url.length > 2000 || !/^https:\/\/[^\s]+$/i.test(url)) return '';
  const encoded = url.replace(/['"()\\<>]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
  // Last, so the parser reads "&amp;" back as the address's own "&" and never meets an entity of the sender's.
  return encoded.replace(/&/g, '&amp;');
};

const face = (user: User, size: number) => {
  const picture = safePicture(user.avatarUrl && faceAt(user.avatarUrl, size));
  const fill = picture ? `background-image:url('${picture}');background-size:cover;` : `background:${quietTintFor(user.avatarSeed)};`;
  return `<div style="width:${size}px;height:${size}px;border-radius:999px;${fill}color:${colors.text};${FONT};display:flex;align-items:center;justify-content:center">${picture ? '' : esc(initials(user.name))}</div>`;
};

/** How long ago someone last shared where they are, as short as a map label wants: "now", "12m", "3h", "2d", "5w". */
/**
 * The same, as words for a list row beside a distance ("0.9 mi · 12m ago",
 * "just now"): "12m" alone next to miles reads as metres.
 */
export function agoLabel(iso?: string): string {
  const short = agoShort(iso);
  return !short ? '' : short === 'now' ? 'just now' : `${short} ago`;
}

export function agoShort(iso?: string): string {
  if (!iso) return '';
  const minutes = Math.max(0, (Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 5) return 'now';
  if (minutes < 60) return `${Math.floor(minutes)}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))}d`;
  return `${Math.floor(minutes / (60 * 24 * 7))}w`;
}

/**
 * How a lit court moves (litCourtPinHtml), only while it is one of the liveliest (cs-lit-run). Every look:
 * the glow breathes (warm 3.2 s, lit 2.6 s, hot 1.8 s a breath) and a hot court sends a thin ring out in its
 * own shape (2 s). A: the light on the court drifts through it as a slow, soft gradient of its own colours
 * (LIT_FLOW: drift, breathe or wave; see litFlowLayer), never a flash. B: the ring's light goes round (5.5 s,
 * 3.6 s, 2.2 s a turn). C: the card floats up and down over its spot, its shadow on the ground shrinking as it
 * rises (2.6 s, hot 1.8 s), a sweep crosses it, and a pulse goes out on the ground (3.2 s, 2.4 s, 1.7 s).
 * Transform and opacity only, each on its own layer, so the compositor runs them off the main thread; every
 * loop ends exactly where it starts. Still with Reduce Motion, and for the rest.
 *
 * A's flows (Oct 28, owner: "the flash, should be more of a gradient change then a actual flash. It should
 * feel more like a loading screen"):
 *  drift: a wide gradient (light, the brand, a touch deeper, and back) slides slowly across the court on a
 *     diagonal, at one even pace with no end to it (8 s, 6.5 s, 5 s a turn).
 *  breathe: the whole court eases from its lit gradient to a deeper one and back (4.6 s, 3.9 s, 3.2 s a way).
 *  wave: one wide, soft band of the court's lighter colour glides across, then a calm stretch (4.2 s, 3.8 s,
 *     3.4 s a pass).
 */
export const LIT_CSS = `
.cs-lit-glow{transform:scale(1);opacity:.92}
.cs-lit-sheen{transform:translateX(-110%);opacity:0}
.cs-lit-wave,.cs-lit-ground,.cs-lit-tide{opacity:0}
.cs-far .cs-lit{scale:1}
.cs-lit-a{--cs-rim:1.5px;--cs-gap:1px}
.cs-close .cs-lit-a{--cs-rim:3px;--cs-gap:2px}
.cs-lit-run .cs-lit-glow{animation:cs-lit-breathe 2.6s ease-in-out infinite alternate}
.cs-lit-run.cs-lit-1 .cs-lit-glow{animation-duration:3.2s}
.cs-lit-run.cs-lit-3 .cs-lit-glow{animation-duration:1.8s}
@keyframes cs-lit-breathe{0%{transform:scale(.84);opacity:.6}100%{transform:scale(1.12);opacity:1}}
.cs-lit-run .cs-lit-sheen{animation:cs-lit-sheen 4.4s cubic-bezier(.45,0,.25,1) infinite}
.cs-lit-run.cs-lit-2 .cs-lit-sheen{animation-duration:3.4s}
.cs-lit-run.cs-lit-3 .cs-lit-sheen{animation-duration:2.4s}
@keyframes cs-lit-sheen{0%{transform:translateX(-110%);opacity:0}8%{opacity:1}46%{transform:translateX(330%);opacity:1}50%,100%{transform:translateX(330%);opacity:0}}
.cs-lit-run .cs-lit-drift{animation:cs-lit-slide 6.5s linear infinite}
.cs-lit-run.cs-lit-1 .cs-lit-drift{animation-duration:8s}
.cs-lit-run.cs-lit-3 .cs-lit-drift{animation-duration:5s}
.cs-lit-run .cs-lit-band{animation:cs-lit-slide 3.8s linear infinite}
.cs-lit-run.cs-lit-1 .cs-lit-band{animation-duration:4.2s}
.cs-lit-run.cs-lit-3 .cs-lit-band{animation-duration:3.4s}
@keyframes cs-lit-slide{0%{transform:translateX(-33.33333%)}100%{transform:translateX(0)}}
.cs-lit-run .cs-lit-tide{animation:cs-lit-tide 3.9s cubic-bezier(.45,0,.55,1) infinite alternate}
.cs-lit-run.cs-lit-1 .cs-lit-tide{animation-duration:4.6s}
.cs-lit-run.cs-lit-3 .cs-lit-tide{animation-duration:3.2s}
@keyframes cs-lit-tide{0%{opacity:0}100%{opacity:1}}
.cs-lit-run .cs-lit-spin{animation:cs-lit-spin 3.6s linear infinite}
.cs-lit-run.cs-lit-1 .cs-lit-spin{animation-duration:5.5s}
.cs-lit-run.cs-lit-3 .cs-lit-spin{animation-duration:2.2s}
@keyframes cs-lit-spin{to{transform:rotate(360deg)}}
.cs-lit-run.cs-lit-3 .cs-lit-wave{animation:cs-lit-wave 2s cubic-bezier(.2,.7,.3,1) infinite}
@keyframes cs-lit-wave{0%{transform:scale(1);opacity:.9}100%{transform:scale(1.55);opacity:0}}
.cs-lit-run .cs-lit-bob{animation:cs-lit-bob 2.6s ease-in-out infinite alternate}
.cs-lit-run .cs-lit-shade{animation:cs-lit-shade 2.6s ease-in-out infinite alternate}
.cs-lit-run.cs-lit-3 .cs-lit-bob,.cs-lit-run.cs-lit-3 .cs-lit-shade{animation-duration:1.8s}
@keyframes cs-lit-bob{0%{transform:translateY(0)}100%{transform:translateY(-5px)}}
@keyframes cs-lit-shade{0%{transform:scale(1);opacity:1}100%{transform:scale(.7);opacity:.55}}
.cs-lit-run .cs-lit-ground{animation:cs-lit-ground 2.4s cubic-bezier(.2,.7,.3,1) infinite}
.cs-lit-run.cs-lit-1 .cs-lit-ground{animation-duration:3.2s}
.cs-lit-run.cs-lit-3 .cs-lit-ground{animation-duration:1.7s}
@keyframes cs-lit-ground{0%{transform:scale(.4);opacity:.95}100%{transform:scale(1.9);opacity:0}}
.cs-still .cs-lit-run [class*="cs-lit-"]{animation:none!important}
`;

/**
 * Played here today (features/places/playedToday): the halo behind the court breathes very slowly, a
 * change of light only (7 s each way, opacity alone, so the compositor runs it); still with Reduce Motion.
 * Kept out of MAP_PIN_CSS (which keys the card's saved pictures) while switched off.
 */
const TODAY_CSS = `
.cs-today-glow{animation:cs-today 7s ease-in-out infinite alternate}
@keyframes cs-today{0%{opacity:.5}100%{opacity:1}}
.cs-still .cs-today-glow{animation:none}
`;
/** How much smaller a court played on today is drawn zoomed out (below FAR_ZOOM): as a lit one, where a quiet court goes to .72. */
export const PLAYED_FAR = 1;
/**
 * The looks after 'today' (PLAYED_LOOK, Dec 14): the same slow breath, a little shallower so the wider glow never fades to
 * nothing, and zoomed out the court steps down only as far as a lit one does (PLAYED_FAR). Only the court is bigger: its
 * words stay the size a quiet court's are there (.72), and its "+2" badge is scaled back to full size, as everywhere.
 */
const PLAYED_CSS = `
.cs-played .cs-today-glow{animation-name:cs-played}
@keyframes cs-played{0%{opacity:.68}100%{opacity:1}}
.cs-still .cs-played .cs-today-glow{animation:none}
.cs-far .cs-court.cs-played{transform:scale(${PLAYED_FAR})}
.cs-far .cs-court.cs-played:active{transform:scale(.79)}
.cs-far .cs-court.cs-played .cs-hits{scale:1.19;translate:-1px -1px}
.cs-far .cs-played .cs-court-tag,.cs-far .cs-played .cs-court-name{scale:${(0.72 / PLAYED_FAR).toFixed(3)};transform-origin:0 0}
`;

/**
 * Styles the pins share, and what the map's zoom switches on: court names
 * once you are down at street level. The canvases put "cs-close" on the
 * map when zoomed in that far, "cs-far" when far out, and "cs-short" below
 * zoom 12, where players' names drop their "· 2h" (SHORT_ZOOM: the pin
 * engine leaves them less room there). "cs-hit" on a pin: an open hit
 * folded into it, zoomed out (a small dot, pinEngine). "cs-hits": a court's
 * "+2" open hits badge, scaled back to full size where cs-far shrinks its
 * court (to .72, a lit one to .84), so its number stays readable; on a small
 * court it also steps 4 px out (up and to the left: it sits on the court's top
 * left), so it covers no more of the court than up close. The "cs-hit" dot
 * sits on the same corner, under the badge, which already counts that hit.
 * "cs-quiet" on the still card: no pin takes a tap (the card does), and its pins settle in
 * with a 4 px drop as they fade (cs-drop), as the map fades in under them.
 *
 * Open to hit is a class on a pin's own marker element (OPEN_CLASS), not a
 * redraw, so switching it on or off animates: the green ring draws itself
 * round the face, a soft halo starts to breathe out from it (slowly, each
 * pin on its own beat), and a green dot slides in before the name (on your
 * own pin, "You · Open to hit"). Only a real change from off to on also
 * gives the face one small pop (JUST_OPEN_CLASS, put on for a moment by
 * the pin engine): a pin that appears already open, or is redrawn, never pops.
 * Off, it all eases back; the ring's ends go square as it unwinds, so it
 * never leaves a round dot behind. With Reduce Motion on ("cs-still" on the
 * map, set from the app's one switch, lib/useReducedMotion, which since
 * Oct 5 says no everywhere), only fades: the ring appears whole, the halo stays still.
 *
 * "cs-nn" on a player's pin: their name makes way for a face or a name
 * beside it (pinEngine's names()), fading out, and back as you zoom in.
 * "cs-spot": the small court mark in the middle of a ring of players at a
 * court whose own pin is not on the map, never in the way of a tap.
 * "cs-anchor" on a court: a ring of players fans round it, so its name and
 * its "3 playing" make way (the ring says it).
 *
 * A face-stack (pinEngine, a group a step or two from splitting): faces
 * peek out behind the leader's ("cs-pf"), fanned out by the marker's
 * --cs-pv, so as you zoom in they spring a little further apart in place.
 * A face leaving a gathered pin springs out ("cs-spring": a little past its
 * spot and back, growing to full size). Reduce Motion: no spring, no glide.
 */
export const MAP_PIN_CSS = `
.cs-court-name{display:none}
.cs-close .cs-court-name,.cs-court.cs-on .cs-court-name{display:block}
.cs-court-nm{display:none}
.cs-close .cs-court-nm,.cs-court.cs-on .cs-court-nm{display:inline}
.cs-far .cs-court.cs-live{transform:none}
.cs-far .cs-court{transform:scale(.72)}
.cs-far .cs-court:not(.cs-live) .cs-hits{scale:1.39;translate:-4px -4px}
.cs-far .cs-lit .cs-hits{scale:1.19}
.cs-pin{transition:transform .15s ease-out}
.cs-pin:active{transform:scale(.94)}
.cs-reach::before{content:"";position:absolute;top:-11px;right:-11px;bottom:-11px;left:-11px}
.cs-disc{position:relative;flex:none}
.cs-halo-wrap{position:absolute;inset:0;opacity:0;transition:opacity .5s ease;pointer-events:none}
.cs-open .cs-halo-wrap{opacity:1}
.cs-halo{position:absolute;border-radius:999px;opacity:0;animation:cs-pulse 2.8s cubic-bezier(.22,.61,.36,1) infinite;animation-play-state:paused}
.cs-open .cs-halo{animation-play-state:running}
@keyframes cs-pulse{0%{transform:scale(1);opacity:.5}70%{opacity:0}100%{transform:scale(1.9);opacity:0}}
.cs-ring{position:absolute;left:0;top:0;transform:rotate(-90deg);overflow:visible;pointer-events:none}
.cs-ring circle{opacity:0;stroke-linecap:butt;transition:stroke-dashoffset .42s cubic-bezier(.4,0,.2,1),opacity .2s ease .22s}
.cs-open .cs-ring circle{stroke-dashoffset:0;opacity:1;stroke-linecap:round;transition:stroke-dashoffset .75s cubic-bezier(.65,0,.35,1),opacity .1s ease}
.cs-just-open .cs-disc{animation:cs-pop .55s ease-out}
@keyframes cs-pop{0%{transform:scale(1)}30%{transform:scale(1.08)}62%{transform:scale(.99)}100%{transform:scale(1)}}
.cs-dot{display:inline-block;width:0;height:7px;margin-right:0;border-radius:4px;vertical-align:1px;transition:width .3s ease,margin-right .3s ease}
.cs-open .cs-dot{width:7px;margin-right:4px}
.cs-tag-open{display:inline-block;overflow:hidden;white-space:nowrap;vertical-align:top;max-width:0;opacity:0;transition:max-width .45s cubic-bezier(.2,.8,.2,1),opacity .12s ease}
.cs-open .cs-tag-open{max-width:90px;opacity:1;transition:max-width .45s cubic-bezier(.2,.8,.2,1),opacity .25s ease .14s}
.cs-playing .cs-halo-wrap{opacity:1}
.cs-playing .cs-halo{animation-play-state:running}
.cs-playing .cs-ring circle{stroke-dashoffset:0;opacity:1;stroke-linecap:round}
.cs-still .cs-halo{animation:none;transform:scale(1.35);opacity:.2}
.cs-still .cs-just-open .cs-disc{animation:none}
.cs-still .cs-ring circle,.cs-still .cs-open .cs-ring circle{stroke-dashoffset:0;transition:opacity .3s ease}
.cs-move{transition:translate .4s cubic-bezier(.2,.8,.2,1),transform .15s ease-out}
.cs-pop{animation:cs-pop-in .34s cubic-bezier(.2,.8,.2,1) both}
@keyframes cs-pop-in{0%{opacity:0;scale:.6}100%{opacity:1;scale:1}}
.cs-in{animation:cs-fade-in .22s ease-out both}
@keyframes cs-fade-in{from{opacity:0}to{opacity:1}}
.cs-out{animation:cs-fade-out .24s ease-in forwards}
@keyframes cs-fade-out{to{opacity:0;scale:.7}}
.cs-still .cs-pop{animation-name:cs-fade-in}
.cs-still .cs-out{animation-name:cs-fade-in;animation-direction:reverse}
.cs-quiet .cs-in{animation:cs-drop .26s cubic-bezier(.2,.8,.2,1) both}
@keyframes cs-drop{0%{opacity:0;translate:0 -4px}100%{opacity:1;translate:0 0}}
.cs-still .cs-quiet .cs-in{animation-name:cs-fade-in}
.cs-short .cs-ago{display:none}
.cs-hitdot{display:none;position:absolute;left:-1px;top:-1px;width:11px;height:11px;border-radius:999px;border:2px solid;box-sizing:border-box;z-index:2;pointer-events:none}
.cs-hit .cs-hitdot{display:block}
.cs-quiet .maplibregl-marker{pointer-events:none}
.cs-name{transition:opacity .2s ease}
.cs-nn .cs-name{opacity:0;pointer-events:none}
.cs-spot{pointer-events:none}
.cs-anchor .cs-court-name,.cs-anchor .cs-court-tag{display:none}
.cs-notag .cs-court-tag{display:none}
.cs-pf{position:absolute;translate:calc(var(--cs-pv,17px) * var(--cs-sx,1)) calc(var(--cs-pv,17px) * var(--cs-sy,0));transition:translate .42s cubic-bezier(.2,.8,.2,1);animation:cs-pf-in .3s cubic-bezier(.2,.8,.2,1) both}
@keyframes cs-pf-in{0%{opacity:0;scale:.6}100%{opacity:1;scale:1}}
.cs-move.cs-spring{transition:translate .5s cubic-bezier(.2,.8,.2,1),transform .15s ease-out;animation:cs-grow .42s cubic-bezier(.2,.8,.2,1) both}
@keyframes cs-grow{0%{opacity:.4;scale:.74}100%{opacity:1;scale:1}}
.cs-still .cs-pf{transition:none;animation-name:cs-fade-in}
.cs-still .cs-spring{animation:none}
${LIT_CSS}${PLAYED_TODAY_GLOW ? TODAY_CSS : ''}${PLAYED_TODAY_GLOW && playedLook() !== 'today' ? PLAYED_CSS : ''}`;

/**
 * The check-in zoom (mapGrow): as the Community card grows into the full map, its pins step aside with its words, a quick
 * fade on the marker itself (MapLibre may set its opacity inline, hence !important), so the push-in is into the map alone.
 * Kept out of MAP_PIN_CSS, which keys the card's saved pictures (cardShot).
 */
export const GROW_CLEAR_CSS = '.cs-clear .maplibregl-marker{opacity:0!important;transition:opacity .14s cubic-bezier(.25,.46,.45,.94)!important;pointer-events:none!important}';

/** The zoom at which court names show, and below which the court marks shrink. */
export const CLOSE_ZOOM_NAMES = 14.3;
export const FAR_ZOOM = 11.8;
/** Below this, players' names drop their "· 2h" (the pin engine gathers them closer there). */
export const SHORT_ZOOM = 12;

/** The class a player's marker element wears while they are open to hit (see MAP_PIN_CSS). */
export const OPEN_CLASS = 'cs-open';
/** Worn for a moment as a pin already on the map switches from off to on: its one pop (the pin engine puts it on). */
export const JUST_OPEN_CLASS = 'cs-just-open';
/** How long the pop lasts, with a little to spare. */
export const POP_MS = 650;
/**
 * Worn by your own pin while you are playing a live session checked in at a
 * court (Oct 6): the same green ring and breathing halo as the courts with
 * something on, without Open to hit's "· Open to hit" (see MAP_PIN_CSS).
 */
export const PLAYING_CLASS = 'cs-playing';

/** The green ring's width, and the page-coloured ring between it and the face. */
const RING = 2.5;
const GAP = 3;
/** A pin's round part, for a face this size: the face, its white ring, and room for the green one round that. */
export const discSize = (size: number) => size + GAP * 2 + RING * 2 + 3;

const esc = (text: string) => text.replace(/[<>&"]/g, '');

/** Where a pin's pulse starts in its beat, from its id, so a town of open players never throbs in step. */
function beat(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 2800;
  return h;
}

/**
 * The round part of a player's pin: their face on a page-coloured disc with
 * a soft shadow, and, drawn but hidden until they are open to hit, the
 * green ring round it and the halo that breathes out from it.
 */
function disc(user: User, size: number): string {
  const box = discSize(size);
  const inner = size + GAP * 2;
  const at = (box - inner) / 2;
  // The ring's middle line, hugging the white disc's edge.
  const r = inner / 2 - 0.5 + RING / 2;
  const round = (2 * Math.PI * r).toFixed(2);
  const c = box / 2;
  return `<div class="cs-disc" style="width:${box}px;height:${box}px"><!--cs-stack-->`
    + `<div class="cs-halo-wrap"><div class="cs-halo" style="left:${at}px;top:${at}px;width:${inner}px;height:${inner}px;background:${colors.open};animation-delay:-${beat(user.id)}ms"></div></div>`
    + `<div style="position:absolute;left:${at}px;top:${at}px;width:${inner}px;height:${inner}px;border-radius:999px;background:${colors.bg};display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,.24)">${face(user, size)}</div>`
    + `<svg class="cs-ring" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r.toFixed(2)}" fill="none" stroke="${colors.open}" stroke-width="${RING}" stroke-linecap="round" stroke-dasharray="${round}" stroke-dashoffset="${round}"/></svg>`
    + `<i class="cs-hitdot" style="background:${colors.brand};border-color:${colors.bg}"></i><!--cs-badge--></div>`;
}

/**
 * A player: their face in a clean white ring; on the full map, their first
 * name and when they were last there. Open to hit today (their marker wears
 * OPEN_CLASS), a green ring draws round them with a slow soft pulse, and
 * a green dot leads their name. The canvases hang it by its top, `discSize(size) / 2` up, so the face sits on the spot.
 */
export function playerPinHtml(user: User, { size, label, seenAt, atCourt = false }: { size: number; on?: boolean; label: boolean; seenAt?: string; /** On a court right now (migration 63): a small court before the name. */ atCourt?: boolean }): string {
  const ago = agoShort(seenAt);
  const when = ago ? `<span class="cs-ago" style="color:${colors.textMuted};font-weight:500"> · ${ago}</span>` : '';
  const court = atCourt ? `<span style="display:inline-block;vertical-align:-2px;margin-right:3px">${courtGlyph(colors.court, 11)}</span>` : '';
  const name = label ? `<div class="cs-name" style="margin-top:2px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 8px;border-radius:999px;background:${colors.bg};color:${colors.text};box-shadow:0 1px 4px rgba(0,0,0,.16);${FONT}"><i class="cs-dot" style="background:${colors.open}"></i>${court}${esc(user.name.split(' ')[0])}${when}</div>` : '';
  return `<div class="cs-pin" style="display:flex;flex-direction:column;align-items:center;cursor:pointer">${disc(user, size)}${name}</div>`;
}

/**
 * You: calm when you are not open to hit — your face in the same white ring
 * as everyone, with a small "You" under it to find yourself by. Open to hit
 * (the marker wears OPEN_CLASS), the green ring draws round you,
 * the halo starts to breathe, and your tag says so the way everyone else's
 * does: a green dot slides in before "You", and "· Up to hit" after it,
 * on the same page-coloured pill (never a solid green one, which is a
 * posted hit's flag). Hung by its top like the players' pins.
 */
export function mePinHtml(me: User, size: number, hidden = false, playing?: string): string {
  const open = `<span class="cs-tag-open"><span style="color:${colors.textMuted};font-weight:500">&nbsp;· </span>Up to hit</span>`;
  // "Only me" (migration 63): nobody else sees this pin, and the tag says so.
  const alone = hidden ? `<span style="color:${colors.textMuted};font-weight:500">&nbsp;· Hidden</span>` : '';
  // Playing a live session, checked in at a court (Oct 6): a steady green dot, "Playing now" and the court.
  const now = playing === undefined ? ''
    : `<span style="color:${colors.textMuted};font-weight:500">&nbsp;·&nbsp;</span>Playing now${playing ? `<span style="display:inline-block;max-width:118px;overflow:hidden;text-overflow:ellipsis;vertical-align:top;color:${colors.textMuted};font-weight:500">&nbsp;·&nbsp;${esc(playing)}</span>` : ''}`;
  const dot = playing === undefined ? `<i class="cs-dot" style="background:${colors.open}"></i>`
    : `<i style="display:inline-block;flex:none;width:7px;height:7px;margin-right:4px;border-radius:4px;background:${colors.open}"></i>`;
  const tag = `<div class="cs-name" style="margin-top:2px;display:flex;align-items:center;white-space:nowrap;padding:3px 8px;border-radius:999px;background:${colors.bg};color:${colors.text};box-shadow:0 1px 4px rgba(0,0,0,.16);${FONT}">${dot}You${now}${open}${alone}</div>`;
  return `<div class="cs-pin" style="display:flex;flex-direction:column;align-items:center;cursor:pointer">${disc(me, size)}${tag}</div>`;
}

/** The little court drawn on each court mark: an outline, the net, the centre line. */
const courtGlyph = (color: string, px = 12) =>
  `<svg width="${px}" height="${px}" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.6" y="1.4" width="6.8" height="9.2" rx="0.9" fill="none" stroke="${color}" stroke-width="1.3"/><line x1="2.6" y1="6" x2="9.4" y2="6" stroke="${color}" stroke-width="1.3"/><line x1="6" y1="3.5" x2="6" y2="8.5" stroke="${color}" stroke-width="1"/></svg>`;

/**
 * The story ring around a court that was played on this week (a clip, a
 * post or an open hit there): the stories rail's own green ring, a gap of
 * the page colour inside it. Only real court pins carry one.
 */
const storyRing = (gap: number, width: number) => `0 0 0 ${gap}px ${colors.bg},0 0 0 ${gap + width}px ${colors.brand},`;

/**
 * A court: a small round mark in the court colour with a tiny court on it,
 * quieter than the players; its name beside it once you zoom in (or when
 * picked). The count lives on its card, not on the pin. `ring`: played on
 * this week. A members-only or private court is greyed: there, but not a
 * place to suggest. `live`: something on there now, in a few words ("3
 * playing", "Hit 6pm"; Oct 6, owner): the court glows, a green ring and a
 * soft halo, and the words sit beside it at every zoom (with its name
 * before them, close in); it never shrinks when zoomed out. `glowOnly`: the
 * same glow with no words, under your own pin when you are playing there
 * (your pin's tag says it, Oct 6). `plain` (while courts light up, which draw
 * their lit courts with litCourtPinHtml): the words beside it with no glow at
 * all (an open hit on another day).
 */
export function courtPinHtml(court: Court, on: boolean, ring = false, live?: string, glowOnly = false, plain = false, hits = 0, /** Played here today or yesterday (playedToday): the soft warm glow, yesterday's calmer, never on a glowing court; the days after (LIT_DAYS): no glow, fainter each day. */ day: PlayedDay | null = null): string {
  // A light rounded square with the court drawn in its colour: a place, not a person (Oct 5, owner: courts and
  // players looked too alike). Picked, it fills in. People stay round, bigger, with their faces.
  const size = on ? 28 : 22;
  const closed = isClosedCourt(court);
  const nameText = court.name && court.name !== 'Tennis courts' ? `${esc(court.name)}${closed ? ` · ${court.access === 'private' ? 'private' : 'members'}` : ''}` : '';
  const glowing = (!!live || glowOnly) && !plain;
  const warm = glowing ? null : day;
  const played = warm ? playedSize(on) : null;
  const pill = `position:absolute;left:calc(100% + ${played ? playedGap() : live ? 10 : ring ? 9 : 5}px);top:50%;transform:translateY(-50%);max-width:${live ? 190 : warm && warm !== 'today' && !on ? 150 + YESTERDAY_WIDER : 150}px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 7px;border-radius:999px;background:${colors.bg};box-shadow:0 1px 3px rgba(0,0,0,.14);${FONT}`;
  const dot = plain ? colors.brand : colors.open;
  const name = live
    ? `<span class="cs-court-tag" style="${pill};color:${colors.text}"><i style="display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:3px;vertical-align:1px;background:${dot}"></i>${nameText ? `<span class="cs-court-nm" style="color:${colors.textMuted};font-weight:500">${nameText} · </span>` : ''}${esc(live)}</span>`
    : warm && !glowOnly ? `<span class="cs-court-name" style="${pill}${played ? '' : ';left:calc(100% + 9px)'};color:${colors.text}">${todayWords()}Played ${playedShort(warm)}${nameText ? `<span style="color:${colors.textMuted};font-weight:500"> · ${nameText}</span>` : ''}</span>`
    : nameText && !glowOnly ? `<span class="cs-court-name" style="${pill};color:${closed ? colors.textMuted : colors.text}">${nameText}</span>` : '';
  if (warm && played) {
    return `<div class="cs-court cs-pin cs-played${on ? ' cs-on' : ''}" style="position:relative;width:${played[0]}px;height:${played[1]}px;cursor:pointer${closed && !on ? ';opacity:.75' : ''}">${playedCourt(court, on, closed, played, warm)}${name}${hitDot()}${hitsBadge(hits, -8, 20)}</div>`;
  }
  const glow = glowing ? `0 0 0 2px ${colors.bg},0 0 0 4px ${colors.open},0 0 12px 4px ${colors.open}66,` : warm ? todayRing(warm) : ring ? storyRing(2, 2.5) : '';
  const tint = courtTone(court);
  const tone = closed ? colors.borderStrong : tint;
  const fill = on ? tone : colors.bg;
  const glyph = on ? (closed ? colors.bg : tint === colors.court ? colors.brandInk : colors.bg) : closed ? colors.textMuted : tint;
  const edge = on ? `2px solid ${colors.bg}` : `1.5px solid ${tone}`;
  // A quiet court (nothing on, not picked) is a 22 point square: an unseen ring about 10 wide round it (cs-reach, its ::before,
  // 11 out from inside its edge, drawn nothing, moving nothing) takes a tap just off it too. Only these: quiet courts sit under every other pin and gather well
  // before their rings could meet, while courts with something on may stand close together, where a ring would take the next one's taps.
  const reach = !on && !live && !glowOnly && !day;
  return `<div class="cs-court cs-pin${on ? ' cs-on' : ''}${glowing ? ' cs-live' : ''}${reach ? ' cs-reach' : ''}" style="position:relative;width:${size}px;height:${size}px;border-radius:${on ? 8 : 6}px;background:${fill};border:${edge};box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:${glow}0 2px 6px rgba(0,0,0,${on ? '.3' : '.2'});cursor:pointer${closed && !on ? ';opacity:.75' : ''}">${warm ? todayHalo(size, warm) : ''}${courtGlyph(glyph)}${name}${hitDot()}${hitsBadge(hits, -8, 20)}</div>`;
}


/**
 * A court played on today (features/places/playedToday), around its pin: a thin ring in the played-today
 * tone (playedTodayTone: the warm gold, or the rose where gold would read as a lit court) a gap of the page
 * out, and a soft halo of it behind, much quieter
 * than a lit court's light. The halo is its own layer, behind the court, so only it breathes.
 */
const todayRing = (day: PlayedDay) => {
  const tone = playedTodayTone();
  return `0 0 0 2px ${colors.bg},0 0 0 3.5px ${withAlpha(tone, 0.75 * playedFade(day))},0 0 10px 3px ${withAlpha(tone, 0.3 * glowShare(day))},`;
};
const todayHalo = (size: number, day: PlayedDay) => {
  const reach = Math.round(size * 0.55);
  const tone = playedTodayTone();
  const share = glowShare(day);
  if (!share) return '';
  return `<i${glowMoves(day)} style="position:absolute;left:-${reach}px;top:-${reach}px;right:-${reach}px;bottom:-${reach}px;border-radius:999px;z-index:-1;pointer-events:none;background:radial-gradient(closest-side,${withAlpha(tone, 0.34 * share)} 0%,${withAlpha(tone, 0.16 * share)} 55%,${withAlpha(tone, 0)} 100%)"></i>`;
};
/** "Played today" (or "Played yesterday") before a court's name, zoomed in (or picked), so a long name never cuts it off: a small warm dot before it. */
const todayWords = () => `<i style="display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:3px;vertical-align:1px;background:${playedDot()}"></i>`;

/**
 * A court played on yesterday (PLAYED_YESTERDAY): the same court as today's, in every look, with this share of the light
 * round it, and that light keeps still where today's breathes (between .68 and 1 of its own): today's is about twice as
 * bright at its faintest, three times at its brightest (at half, a strength tried, the two were hard to tell apart).
 * From the liveliest: a lit court moves, today's breathes, yesterday's rests.
 */
const YESTERDAY_GLOW = 0.35;
/** Two days back and more (LIT_DAYS): no light round it at all; the court itself fades instead (playedFade). */
const glowShare = (day: PlayedDay) => (day === 'today' ? 1 : day === 'yesterday' ? YESTERDAY_GLOW : 0);
const glowMoves = (day: PlayedDay) => (day === 'today' ? ' class="cs-today-glow"' : '');
/**
 * How much wider "Played yesterday" is than "Played today" in the pin's type, so a court's name beside it keeps the same
 * room. Not once the court is picked: it then stands in the middle of the phone, where today's words just fit, and its card
 * says its name.
 */
const YESTERDAY_WIDER = 24;

/* --------------------------------------------- played today, after 'today' */

/** A court played on today, by look (PLAYED_LOOK): its width and height. A quiet court is 22 square; a lit one 40 by 57 at its least. */
const PLAYED_SIZE: Record<Exclude<PlayedLook, 'today'>, readonly [number, number]> = { more: [27, 27], gold: [26, 37], floodlit: [32, 45] };
/**
 * How far its glow reaches past it on every side ('today': 12), and how strong the glow is near the court and half way out.
 * 'gold' ends 72 by 83 in all, inside the quietest lit court's 72 by 89 (litFloodlit), so a live court is always the bigger light.
 */
const PLAYED_GLOW: Record<Exclude<PlayedLook, 'today'>, readonly [number, number, number]> = { more: [20, 0.55, 0.32], gold: [23, 0.61, 0.35], floodlit: [26, 0.78, 0.46] };
/** That court's size here (4 px wider and 6 taller when picked, as a lit court grows); null in the 'today' look, whose court is a quiet court's square. */
export function playedSize(on: boolean): readonly [number, number] | null {
  const look = playedLook();
  if (look === 'today') return null;
  const [w, h] = PLAYED_SIZE[look];
  return on ? [w + 4, h + (w === h ? 4 : 6)] : [w, h];
}
/** The room between it and the words beside it: past the ring of 'more'. */
const playedGap = () => (playedLook() === 'more' ? 10 : 7);

/**
 * A court played on today (Dec 14, owner: the glow "should be expanded", "the court should also be a little bigger maybe
 * even a little bit more gold and yellow"): a floodlit court at dusk once the players have left. 'gold' and 'floodlit':
 * the court from above, standing up as the lit ones do but clearly smaller, in the theme's gold (playedLight) with its
 * lines in the page's colour, framed by the page, and a wide soft glow of the same light round it. 'more': the quiet
 * court's square, a little bigger, in a gold ring with the same kind of glow. The glow is a layer of its own behind the
 * court, so only it breathes (opacity alone: TODAY_CSS, PLAYED_CSS). Nothing on it ever says who played. A members-only
 * or private court keeps its grey, the glow round it dimmed with it. Played on yesterday: all the same but a calmer glow,
 * which keeps still (YESTERDAY_GLOW). Two days back and more (LIT_DAYS): no glow, and the court itself a step fainter each
 * day (playedFade, its own opacity, set once here; nothing animates it), back in full while it is picked.
 */
function playedCourt(court: Court, on: boolean, closed: boolean, [w, h]: readonly [number, number], day: PlayedDay): string {
  const look = playedLook() as Exclude<PlayedLook, 'today'>;
  const k = playedLight();
  const [reach, near, far] = PLAYED_GLOW[look];
  const dim = k.dim * glowShare(day);
  const glow = dim ? `<i${glowMoves(day)} style="position:absolute;left:-${reach}px;top:-${reach}px;right:-${reach}px;bottom:-${reach}px;border-radius:999px;pointer-events:none;background:radial-gradient(closest-side,${withAlpha(k.light, near * dim)} 0%,${withAlpha(k.light, far * dim)} 52%,${withAlpha(k.light, far * dim * 0.32)} 76%,${withAlpha(k.light, 0)} 100%)"></i>` : '';
  const fade = on ? 1 : playedFade(day);
  const faded = fade < 1 ? `;opacity:${fade}` : '';
  if (look === 'more') {
    const tint = closed ? colors.borderStrong : courtTone(court);
    return `${glow}<div style="position:absolute;inset:0${faded};border-radius:${on ? 8 : 7}px;box-sizing:border-box;background:${on ? (closed ? colors.borderStrong : k.gold) : colors.bg};border:${on ? `2px solid ${colors.bg}` : `1.5px solid ${tint}`};display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px ${colors.bg},0 0 0 4px ${k.gold},0 2px 6px rgba(0,0,0,.2)">${courtGlyph(on ? colors.bg : closed ? colors.textMuted : tint, 15)}</div>`;
  }
  const rim = 2;
  const r = Math.round(w * 0.22);
  return `${glow}<div style="position:absolute;inset:0${faded};border-radius:${r}px;background:${colors.bg};box-shadow:${on ? `0 0 0 2px ${colors.bg},0 0 0 4px ${colors.text},` : ''}0 2px 7px rgba(0,0,0,.24)">`
    + `<div style="position:absolute;inset:${rim}px;border-radius:${r - rim}px;overflow:hidden;background:${closed ? colors.surfaceAlt : `linear-gradient(170deg,${k.light} 0%,${k.gold} 100%)`};box-shadow:inset 0 0 0 1px ${closed ? colors.borderStrong : withAlpha(k.deep, 0.5)}">`
    + smallCourt(w - rim * 2, h - rim * 2, closed ? colors.textMuted : colors.bg)
    + '</div></div>';
}

/**
 * courtFromAbove for a court this small: the same court (its side lines, service boxes and net) in finer lines a little
 * nearer its edge, so the two side lines stay apart.
 */
function smallCourt(w: number, h: number, ink: string): string {
  const x0 = w * 0.14;
  const x1 = w - x0;
  const y0 = h * 0.1;
  const y1 = h - y0;
  const alley = (x1 - x0) * 0.135;
  const box = (y1 - y0) * 0.235;
  const f = (n: number) => n.toFixed(1);
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="position:absolute;left:0;top:0"><g fill="none" stroke="${ink}" stroke-linecap="square">`
    + `<path stroke-width="1" d="M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}ZM${f(x0 + alley)} ${f(y0)}V${f(y1)}M${f(x1 - alley)} ${f(y0)}V${f(y1)}M${f(x0 + alley)} ${f(y0 + box)}H${f(x1 - alley)}M${f(x0 + alley)} ${f(y1 - box)}H${f(x1 - alley)}M${f(w / 2)} ${f(y0 + box)}V${f(y1 - box)}"/>`
    + `<path stroke-width="1.8" stroke-linecap="round" d="M${f(x0 - 1.8)} ${f(h / 2)}H${f(x1 + 1.8)}"/></g></svg>`;
}

/* --------------------------------------------------------------- lit courts */

/** Two `#RRGGBB` colours mixed, `t` of the way from `a` to `b` (anything else: `a` as it is). */
function mix(a: string, b: string, t: number): string {
  const ha = a.replace('#', '');
  const hb = b.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(ha) || !/^[0-9a-f]{6}$/i.test(hb)) return a;
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return `#${[0, 2, 4].map((i) => Math.round(ch(ha, i) + (ch(hb, i) - ch(ha, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** How bright a `#RRGGBB` colour is to the eye (WCAG's relative luminance, 0 to 1); 0 for anything else. */
function brightness(hex: string): number {
  const h = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const u = parseInt(h.slice(i, i + 2), 16) / 255;
    return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Which look a lit court wears (Oct 28, owner: "the new larger map thing is better. but give me a couple
 * to pick from, the current isnt the best"). Three, each big and moving (litCourtPinHtml):
 *  A, floodlit court: the court itself from above with its floodlights on, the glow of them round it, its
 *     light drifting through it as a slow, soft gradient of its own colours (LIT_FLOW; round 5, Oct 28: no
 *     lamps at its corners and no flash), a little livelier as it gets busier.
 *  B, story ring: a round badge in a thick ring of the theme's colours whose light travels round it, the way
 *     a story ring moves; who is there sits on its bottom edge, like a live badge.
 *  C, raised pin: the court on a card floating over its spot, its shadow and a pulse on the ground under it;
 *     who is there in a capsule on its corner.
 * The app wears LIT_LOOK. Only in the web demo (no database) can a picture switch it: ?lit=B once, or
 * localStorage "courtside-lit-look" = A, B or C.
 */
export type LitLook = 'A' | 'B' | 'C';
export const LIT_LOOK: LitLook = 'A';
const LOOK_KEY = 'courtside-lit-look';
const isLook = (v: unknown): v is LitLook => v === 'A' || v === 'B' || v === 'C';
let lookNow: LitLook | null = null;
/** The look lit courts wear here: LIT_LOOK, or in the web demo the one a picture asked for. */
export function litLook(): LitLook {
  if (lookNow) return lookNow;
  lookNow = LIT_LOOK;
  if (process.env.EXPO_PUBLIC_SUPABASE_URL) return lookNow;
  try {
    const asked = typeof window !== 'undefined' && typeof window.location?.search === 'string' ? new URLSearchParams(window.location.search).get('lit') : null;
    if (isLook(asked)) localStorage.setItem(LOOK_KEY, asked);
    const kept = typeof localStorage !== 'undefined' ? localStorage.getItem(LOOK_KEY) : null;
    if (isLook(kept)) lookNow = kept;
  } catch {
    // No storage here: LIT_LOOK.
  }
  return lookNow;
}

/**
 * How the light moves on a floodlit court (A) (Oct 28, owner, of round 3's floodlit court: "Our current is
 * better except for 2 things get rid of the dots silver in corner, but also the flash, should be more of a
 * gradient change then a actual flash. It should feel more like a loading screen"): drift, breathe or wave
 * (LIT_CSS, litFlowLayer). The app wears LIT_FLOW; in the web demo (no database) a picture can switch it:
 * ?flow=breathe once, or localStorage "courtside-lit-flow".
 */
export type LitFlow = 'drift' | 'breathe' | 'wave';
export const LIT_FLOW: LitFlow = 'drift';
const FLOW_KEY = 'courtside-lit-flow';
const isFlow = (v: unknown): v is LitFlow => v === 'drift' || v === 'breathe' || v === 'wave';
let flowNow: LitFlow | null = null;
/** The flow floodlit courts wear here: LIT_FLOW, or in the web demo the one a picture asked for. */
export function litFlow(): LitFlow {
  if (flowNow) return flowNow;
  flowNow = LIT_FLOW;
  if (process.env.EXPO_PUBLIC_SUPABASE_URL) return flowNow;
  try {
    const asked = typeof window !== 'undefined' && typeof window.location?.search === 'string' ? new URLSearchParams(window.location.search).get('flow') : null;
    if (isFlow(asked)) localStorage.setItem(FLOW_KEY, asked);
    const kept = typeof localStorage !== 'undefined' ? localStorage.getItem(FLOW_KEY) : null;
    if (isFlow(kept)) flowNow = kept;
  } catch {
    // No storage here: LIT_FLOW.
  }
  return flowNow;
}

/**
 * A lit court across, by look and level (1 warm, 2 lit, 3 hot; a quiet court is 22): A the court's width (it
 * stands 1.42 times as tall), B the round badge, C the raised card. Picked, a touch bigger.
 */
const LIT_ACROSS: Record<LitLook, readonly [0, number, number, number]> = { A: [0, 40, 46, 52], B: [0, 46, 54, 62], C: [0, 40, 46, 52] };
export const litAcross = (level: 1 | 2 | 3, on: boolean, look: LitLook = litLook()) => LIT_ACROSS[look][level] + (on ? 4 : 0);
/** Half a lit court's width, for the pin engine's room beside it (cw): C's capsule of faces sits out on its side. */
export function litHalf(level: 1 | 2 | 3, on: boolean, who: boolean): number {
  const look = litLook();
  return Math.round(litAcross(level, on, look) / 2 + (look === 'C' && who ? 26 : 0));
}
/** About how wide `text` is in the system font at `size` px (bold), for the pin engine's room: no page to measure it on. */
function textAcross(text: string, size = 11): number {
  let w = 0;
  for (const ch of text) {
    w += ' '.includes(ch) ? 3.1 : 'il.,:;|!\'·'.includes(ch) ? 3.3 : 'fjrtI()'.includes(ch) ? 4.3 : 'mwMW'.includes(ch) ? 9.6 : /[A-Z]/.test(ch) ? 7.6 : /[0-9+]/.test(ch) ? 6.7 : 6.3;
  }
  return w * (size / 11);
}

/**
 * Where a lit court's pin reaches round its spot (CanvasMarker.lb): its court, who is there (the faces row, and "+5"), its
 * open hits badge and its words under it, each a box [left, top, right, bottom] in px from its spot, full size, flattened.
 * The first is its court, on its real spot; the pin engine puts its words away where they would run into anything.
 */
export function litFootprint(court: Court, pin: LitPin, /** Close in (CLOSE_ZOOM_NAMES), where its words start with its name. */ named = false): number[] {
  const look = litLook();
  const { level, on, label, faces, others, hits = 0 } = pin;
  const out: number[] = [];
  const px = WHO_PX[level] - (look === 'C' ? 2 : 0);
  const who = whoCircles(faces, others);
  const lap = Math.round(px * 0.28);
  const row = !who ? 0 : px + (who.shown.length - 1) * (px - lap)
    + (!who.more ? 0 : look === 'C' ? 12 + textAcross(`+${who.more}`, 14) : Math.max(px, lap + 16 + textAcross(`+${who.more}`, 12.5)) - lap);
  const nameText = (on || named) && court.name && court.name !== 'Tennis courts' ? `${court.name} · ` : '';
  const words = label ? Math.min(200, 28 + textAcross(nameText + label)) : 0;
  const badge = hits > 0 ? (HIT_BADGE_MARK ? 36 : 22) : 0;
  if (look === 'B') {
    const d = litAcross(level, on, 'B');
    out.push(-d / 2, -d / 2, d / 2, d / 2);
    if (row) out.push(-row / 2, d / 2 - Math.round(px * 0.62), row / 2, d / 2 + Math.round(px * 0.38));
    const top = d / 2 + (row ? Math.round(px * 0.38) + 7 : 8);
    if (words) out.push(-words / 2, top, words / 2, top + 19);
    if (badge) out.push(-d / 2 + 19 - badge, -d / 2 - 3, -d / 2 + 19, -d / 2 + 19);
    return out;
  }
  if (look === 'C') {
    const s = litAcross(level, on, 'C');
    const gh = Math.round(Math.round(s * 0.86) * 0.36);
    const cardTop = -(gh / 2 + 1) - (s + 10);
    out.push(-s / 2, cardTop, s / 2, gh / 2);
    if (row) out.push(s / 2 - 12, cardTop - Math.round(px * 0.55), s / 2 - 12 + row + 6, cardTop - Math.round(px * 0.55) + px + 6);
    if (words) out.push(-words / 2, gh / 2 + 6, words / 2, gh / 2 + 25);
    if (badge) out.push(-s / 2 + 13 - badge, cardTop - 9, -s / 2 + 13, cardTop + 13);
    return out;
  }
  const w = litAcross(level, on, 'A');
  const h = Math.round(w * 1.42);
  out.push(-w / 2, -h / 2, w / 2, h / 2);
  if (row) {
    const left = w / 2 - Math.round(px * 0.8);
    const top = -h / 2 - Math.round(px * 0.45);
    out.push(left, top, left + row, top + px);
  }
  if (words) out.push(-words / 2, h / 2 + 8, words / 2, h / 2 + 27);
  if (badge) out.push(-w / 2 + 13 - badge, -h / 2 - 9, -w / 2 + 13, -h / 2 + 13);
  return out;
}

/**
 * Where a quiet court with words beside it ("Hit Tomorrow 6pm") reaches round its spot (CanvasMarker.lb): its square and the
 * words to its right, as litFootprint's boxes. `glowing`: the words sit a little further out, past its glow. `named`: close
 * in, where its words start with its name.
 */
export function tagFootprint(court: Court, on: boolean, tag: string, glowing: boolean, named = false, /** A court played on today (playedSize): its own size, not the square's. */ played: readonly [number, number] | null = null): number[] {
  const half = (played ? played[0] : on ? 28 : 22) / 2;
  const tall = played ? played[1] / 2 : half;
  const left = half + (played ? playedGap() : glowing ? 10 : 5);
  const nameText = (on || named) && court.name && court.name !== 'Tennis courts' ? `${court.name} · ` : '';
  const words = Math.min(glowing || played ? 190 : 150, 24 + textAcross(nameText + tag));
  return [-half, -tall, half, tall, left, -10, left + words, 10];
}

/** Who is there, each circle across, by level: bigger on a bigger court (Oct 28, owner: "make the icons a bit bigger"). */
const WHO_PX = [0, 24, 26, 28] as const;
const SANS = '-apple-system,BlinkMacSystemFont,system-ui,sans-serif';

/** A friend's face at a court: their picture, or their initials on their colour, in a rim of the page. */
function friendDisc(user: User, px: number): string {
  const picture = safePicture(user.avatarUrl && faceAt(user.avatarUrl, px));
  const fill = picture ? `background-image:url('${picture}');background-size:cover;background-position:center;` : `background:${quietTintFor(user.avatarSeed)};`;
  return `<div style="width:${px}px;height:${px}px;border-radius:999px;box-sizing:border-box;border:2px solid ${colors.bg};${fill}color:${colors.text};font:700 ${Math.round(px * 0.36)}px ${SANS};letter-spacing:.2px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.26)">${picture ? '' : esc(initials(user.name))}</div>`;
}

/**
 * Someone at a court who is not a friend, the way the map shows them (Apple 5.1.2(i): a stranger's face or
 * name never shows on a map): a soft disc in the theme's colours with a plain silhouette, the same for
 * everyone, with no picture, no initials and no name. The server counts strangers only from two up.
 */
function strangerDisc(px: number): string {
  const ink = withAlpha(colors.textMuted, 0.5);
  return `<div style="width:${px}px;height:${px}px;border-radius:999px;box-sizing:border-box;border:2px solid ${colors.bg};background:${colors.surfaceAlt};overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,.26)"><svg width="100%" height="100%" viewBox="0 0 20 20" aria-hidden="true" style="display:block"><circle cx="10" cy="8.3" r="3.7" fill="${ink}"/><path d="M2.6 21.5c0-4.7 3.3-7.7 7.4-7.7s7.4 3 7.4 7.7z" fill="${ink}"/></svg></div>`;
}

/**
 * Who is at a lit court (Oct 28, owner: "if its 2 or less ppl hitting there. the icons of them should show up
 * instead of it just saying 2ppl. anything more, should show the icon and then +x never just person emoji with
 * the number"): one or two people, each one's circle and no number; three or more, two circles then "+5".
 * Friends who follow each other with you (and you) first, as their faces; everyone else as a stranger's disc.
 */
export function whoCircles(faces: User[], strangers: number): { shown: (User | null)[]; more: number } | null {
  const total = faces.length + Math.max(0, strangers);
  if (!total) return null;
  const room = Math.min(2, total);
  const shown: (User | null)[] = faces.slice(0, room);
  while (shown.length < room) shown.push(null);
  return { shown, more: total - room };
}

/** The circles in a row, overlapping, then "+5": an ink pill as tall as a face (A, B), or bold words in C's capsule. */
function whoRow(faces: User[], strangers: number, px: number, plus: 'pill' | 'bold'): string {
  const who = whoCircles(faces, strangers);
  if (!who) return '';
  const lap = Math.round(px * 0.28);
  const circles = who.shown.map((u, i) => `<div style="position:relative;flex:none;z-index:${5 - i};margin-left:${i ? -lap : 0}px">${u ? friendDisc(u, px) : strangerDisc(px)}</div>`).join('');
  const more = !who.more ? ''
    : plus === 'pill'
      ? `<div style="position:relative;flex:none;z-index:1;height:${px}px;min-width:${px}px;margin-left:-${lap}px;padding:0 7px 0 ${lap + 5}px;box-sizing:border-box;border-radius:999px;border:2px solid ${colors.bg};background:${colors.text};color:${colors.bg};font:800 ${px >= 26 ? 12.5 : 12}px ${SANS};display:flex;align-items:center;justify-content:center;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.26)">+${who.more}</div>`
      : `<span style="flex:none;margin:0 7px 0 5px;color:${colors.text};font:800 14px ${SANS};letter-spacing:-.2px;white-space:nowrap">+${who.more}</span>`;
  return circles + more;
}

/** A tennis court from above, in white lines, for a lit tile `px` across: the outline, the service boxes, the net. */
const courtLines = (px: number, ink: string) => {
  const w = px * 0.5;
  const h = px * 0.68;
  return `<svg width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="0 0 20 28" aria-hidden="true" style="position:relative;z-index:2;flex:none"><g fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"><rect x="1" y="1" width="18" height="26" rx="1.4"/><line x1="1" y1="14" x2="19" y2="14" stroke-width="2"/><line x1="1" y1="7.5" x2="19" y2="7.5" stroke-width="1.1"/><line x1="1" y1="20.5" x2="19" y2="20.5" stroke-width="1.1"/><line x1="10" y1="7.5" x2="10" y2="20.5" stroke-width="1.1"/></g></svg>`;
};

/**
 * A whole tennis court from above filling a `w` × `h` surface (A), in lines of `ink`, in a real court's
 * proportions: the doubles and singles sidelines, the service boxes, and the net, a bolder line reaching past
 * the sidelines to its posts.
 */
// Centred in its box, so a thinner frame zoomed out (--cs-rim) leaves the lines in the middle.
function courtFromAbove(w: number, h: number, ink: string): string {
  const f = (n: number) => n.toFixed(1);
  const x0 = w * 0.15;
  const x1 = w - x0;
  const y0 = h * 0.1;
  const y1 = h - y0;
  const alley = (x1 - x0) * 0.125;
  const box = (y1 - y0) * 0.23;
  const net = (y0 + y1) / 2;
  const line = (ax: number, ay: number, bx: number, by: number) => `<line x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx)}" y2="${f(by)}"/>`;
  return `<svg width="${f(w)}" height="${f(h)}" viewBox="0 0 ${f(w)} ${f(h)}" aria-hidden="true" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2"><g fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="square">`
    + `<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}"/>`
    + line(x0 + alley, y0, x0 + alley, y1) + line(x1 - alley, y0, x1 - alley, y1)
    + line(x0 + alley, y0 + box, x1 - alley, y0 + box) + line(x0 + alley, y1 - box, x1 - alley, y1 - box)
    + line(w / 2, y0 + box, w / 2, y1 - box)
    + `</g><line x1="${f(x0 - 3)}" y1="${f(net)}" x2="${f(x1 + 3)}" y2="${f(net)}" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/></svg>`;
}

/** A `#RRGGBB` colour with its lightness and saturation remade by `to` (same hue); anything else as it is. */
function reshade(hex: string, to: (l: number, s: number) => [number, number]): string {
  const h = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let hue = 0;
  if (d) hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  const [l2, s2] = to(l, s);
  const c = (1 - Math.abs(2 * l2 - 1)) * s2;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l2 - c / 2;
  const [r1, g1, b1] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r1, g1, b1].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * A colour "switched on": the same hue, brighter and a touch richer (`up`: how much lighter, 0 to 1 of
 * the way, at most `cap`), the way a lamp brightens a colour rather than washing it out to pastel as white would.
 */
const lightUp = (hex: string, up: number, cap = 0.72): string =>
  reshade(hex, (l, s) => [Math.min(cap, l + (1 - l) * up), Math.min(0.85, s + 0.12)]);

/** The same hue a little deeper (`by`: how much of its lightness goes), as a court's light falls away from it. */
const deepen = (hex: string, by: number): string => reshade(hex, (l, s) => [l * (1 - by), s]);

/**
 * A lit court's colours, from the theme, by level: the tile's two (the brand flowing into B), the ring's
 * light, and the glow. B is the brand switched on (lightUp), brighter each level; on a hot court, where
 * the theme's warm second colour (sun) is a bright one (New York's orange, Night's gold), that instead:
 * the heat. A dark sun (Clean's and Paris's deep gold) would turn the brand muddy halfway across, so
 * there the brand's own light stays.
 */
function litColours(level: 1 | 2 | 3) {
  const brand = colors.brand;
  const light = mix(brand, '#ffffff', 0.62);
  const warm = level === 3 && brightness(colors.sun) > 0.35;
  const b = warm ? colors.sun : lightUp(brand, [0, 0.2, 0.3, 0.4][level]);
  // The tile's deeper colour is the brand already a little switched on, so no moment of the flow dims to a quiet court's green.
  const a = lightUp(brand, [0, 0.06, 0.09, 0.12][level]);
  return { brand, light, a, b, glow: b, ink: colors.brandInk };
}

/**
 * A lit court's paint for the app's own drawing of one (the "How long are you here?" card's court, CourtTimeHost):
 * the floodlit court's (A) surface top to bottom, its glow from the middle out, and its lines, in the theme now on.
 */
export function litTilePaint(level: 1 | 2 | 3 = 2) {
  const k = litColours(level);
  return {
    top: k.b, mid: k.a, low: mix(k.a, k.brand, 0.5), ink: k.ink,
    glow: [withAlpha(k.glow, level === 1 ? 0.5 : 0.7), withAlpha(k.glow, level === 1 ? 0.3 : 0.42), withAlpha(k.brand, 0.14), withAlpha(k.brand, 0)] as const,
  };
}

/**
 * Drawn dimmer when lit: only someone's home court. A club's (members-only) court lit by people playing there
 * is as bright as a public one (Oct 29, owner: "it shouldn't matter if it's a club").
 */
const dimLit = (court: Court) => court.access === 'private';

/** The soft glow behind a lit court, in its light: stronger from lit up. */
const litGlowFill = (k: ReturnType<typeof litColours>, level: 1 | 2 | 3) =>
  `radial-gradient(closest-side,${withAlpha(k.glow, level === 1 ? 0.5 : 0.7)} 0%,${withAlpha(k.glow, level === 1 ? 0.3 : 0.42)} 48%,${withAlpha(k.brand, 0.14)} 74%,${withAlpha(k.brand, 0)} 100%)`;

/** A lit court's words, hung `gap` under its box, centred: "7 here", with the court's name before them close in. */
function litWords(court: Court, label: string | undefined, gap: number, k: ReturnType<typeof litColours>): string {
  if (!label) return '';
  const nameText = court.name && court.name !== 'Tennis courts' ? esc(court.name) : '';
  return `<span class="cs-court-tag cs-lit-tag" style="position:absolute;left:50%;top:calc(100% + ${gap}px);transform:translateX(-50%);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 9px 3px 7px;border-radius:999px;background:${colors.bg};color:${colors.text};box-shadow:0 2px 6px rgba(0,0,0,.18);${FONT};font-weight:700"><i style="display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:4px;vertical-align:0;background:linear-gradient(135deg,${k.a},${k.b})"></i>${nameText ? `<span class="cs-court-nm" style="color:${colors.textMuted};font-weight:500">${nameText} · </span>` : ''}${esc(label)}</span>`;
}

/** A bright band swept across a lit surface now and then (C), on a strip laid across it at an angle. */
const litSweep = (delay: number) =>
  `<div style="position:absolute;left:-40%;top:-40%;width:180%;height:180%;transform:rotate(24deg);pointer-events:none;z-index:3"><i class="cs-lit-sheen" style="position:absolute;left:0;top:0;bottom:0;width:30%;background:linear-gradient(90deg,${withAlpha('#ffffff', 0)} 0%,${withAlpha('#ffffff', 0.5)} 50%,${withAlpha('#ffffff', 0)} 100%);animation-delay:-${delay}ms"></i></div>`;

/** Clips a lit surface to its rounded shape while its insides move (Safari drops a rounded clip under a moving layer without it). */
const CLIP = 'overflow:hidden;isolation:isolate;-webkit-mask-image:-webkit-radial-gradient(white,black)';

interface LitPin {
  level: 1 | 2 | 3;
  on: boolean;
  label?: string;
  /** Faces to show: friends who follow each other with you (and you). */
  faces: User[];
  /** Everyone else there, shown only as strangers' discs and in "+5". */
  others: number;
  live: boolean;
  /** Open hits scheduled here that you may see (hitsBadge): "+2" on its corner, 0 for none. */
  hits?: number;
}

/**
 * A court lit up (Oct 27, owner: "the courts can be bigger ... a live gradient that flahes and animates ...
 * really eye catching"; Oct 28: "give me a couple to pick from"): one of three looks (LIT_LOOK, see litLook),
 * bigger each level, in the theme's own colours (the brand "switched on"; New York's hot courts its orange).
 * Who is there: one or two circles and no number, or two circles and "+5" (whoCircles): friends' faces,
 * strangers only ever as a plain disc. Its words hang under it. `live` (the liveliest few, lightUp's
 * LIVE_MAX): it moves (LIT_CSS); every moving part is a small layer of its own moved only by transform and
 * opacity, so the compositor runs it off the main thread, in the browser and the phone's web view alike;
 * each court starts at its own point in the beat. Reduce Motion: the same, still.
 */
export function litCourtPinHtml(court: Court, pin: LitPin): string {
  const look = litLook();
  return look === 'B' ? litRing(court, pin) : look === 'C' ? litRaised(court, pin) : litFloodlit(court, pin);
}

const litClass = (look: LitLook, { level, live, on }: LitPin) =>
  `cs-court cs-pin cs-live cs-lit cs-lit-${look.toLowerCase()} cs-lit-${level}${live ? ' cs-lit-run' : ''}${on ? ' cs-on' : ''}`;
/** Picked: a ring of the page and of the ink round it. */
const litPicked = (on: boolean) => (on ? `0 0 0 var(--cs-gap,2px) ${colors.bg},0 0 0 calc(var(--cs-gap,2px) + 2px) ${colors.text},` : '');

/** `n` + 1 colour stops across `period` px, coloured `at(v)` as v eases 1 → 0 → 1 (a cosine), so nothing in it has an edge. */
function softStops(period: number, at: (v: number) => string, n = 16): string {
  const out: string[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(`${at((1 + Math.cos(2 * Math.PI * t)) / 2)} ${(t * period).toFixed(2)}px`);
  }
  return out.join(',');
}

/** The diagonal a floodlit court's light travels along: down and across, from its top left. */
const FLOW_ANGLE = 40;

/**
 * The light on a floodlit court (A), laid over its surface (`iw` × `ih`, inside the rim) in the court's own
 * colours only, never white: `light` (the brand switched on more, New York's orange on a hot court), the brand
 * switched on (`mid`), and `deep`, that a touch deeper: about round 3's own darkest corner, never down to a
 * quiet court's colour, so no moment of it reads as the court switching off. Busier courts: a little more
 * between light and deep, a little faster.
 *  drift (LIT_FLOW): a strip of a gradient that repeats every `period`, three long, laid on FLOW_ANGLE and slid
 *     by exactly one period a turn at an even pace (cs-lit-slide), so a turn ends where it starts. The period
 *     is three quarters of the court's length along the flow: with that, as much light as deep is on the court
 *     at every moment, so the court as a whole stays as bright and only the light moves (a period as long as
 *     the court's diagonal left the whole court darker each time the deep part crossed its middle).
 *  breathe: a deeper gradient over the court's own, easing in and out (cs-lit-tide).
 *  wave: the same strip, a longer period, clear but for one wide soft band of the lighter colour in each.
 * At rest (Reduce Motion, and lit courts that are not among the liveliest) each shows where its turn starts:
 * drift light and deep across the court, breathe and wave the court's own gradient alone.
 */
function litFlowLayer(flow: LitFlow, iw: number, ih: number, level: 1 | 2 | 3, k: ReturnType<typeof litColours>, delay: number): string {
  const light = k.b;
  const mid = k.a;
  // The brand switched on, a touch deeper (same hue, its richer saturation kept), more so the busier: on a
  // light theme about round 3's darkest corner, above a quiet court's own brand; on a dark theme's bright brand
  // (New York's yellow) a deeper gold, where the brand's own darker step would hardly show.
  const by = [0, 0.08, 0.11, 0.14][level];
  const deep = deepen(k.a, by);
  if (flow === 'breathe') {
    const deeper = deepen(k.a, by * 1.3);
    return `<i class="cs-lit-tide" style="position:absolute;inset:0;z-index:1;background:linear-gradient(170deg,${mid} 0%,${deep} 52%,${deeper} 100%);pointer-events:none;animation-delay:-${delay}ms"></i>`;
  }
  const across = Math.ceil(Math.hypot(iw, ih)) + 2;
  const wave = flow === 'wave';
  const rad = (FLOW_ANGLE * Math.PI) / 180;
  const along = iw * Math.cos(rad) + ih * Math.sin(rad);
  // The strip is three periods long and slides one, so two must reach across the square it turns in.
  const period = Math.max(Math.ceil(across / 2), Math.round(wave ? across * 1.6 : along * 0.75));
  // Drift: its three colours lightest to darkest and back (New York's hot court: pale yellow, gold, orange, so no
  // thin pale line where the orange gives way to gold), the middle one placed by its lightness, so the light
  // rises and falls along one smooth curve with no crease. Wave: clear, then from 62% of the way one band of light.
  const [hi, md, lo] = [light, mid, deep].sort((x, y) => brightness(y) - brightness(x));
  const lit = (c: string) => Math.cbrt(brightness(c));
  const span = lit(hi) - lit(lo);
  const mdAt = span > 1e-4 ? (lit(md) - lit(lo)) / span : 0.5;
  const stops = wave
    ? bandStops(period, lightUp(k.b, 0.35, 0.84), [0, 0.4, 0.5, 0.6][level])
    : softStops(period, (v) => (v >= mdAt ? mix(md, hi, (v - mdAt) / (1 - mdAt || 1)) : mix(lo, md, v / (mdAt || 1))));
  return `<div style="position:absolute;z-index:1;left:${((iw - across) / 2).toFixed(1)}px;top:${((ih - across) / 2).toFixed(1)}px;width:${across}px;height:${across}px;transform:rotate(${FLOW_ANGLE}deg);pointer-events:none">`
    + `<i class="${wave ? 'cs-lit-band' : 'cs-lit-drift'}" style="position:absolute;left:0;top:0;width:${period * 3}px;height:${across}px;background:repeating-linear-gradient(90deg,${stops});animation-delay:-${delay}ms"></i></div>`;
}

/** Wave's stops across `period` px: clear to 62% of the way, then one band of `color` easing up to `peak` and away. */
function bandStops(period: number, color: string, peak: number, from = 0.62, n = 12): string {
  const out = [`${withAlpha(color, 0)} 0px`, `${withAlpha(color, 0)} ${(from * period).toFixed(2)}px`];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const a = peak * Math.sin(Math.PI * t) ** 2;
    out.push(`${withAlpha(color, Number(a.toFixed(3)))} ${((from + (1 - from) * t) * period).toFixed(2)}px`);
  }
  return out.join(',');
}

/**
 * A, floodlit court: the court itself from above, standing up (40 / 46 / 52 px across, 1.42 times as tall),
 * in the brand switched on with its lines in the brand's ink, framed by the page like a court's surround, the
 * glow of its lights round it. Moving, its light drifts through it as a slow, soft gradient of its own colours
 * (litFlowLayer; Oct 28, owner: "get rid of the dots silver in corner, but also the flash, should be more of a
 * gradient change then a actual flash"), and a hot court sends a ring out. Who is there sits on its top right
 * corner.
 */
function litFloodlit(court: Court, pin: LitPin): string {
  const { level, on, label, faces, others, hits = 0 } = pin;
  const k = litColours(level);
  const w = litAcross(level, on, 'A');
  const h = Math.round(w * 1.42);
  const r = Math.round(w * 0.2);
  const rim = 3;
  const closed = dimLit(court);
  const delay = beat(court.id);
  const reach = Math.round(w * (0.3 + level * 0.1));
  const px = WHO_PX[level];
  const who = whoRow(faces, others, px, 'pill');
  return `<div class="${litClass('A', pin)}" style="position:relative;width:${w}px;height:${h}px;cursor:pointer${closed ? ';opacity:.8' : ''}">`
    + `<i class="cs-lit-glow" style="position:absolute;left:-${reach}px;top:-${reach}px;right:-${reach}px;bottom:-${reach}px;border-radius:999px;background:${litGlowFill(k, level)};pointer-events:none;animation-delay:-${delay}ms"></i>`
    + (level === 3 ? `<i class="cs-lit-wave" style="position:absolute;inset:0;box-sizing:border-box;border-radius:${r}px;border:2px solid ${withAlpha(k.glow, 0.9)};pointer-events:none;animation-delay:-${delay}ms"></i>` : '')
    + `<div style="position:absolute;inset:0;border-radius:${r}px;background:${colors.bg};box-shadow:${litPicked(on)}0 4px 14px rgba(0,0,0,.3)">`
    // Its white frame (--cs-rim, LIT_CSS): 3 px up close, half that zoomed out (Oct 29, owner: "When you zoom out this
    // white corner around the court is too big"). The picked ring's white gap (--cs-gap) steps down with it.
    + `<div style="position:absolute;inset:var(--cs-rim,${rim}px);border-radius:calc(${r}px - var(--cs-rim,${rim}px));${CLIP};background:linear-gradient(170deg,${k.b} 0%,${k.a} 46%,${mix(k.a, k.brand, 0.5)} 100%)">`
    + litFlowLayer(litFlow(), w - rim * 2, h - rim * 2, level, k, delay)
    + courtFromAbove(w - rim * 2, h - rim * 2, withAlpha(k.ink, closed ? 0.7 : 0.92))
    + `</div></div>`
    + (who ? `<div class="cs-lit-who" style="position:absolute;z-index:4;left:calc(100% - ${Math.round(px * 0.8)}px);top:-${Math.round(px * 0.45)}px;display:flex;align-items:center;pointer-events:none">${who}</div>` : '')
    + litWords(court, label, 8, k)
    + hitDot()
    // Its open hits on its top left corner: the top right is who is there.
    + hitsBadge(hits, -9, 22)
    + `</div>`;
}

/**
 * B, story ring: a round badge (46 / 54 / 62 px across), the court drawn on a disc of the brand switched on,
 * past a gap of the page a thick ring of the same colours with a bright light in it (on a hot court a second,
 * warm one). Moving, the ring's light travels round it, faster each level, the way a story ring moves, the
 * glow breathes, and a hot court sends a ring out. Who is there sits on its bottom edge, like a live badge.
 */
function litRing(court: Court, pin: LitPin): string {
  const { level, on, label, faces, others, hits = 0 } = pin;
  const k = litColours(level);
  const d = litAcross(level, on, 'B');
  const ring = [0, 4.5, 5, 5.5][level];
  const gap = 2.5;
  const closed = dimLit(court);
  const delay = beat(court.id);
  const spin = Math.ceil(d * 1.5);
  const conic = level === 3
    ? `conic-gradient(from 0deg,${k.brand} 0deg,${k.light} 45deg,${k.brand} 100deg,${k.b} 160deg,${mix(k.b, '#ffffff', 0.5)} 205deg,${k.b} 250deg,${k.brand} 320deg,${k.brand} 360deg)`
    : `conic-gradient(from 0deg,${k.brand} 0deg,${k.light} 55deg,${k.brand} 120deg,${k.b} 240deg,${k.brand} 360deg)`;
  const reach = Math.round(d * (0.28 + level * 0.1));
  const px = WHO_PX[level];
  const who = whoRow(faces, others, px, 'pill');
  const disc = d - (ring + gap) * 2;
  return `<div class="${litClass('B', pin)}" style="position:relative;width:${d}px;height:${d}px;cursor:pointer${closed ? ';opacity:.8' : ''}">`
    + `<i class="cs-lit-glow" style="position:absolute;left:-${reach}px;top:-${reach}px;right:-${reach}px;bottom:-${reach}px;border-radius:999px;background:${litGlowFill(k, level)};pointer-events:none;animation-delay:-${delay}ms"></i>`
    + (level === 3 ? `<i class="cs-lit-wave" style="position:absolute;inset:0;box-sizing:border-box;border-radius:999px;border:2px solid ${withAlpha(k.glow, 0.9)};pointer-events:none;animation-delay:-${delay}ms"></i>` : '')
    + `<div style="position:absolute;inset:0;border-radius:999px;${CLIP};box-shadow:${litPicked(on)}0 4px 14px rgba(0,0,0,.3)">`
    + `<i class="cs-lit-spin" style="position:absolute;left:50%;top:50%;width:${spin}px;height:${spin}px;margin:-${spin / 2}px 0 0 -${spin / 2}px;background:${conic};animation-delay:-${delay}ms"></i>`
    + `<div style="position:absolute;inset:${ring}px;border-radius:999px;background:${colors.bg}"></div>`
    + `<div style="position:absolute;inset:${ring + gap}px;border-radius:999px;background:radial-gradient(circle at 30% 26%,${k.b} 0%,${k.a} 74%);display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding-bottom:${who ? Math.round(px * 0.2) : 0}px">${courtLines(disc * 0.92, withAlpha(k.ink, closed ? 0.7 : 0.95))}</div>`
    + `</div>`
    + (who ? `<div class="cs-lit-who" style="position:absolute;z-index:4;left:50%;top:calc(100% - ${Math.round(px * 0.62)}px);transform:translateX(-50%);display:flex;align-items:center;pointer-events:none">${who}</div>` : '')
    + litWords(court, label, who ? Math.round(px * 0.38) + 7 : 8, k)
    + hitDot()
    + hitsBadge(hits, -3, 22)
    + `</div>`;
}

/**
 * C, raised pin: the court on a card (40 / 46 / 52 px) in the brand switched on, framed by the page, raised
 * over its spot on a point, like a pin standing up off the map. On the ground under it, the glow, the card's
 * shadow, and a pulse going out (two on a hot court). Moving, the card floats up and down with its shadow
 * shrinking as it rises, a bright sweep crosses it, the pulse goes out. Who is there rides on its top right
 * corner in a capsule of the page, the "+5" bold. Its box is the spot on the ground, so the map's centre
 * anchor stands the point on the court.
 */
function litRaised(court: Court, pin: LitPin): string {
  const { level, on, label, faces, others, hits = 0 } = pin;
  const k = litColours(level);
  const s = litAcross(level, on, 'C');
  const r = Math.round(s * 0.3);
  const rim = 2.5;
  const closed = dimLit(court);
  const delay = beat(court.id);
  const gw = Math.round(s * 0.86);
  const gh = Math.round(gw * 0.36);
  const px = WHO_PX[level] - 2;
  const who = whoRow(faces, others, px, 'bold');
  const ellipse = (cls: string, wide: number, high: number, look: string, wait = delay) =>
    `<i class="${cls}" style="position:absolute;left:50%;top:50%;width:${wide}px;height:${high}px;margin:-${(high / 2).toFixed(1)}px 0 0 -${(wide / 2).toFixed(1)}px;border-radius:50%;box-sizing:border-box;${look};pointer-events:none;animation-delay:-${wait}ms"></i>`;
  return `<div class="${litClass('C', pin)}" style="position:relative;width:${s}px;height:${gh}px;cursor:pointer${closed ? ';opacity:.8' : ''}">`
    + ellipse('cs-lit-glow', Math.round(gw * 2), Math.round(gh * 2.2), `background:${litGlowFill(k, level)}`)
    + ellipse('cs-lit-ground', gw, gh, `border:2px solid ${withAlpha(k.glow, 0.95)}`)
    + (level === 3 ? ellipse('cs-lit-ground', gw, gh, `border:2px solid ${withAlpha(k.glow, 0.95)}`, delay + 850) : '')
    + ellipse('cs-lit-shade', Math.round(s * 0.6), 9, 'background:radial-gradient(closest-side,rgba(0,0,0,.36),rgba(0,0,0,0))')
    + `<div class="cs-lit-bob" style="position:absolute;left:0;bottom:calc(50% + 1px);width:${s}px;height:${s + 10}px;animation-delay:-${delay}ms">`
    + `<i style="position:absolute;left:50%;bottom:0;width:0;height:0;margin-left:-8px;border-left:8px solid transparent;border-right:8px solid transparent;border-top:11px solid ${colors.bg};filter:drop-shadow(0 2px 2px rgba(0,0,0,.18))"></i>`
    + `<div style="position:absolute;left:0;top:0;width:${s}px;height:${s}px;border-radius:${r}px;background:${colors.bg};box-shadow:${litPicked(on)}0 8px 18px rgba(0,0,0,.28)">`
    + `<div style="position:absolute;inset:${rim}px;border-radius:${r - rim}px;${CLIP};background:linear-gradient(150deg,${k.b} 0%,${k.a} 70%);display:flex;align-items:center;justify-content:center">`
    + courtLines(s - rim * 2, withAlpha(k.ink, closed ? 0.7 : 0.95))
    + litSweep(delay)
    + `</div></div>`
    + (who ? `<div class="cs-lit-who" style="position:absolute;z-index:4;left:${s - 12}px;top:-${Math.round(px * 0.55)}px;display:flex;align-items:center;padding:3px;border-radius:999px;background:${colors.bg};box-shadow:0 3px 10px rgba(0,0,0,.24);pointer-events:none">${who}</div>` : '')
    + hitsBadge(hits, -9, 22)
    + `</div>`
    + litWords(court, label, 6, k)
    + hitDot()
    + `</div>`;
}

/** The dot an open hit folds into on a pin when zoomed out (pinEngine puts "cs-hit" on the pin). */
const hitDot = () => `<i class="cs-hitdot" style="background:${colors.brand};border-color:${colors.bg}"></i>`;

/** A court's count of open hits, as its corner badge says it: "+1" to "+9", then "9+". */
export const hitsCountText = (n: number) => (n > 9 ? '9+' : `+${n}`);

/**
 * What a court's open hits badge says beside its number (Oct 29, owner: "What would calendar mark look
 * like"). false: the number alone, "+3" (the "+" small, the way the map's "+4" badges say more). true: a tiny
 * solid calendar before it and no "+", a calendar and "3" (still "9+" past nine).
 */
export const HIT_BADGE_MARK: boolean = true;

/**
 * A tiny solid calendar in the badge's ink, 7 px wide and 8 tall on either badge: its two rings, its top
 * band, and the page under a 1 px line of the badge's own colour. Drawn in whole pixels, and 8 tall so it
 * centres in the badge's 16 or 18 px inside on a whole pixel too: its straight top and bottom edges fall on
 * device pixels at 1x, 2x and 3x (only its rounded corners are smoothed; side to side it goes where the
 * centring puts it). Its body is 7 tall, the height of the digits.
 */
function calendarMark(): string {
  return `<svg width="7" height="8" viewBox="0 0 7 8" style="display:block;flex:none" aria-hidden="true">`
    + `<rect x="0" y="1" width="7" height="7" rx="1.5" fill="${colors.brandInk}"/>`
    + `<rect x="1" y="0" width="1" height="2" fill="${colors.brandInk}"/>`
    + `<rect x="5" y="0" width="1" height="2" fill="${colors.brandInk}"/>`
    + `<rect x="0" y="3" width="7" height="1" fill="${colors.brand}"/>`
    + `</svg>`;
}

/**
 * The open hits scheduled at a court that you may see (Oct 29, owner: "In the top right it has the circle
 * icon that says like +however many for hits scheduled there"; then "Put them always on top left cause top
 * right would be people"): a small badge on the court's top left corner, on every court, plain or lit, in the
 * hit flags' own colours (the brand, its ink) inside a rim of the page, the way the map's "+4" badges sit on a
 * crowd. Only a number (HIT_BADGE_MARK: a calendar before it): no face or name. It is part of the court's pin,
 * so a tap on it (even on the part standing past the court's edge) opens the court's card, which lists those hits.
 *
 * Its spacing (Oct 29, owner: "make the spicing within the circle perfect"): a true circle `px` across while
 * what it says fits ("+3", "9+"), else a pill with the same room at each end, which grows outward, away from
 * the court (it is pinned by its right edge). The "+" is set small and centred on the digits' middle, so the
 * pair sits balanced in the circle; the digits are tabular and lifted a touch, so their ink, not their
 * line box, sits in the exact middle (measured on Apple's system font). `left`: its left edge (and top) from
 * the court's corner; `px`: across (a little bigger on a big lit court). None: nothing at all.
 */
function hitsBadge(n: number, left: number, px = 20): string {
  if (!(n > 0)) return '';
  const fs = px > 20 ? 11 : 10;
  // How far the ink is lifted to sit in the exact middle: Apple's font rounds its line box, so the 11 pt
  // digits sit a little lower in theirs than the 10 pt ones do. Measured at 2x and 3x in Clean and New York:
  // the gaps above and below the ink match within half a device pixel (the browser lifts by whole device
  // pixels, so the 11 pt lift of 1 is 2 of them at 2x and 3 at 3x).
  const lift = fs > 10 ? 1 : 0.5;
  // A "1" is narrow in its tabular slot: its slot's spare right side goes, so its ink centres too.
  const digits = `<b style="display:block;font:inherit;transform:translateY(-${lift}px)${n === 1 ? ';margin-right:-1.25px' : ''}">${n > 9 ? 9 : n}</b>`;
  const plus = (side: 'left' | 'right') => `<b style="display:block;font-size:.8em;font-weight:700;transform:translateY(-${lift - 0.25}px);margin-${side}:-.5px">+</b>`;
  const said = HIT_BADGE_MARK
    ? `${calendarMark()}<i style="display:block;width:${fs > 10 ? 2 : 1.5}px;flex:none"></i>${digits}${n > 9 ? plus('left') : ''}`
    : n > 9 ? `${digits}${plus('left')}` : `${plus('right')}${digits}`;
  // A pill's ends: the room round its ink about what is above and below it (the digits' last pixel of
  // side bearing taken off the right).
  const pad = HIT_BADGE_MARK ? (fs > 10 ? '0 4px 0 4.5px' : '0 3px 0 3.5px') : '0';
  return `<i class="cs-hits" style="position:absolute;top:${left}px;right:calc(100% - ${left + px}px);z-index:5;height:${px}px;min-width:${px}px;padding:${pad};box-sizing:border-box;border-radius:999px;background:${colors.brand};color:${colors.brandInk};border:2px solid ${colors.bg};display:flex;align-items:center;justify-content:center;font:700 ${fs}px/1 ${SANS};font-style:normal;font-variant-numeric:tabular-nums;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.2);cursor:pointer">${said}</i>`;
}

/**
 * A court on the still card in Find Players: a small badge in the court
 * colour with the tiny court drawn on it and a soft halo, so the courts in
 * your city read as courts at a glance (a plain dot looked dull, Oct 2). No
 * name, and not tappable: a tap anywhere on the card opens the full map.
 * `ring`: played on this week, in the stories' green ring. A members-only
 * or private court is greyed.
 */
export function courtDotHtml(court?: Court, ring = false): string {
  const closed = !!court && isClosedCourt(court);
  const tone = closed ? colors.borderStrong : colors.court;
  const halo = ring ? storyRing(1.5, 2.5) : '';
  return `<div style="width:18px;height:18px;border-radius:5px;background:${colors.bg};border:1.5px solid ${tone};box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:${halo}0 1px 4px rgba(0,0,0,.18);pointer-events:none${closed ? ';opacity:.75' : ''}">${courtGlyph(closed ? colors.textMuted : tone, 10)}</div>`;
}

/**
 * The mark on a hit's flag: HitGlyph's drawing at flag size, a court from
 * above with a player on each side (it was a cartoon ball, Oct 2). `ink`
 * draws it; each player is cut out of the court's line by a rim of `flag`,
 * the flag's own colour, so the two never blur together this small.
 */
const ball = (ink: string, flag: string) =>
  `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.2" y="2.2" width="13.6" height="19.6" rx="1.8" stroke="${ink}" stroke-width="2.2"/><line x1="3" y1="12" x2="21" y2="12" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/><circle cx="9.4" cy="5.2" r="2.6" fill="${ink}" stroke="${flag}" stroke-width="1.4"/><circle cx="14.6" cy="18.8" r="2.6" fill="${ink}" stroke="${flag}" stroke-width="1.4"/></svg>`;

/**
 * An open hit: a small brand-green flag with a ball and when ("Sat 9am"),
 * its point on the spot. The canvases hang it from its bottom with a lift,
 * so it floats above a court pin at the same spot rather than covering it.
 */
export function hitPinHtml(hit: HitRequest, on: boolean): string {
  const when = hitShort(hit.startsAt).replace(/[<>&"]/g, '');
  const ring = on ? `0 0 0 2px ${colors.bg},` : '';
  return `<div class="cs-pin" style="display:flex;flex-direction:column;align-items:center;cursor:pointer"><div style="position:relative;display:flex;align-items:center;gap:4px;padding:${on ? '5px 10px' : '4px 8px'};border-radius:999px;background:${colors.brand};color:${colors.brandInk};white-space:nowrap;box-shadow:${ring}0 2px 8px rgba(0,0,0,${on ? '.3' : '.2'});${FONT}">${ball(colors.brandInk, colors.brand)}<span>${when}</span><!--cs-badge--></div><div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${colors.brand}"></div></div>`;
}

/** How far above its spot a hit's flag hangs: clear of a court pin there. */
export const HIT_LIFT = -10;

/** How far above the middle a picked court lands, for a map this tall: in the open strip above its card. */
export const courtLift = (mapHeight: number) => Math.round(Math.min(220, mapHeight * 0.24));
/** The same for your own pin under your (shorter) card: in clear view, so switching Open to hit shows on it. */
export const youLift = (mapHeight: number) => Math.round(Math.min(150, mapHeight * 0.14));

/** A face in a face-stack: a little smaller than a pin's own, in a ring of the page colour (PILE_DISC across). */
const PILE_FACE = 28;
const PILE_DISC = PILE_FACE + 6;
/** A player's face alone, for a face-stack (pinEngine's pile): put in the `pile` template's {face}. */
export const pileFaceHtml = (user: User) => face(user, PILE_FACE);

/** A court mark worn on a face (clusterTemplates `worn`): "{n}" beside the little court when there are several. */
const wornMark = (fill: string, ink: string) =>
  `<div class="cs-pin cs-reach" style="position:relative;display:flex;align-items:center;gap:2px;height:22px;min-width:18px;justify-content:center;padding:0 3px;border-radius:6px;box-sizing:border-box;background:${fill};color:${ink};border:2px solid ${colors.bg};box-shadow:0 1px 4px rgba(0,0,0,.25);white-space:nowrap;cursor:pointer;${FONT};font-size:11px">${courtGlyph(ink, 11)}{n}</div>`;

/**
 * What gathered pins look like (pinEngine), in the theme's colours. A
 * crowd of players is the leading player's own pin with a second disc
 * peeking out behind it and a small ink badge, "+4"; so when it splits the
 * leader's pin is left exactly where it was. A crowd of courts is a court
 * square stretched to hold its number, the little court and "11" (every
 * court at those places), quiet like a single court's square: outlined, not
 * filled, so the faces stay the loudest thing (Oct 6, owner: "Numbers +
 * fewer"; players always show a face, so a number reads as courts). Never
 * mistaken for players. Players crowding your own pin (or
 * whoever is picked) gather into a small "+3" beside it instead (`chip`).
 * Players checked in at one court, zoomed in, fan round the court's own
 * pin in a ring (pinEngine), with no lines (Oct 7, owner: a ring round a
 * court says they are at it); `spot`, a small court mark, stands in the
 * middle only when that court's pin is not on the map. Just before a group
 * splits it shows as a face-stack: the leader's pin with the next faces
 * peeking out behind it, each in a ring of the page colour (`pile`, round
 * a pileFaceHtml face), the way a likes row stacks faces.
 */
export function clusterTemplates(): { badge: string; stack: string; court: string; courtLit: string; chip: string; more: string; worn: string; wornLit: string; spot: string; pile: string } {
  const box = discSize(30);
  // A crowd of courts with one played on in the last days in it (LIT_DAYS): the same chip, its court mark the gold court a played
  // court is drawn as and a soft gold light round it, so zoomed out the yellow still shows (Dec 17, owner: "The yellow should still
  // show when zoomed out"). "{o}": how fresh the freshest one in it is (playedFade, 1 today and yesterday, fainter to 7 days);
  // "{g}": its light's strength.
  const k = playedLight();
  const light = withAlpha(k.light, 0.987).replace('0.987', '{g}');
  const inner = 30 + GAP * 2;
  const at = (box - inner) / 2;
  return {
    badge: `<div style="position:absolute;right:-7px;top:-3px;min-width:22px;height:20px;padding:0 6px;box-sizing:border-box;border-radius:999px;background:${colors.text};color:${colors.bg};border:2px solid ${colors.bg};display:flex;align-items:center;justify-content:center;${FONT};font-size:11px;box-shadow:0 1px 4px rgba(0,0,0,.2)">{n}</div>`,
    stack: `<div style="position:absolute;left:${at - 9}px;top:${at - 2}px;width:${inner}px;height:${inner}px;border-radius:999px;background:${colors.surfaceAlt};border:1.5px solid ${colors.bg};box-sizing:border-box;box-shadow:0 2px 7px rgba(0,0,0,.2)"></div>`,
    court: `<div class="cs-pin" style="position:relative;display:flex;align-items:center;gap:3px;height:24px;padding:0 7px 0 5px;border-radius:6px;background:${colors.bg};border:1.5px solid ${colors.court};box-sizing:border-box;box-shadow:0 2px 6px rgba(0,0,0,.2);color:${colors.court};white-space:nowrap;${FONT};font-size:12px;cursor:pointer">${courtGlyph(colors.court, 11)}{n}${hitDot()}</div>`,
    courtLit: `<div class="cs-pin" style="position:relative;display:flex;align-items:center;gap:4px;height:24px;padding:0 7px 0 4px;border-radius:6px;background:${colors.bg};border:1.5px solid ${colors.court};box-sizing:border-box;box-shadow:0 0 12px 5px ${light},0 2px 6px rgba(0,0,0,.2);color:${colors.court};white-space:nowrap;${FONT};font-size:12px;cursor:pointer"><span style="position:relative;width:13px;height:17px;border-radius:3px;opacity:{o};overflow:hidden;background:linear-gradient(170deg,${k.light} 0%,${k.gold} 100%);box-shadow:inset 0 0 0 1px ${withAlpha(k.deep, 0.5)}">${smallCourt(13, 17, colors.bg)}</span>{n}${hitDot()}</div>`,
    // Beside you (or whoever is picked): the others crowding your spot, as a small ink "+3" with a disc peeking behind it.
    chip: `<div class="cs-pin" style="position:relative;width:40px;height:30px;cursor:pointer"><div style="position:absolute;left:12px;top:2px;width:26px;height:26px;border-radius:999px;background:${colors.surfaceAlt};border:1.5px solid ${colors.bg};box-sizing:border-box;box-shadow:0 2px 6px rgba(0,0,0,.18)"></div><div style="position:absolute;left:0;top:2px;min-width:28px;height:26px;padding:0 7px;box-sizing:border-box;border-radius:999px;background:${colors.text};color:${colors.bg};border:2px solid ${colors.bg};display:flex;align-items:center;justify-content:center;${FONT};box-shadow:0 2px 6px rgba(0,0,0,.22)">{n}</div></div>`,
    // At the foot of a court with something on, standing for others on its spot: how many more.
    more: `<div class="cs-pin" style="position:relative;min-width:24px;height:20px;padding:0 6px;box-sizing:border-box;border-radius:999px;background:${colors.text};color:${colors.bg};border:2px solid ${colors.bg};display:flex;align-items:center;justify-content:center;${FONT};font-size:11px;box-shadow:0 1px 4px rgba(0,0,0,.2);cursor:pointer">{n}</div>`,
    // The courts a face hides, zoomed out, as a small mark on that face: gold (played on lately), or green (something on now).
    worn: wornMark(`linear-gradient(170deg,${mix(k.light, '#ffffff', 0.15)},${k.light})`, '#ffffff'),
    wornLit: wornMark(`linear-gradient(170deg,${litColours(2).b},${litColours(2).a})`, litColours(2).ink),
    // In the middle of a ring of players at a court whose own pin is not on the map: a court mark, the way a court pin looks.
    spot: `<div style="width:22px;height:22px;border-radius:6px;background:${colors.bg};border:1.5px solid ${colors.court};box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.2);pointer-events:none">${courtGlyph(colors.court)}</div>`,
    // A face peeking out of a face-stack, from the leader's disc's middle ({x},{y}) out {sx},{sy} times the pin's --cs-pv.
    pile: `<div class="cs-pf" style="left:{x}px;top:{y}px;width:${PILE_DISC}px;height:${PILE_DISC}px;margin:-${PILE_DISC / 2}px 0 0 -${PILE_DISC / 2}px;--cs-sx:{sx};--cs-sy:{sy};border-radius:999px;background:${colors.bg};display:flex;align-items:center;justify-content:center;box-shadow:0 2px 7px rgba(0,0,0,.22)">{face}</div>`,
  };
}
