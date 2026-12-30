import type { User } from '@/data/types';
import type { CanvasMarker } from '@/components/map/pinEngine';
import { HIT_LIFT, OPEN_CLASS, PLAYING_CLASS, agoShort, courtPinHtml, discSize, hitPinHtml, litCourtPinHtml, litFootprint, litHalf, mePinHtml, PLAYED_FAR, pileFaceHtml, playedSize, playerPinHtml, tagFootprint } from '@/components/map/markers';
import { litCourtOf, type CourtGlow } from '@/features/places/lightUp';
import { playedAge, playedFade, playedWords, type PlayedDay } from '@/features/places/playedToday';
import { milesBetween } from '@/features/players/geo';
import { hitShort } from '@/features/hits/format';
import { COURTS_MIN_ZOOM, listedUp, type MapModel, type Placed } from '@/features/players/mapModel';
import { isOpenToHit } from '@/features/players/openToHit';
import { surfaceAdjective, surfaceKind } from '@/features/places/courtSurface';
import { LESS_AI_COURTS } from '@/theme/look';
import { colors } from '@/theme';
import { cutWords } from '@/lib/cutWords';

/** Your face on your own pin, a touch bigger than everyone else's. */
export const ME_SIZE = 38;
/** Standing on a court: within about 20 m of its pin (pinList's courtUnder). */
const ON_COURT_MILES = 0.0125;

/**
 * About how wide a name pill under a pin is (11 px type, about 6.4 px a
 * letter, its padding, the green dot and the little court when they show),
 * at most its 130 px, so the pin engine gives short names less room than
 * long ones. With and without the "· 2h" (gone below zoom 12).
 */
const CHAR = 6.4;
function nameWidths(first: string, { ago, open, court }: { ago?: string; open?: boolean; court?: boolean }): { fw: number; fws: number } {
  const base = 16 + (open ? 11 : 0) + (court ? 14 : 0) + first.length * CHAR;
  return { fw: Math.min(130, Math.round(base + (ago ? (3 + ago.length) * CHAR : 0))), fws: Math.min(130, Math.round(base)) };
}

/** A player's pin as the full map draws it (headingTweaks MAP_ALIVE: the card keeps room for it before placing courts): its face's size and its name's widths. */
export function playerPinReach(p: Placed): { ds: number; fw: number; fws: number } {
  return { ds: discSize(34), ...nameWidths(p.user.name.split(' ')[0], { ago: agoShort(p.seenAt), open: listedUp(p), court: !!p.court }) };
}

/**
 * Who leads a crowd of players gathered into "+N": someone up for a hit
 * first (their green ring then rings the gathered pin), then a friend who
 * follows each other with you (Snapchat style: zoomed out, your town's pin
 * wears a friend's face), then whoever was there most recently; anyone who
 * hides when they were last seen after.
 */
const playerRank = (p: Placed, now: number) =>
  (listedUp(p) ? 0 : 2e9) + (p.mutual ? 0 : 1e9) + (p.seenAt ? Math.max(0, now - Date.parse(p.seenAt)) / 60_000 : 1e8);

/**
 * Everything the map draws, as one list for the pin engine (pinEngine): the
 * same on the phone (MapCanvas) and in a browser (WebMap). Courts under hit
 * flags under players under you; players, the full map's courts and hit
 * flags may gather into "+N" when they crowd. You and the picked player
 * never gather into anyone (whoever crowds you shows as "+N" beside you);
 * a picked court or hit never gathers at all.
 */
export function mapMarkers({ model, expanded, me, shown, selectedId, selectedCourtId, selectedHitId, hidden = false, checkedIn = false, playing = null, glow = null, today = null, meHold = null, land = 0 }: {
  model: MapModel; expanded: boolean; me: User; shown: Placed[]; selectedId: string | null; selectedCourtId: string | null; selectedHitId: string | null;
  /** You chose "Only me": your own pin says so. */
  hidden?: boolean;
  /** Up to hit is on for you: your pin wears the ring friends see. */
  checkedIn?: boolean;
  /**
   * The check-in zoom (checkInZoom) on its way down to you: your pin waits to land until the camera
   * settles. 'keep': it stays as it was before the tap ("You · Hidden"); 'out': it is not on the map yet.
   */
  meHold?: 'keep' | 'out' | null;
  /** The check-in zoom has come down on you: your pin lands (pinEngine's CanvasMarker.land). */
  land?: number;
  /**
   * You are playing a live session, checked in at this court (Oct 6; see
   * livePin): your pin wears the green ring and "Playing now · <court>", and
   * the court glows the way a court with players on it does, counting you.
   */
  playing?: { courtId: string; courtName: string } | null;
  /**
   * Courts light up (features/places/lightUp; admins first): what is on at each court right now. A
   * lit court is a big tile with its light moving (litCourtPinHtml) and its count ("4 here") under
   * it; the players at it fold into its corner (friends' faces, then "+5"), with no pins of their
   * own beside it (Oct 27 review). Full map only, never the still card. Null: as before.
   */
  glow?: Map<string, CourtGlow> | null;
  /**
   * Played here today or yesterday (features/places/playedToday; off until approved): courts with something public
   * there today wear a soft warm glow, those whose latest was yesterday a calmer one, and (LIT_DAYS) those from the days
   * before no glow, fainter each day. A lit court (glow) keeps its own look. Null: as before.
   */
  today?: Map<string, PlayedDay> | null;
}): CanvasMarker[] {
  const now = Date.now();
  // Full court pins only on the full map (the model draws none on the card either).
  // A court played on this week wears the green story ring (courts only, never a random spot).
  // Courts show only from about a city in (COURTS_MIN_ZOOM, the same zoom they load from):
  // zoomed out on a country they fade away (the map says "Zoom in to see all courts"), and
  // none of them is drawn there. The picked court stays with its card.
  // What is on at each court right now, its glow and its label (Oct 6, owner): players standing
  // on it ("3 playing"), else its soonest open hit ("Hit 6pm"), whose flag then folds into it.
  const playingAt = new Map<string, number>();
  const hitAt = new Map<string, string>();
  if (expanded) {
    for (const p of shown) if (p.court) playingAt.set(p.court.id, (playingAt.get(p.court.id) ?? 0) + 1);
    for (const h of model.hits) {
      const id = h.hit.place.id;
      if (id && (!hitAt.has(id) || h.hit.startsAt < hitAt.get(id)!)) hitAt.set(id, h.hit.startsAt);
    }
  }
  // How many open hits are scheduled at each court, for the "+2" on its corner (Oct 29, owner): the hits
  // you may see (model.hits: the Open hits list's own filters, called off, past, blocked, muted, who may
  // see it). Each hit counts on one court only: the court it was made at when that court is on the map,
  // else the nearest court within 0.15 mi (the court card's sameCourt distance), so two courts side by
  // side in one park never both count the same hit.
  const hitsAt = new Map<string, number>();
  let pickedAt: string | undefined;
  if (expanded && model.courts.length) {
    const ids = new Set(model.courts.map((c) => c.id));
    for (const h of model.hits) {
      let id = h.hit.place.id && ids.has(h.hit.place.id) ? h.hit.place.id : undefined;
      if (!id) {
        let best = 0.15;
        for (const c of model.courts) {
          const miles = milesBetween(h.at, c);
          if (miles < best) { best = miles; id = c.id; }
        }
      }
      if (id) hitsAt.set(id, (hitsAt.get(id) ?? 0) + 1);
      // A picked hit's flag stands over its court's top edge (HIT_LIFT), so that court's badge steps aside
      // while it is picked: the flag and its card say it.
      if (id && h.hit.id === selectedHitId) pickedAt = id;
    }
  }
  const drawn = new Set<string>();
  // How much higher than a quiet court's square each court drawn in gold reaches (a picked hit's flag hangs that much higher there).
  const taller = new Map<string, number>();
  // The court someone exactly placed is standing on (within about 20 m of its pin), if any: the nearest. Only exact spots (you,
  // friends who follow each other with you): a rough spot is nudged about, so it never puts anyone at a court.
  const courtUnder = (spot: { lat: number; lng: number }, prefer?: string): string | undefined => {
    let best: string | undefined;
    let bestMiles = ON_COURT_MILES;
    for (const c of expanded ? model.courts : []) {
      const miles = milesBetween(spot, c);
      if (miles < ON_COURT_MILES && c.id === prefer) return `c:${c.id}`;
      if (miles < bestMiles) { bestMiles = miles; best = `c:${c.id}`; }
    }
    return best;
  };
  // Your own spot, on the full map only (see "Your pin" below): where your pin stands, for the court you play at.
  const meAt = expanded ? model.mePos : null;
  const list: CanvasMarker[] = (expanded ? model.courts : []).map((c, i) => {
    const on = c.id === selectedCourtId;
    const ringed = model.ringed.has(c.id);
    drawn.add(c.id);
    const n = playingAt.get(c.id) ?? 0;
    const hit = hitAt.get(c.id);
    // Your live session's court counts you: "You're playing", "You + 2 playing".
    const yours = playing?.courtId === c.id;
    // Lit up (glow): its level and its count ("4 here", "You’re here", "Hit 6pm") say what is on instead.
    const g = glow?.get(c.id);
    const tag = glow ? g?.label ?? (hit ? `Hit ${hitShort(hit).replace(/^Today /, '')}` : undefined) : yours ? (n ? `You + ${n} playing` : 'You’re playing') : n ? `${n} playing` : hit ? `Hit ${hitShort(hit).replace(/^Today /, '')}` : undefined;
    // Your pin standing on it already says so: the court only glows under it, no words beside.
    const underYou = (yours || !!g?.you) && !on && !!meAt && !model.meRough && milesBetween(meAt, c) < 0.05;
    const hits = c.id === pickedAt ? 0 : hitsAt.get(c.id) ?? 0;
    const hitsSaid = hits ? `${hits} open ${hits === 1 ? 'hit' : 'hits'}` : null;
    if (g) {
      // A lit court (Oct 27 review; Oct 28, three looks to pick from: LIT_LOOK): big, its light moving, who is
      // there on it (one or two: their circles, no number; more: two circles and "+5"; friends' faces, you when
      // your own pin is not standing on it, everyone else a stranger's plain disc), its words under it. Above
      // plain players' pins (3), so someone just beside it never covers who is there; under you and the picked.
      const faces = [...(g.you && !underYou ? [me] : []), ...g.friends];
      const others = Math.max(0, g.people - (g.you ? 1 : 0) - g.friends.length);
      const half = litHalf(g.level, on, faces.length + others > 0);
      const pin = { level: g.level, on, label: underYou ? undefined : g.label, faces, others, live: g.live, hits };
      return {
        id: `c:${c.id}`, lat: c.lat, lng: c.lng,
        html: litCourtPinHtml(c, pin),
        // lb, lbn, ls: all it reaches round its spot (faces, words; close in its words name it), and how much smaller zoomed out
        // (markers.ts .cs-far .cs-lit).
        z: on ? 5 : 4, k: 'c' as const, r: -g.level * 1e7 - g.people * 1000 + i, sel: on, solo: true, lit: true, lb: litFootprint(c, pin), lbn: litFootprint(c, pin, true), ls: 1, n: c.count, cw: half, g: 'c' as const,
        role: 'button', label: [c.name, LESS_AI_COURTS && surfaceKind(c.surface) ? `${surfaceAdjective[surfaceKind(c.surface)!]} court${c.count === 1 ? '' : 's'}` : null, g.label, hitsSaid].filter(Boolean).join(', '),
      };
    }
    // Something on: never gathered into a court crowd, above the others, and shown at every zoom (as its hit's flag was).
    // `n`: how many courts it is, for the count on a crowd.
    // Played here today: the soft warm glow (and "Played today" by its name, close in), ahead of the quiet courts in a crowd.
    // Yesterday: the same, calmer, behind today's and still ahead of the quiet ones.
    const played = (expanded && today?.get(c.id)) || null;
    // Drawn as a court in gold (playedSize; not while it glows green, as courtPinHtml has it): it stands taller than a quiet
    // court's square, so the engine is told its size (cw and ch with the square's few px to spare, lb, and ls zoomed out) and
    // keeps room for all of it.
    const green = underYou ? !(glow && tag) : !!tag && !glow;
    const gold = played && !green ? playedSize(on) : null;
    if (gold) taller.set(c.id, Math.round(gold[1] / 2) - 11);
    // Its light reaches further than its pin, so it stands a little under anything else with something to say (an open hit's
    // number and words, at 2): the light falls behind them, never over them. Still above the quiet courts (1), today's over yesterday's,
    // and yesterday's over the days before (LIT_DAYS), the fresher over the fainter (whole hundredths: the engine's z-index is z × 100).
    const z = on ? 4 : gold ? (tag ? 1.9 : played === 'today' ? 1.8 : (171 - playedAge(played!)) / 100) : tag || played ? 2 : 1;
    return { id: `c:${c.id}`, lat: c.lat, lng: c.lng, html: courtPinHtml(c, on, ringed, underYou ? undefined : tag, underYou, !!glow && !!tag, hits, played), z, k: 'c' as const, r: (played === 'today' ? -1e6 : played ? -5e5 + (playedAge(played) - 1) * 5e4 : ringed ? 0 : 1e6) - c.count * 1000 + i, sel: on, solo: !!tag, pf: played ? playedFade(played) : undefined, lb: tag && !underYou ? tagFootprint(c, on, tag, !glow, false, gold) : undefined, lbn: tag && !underYou ? tagFootprint(c, on, tag, !glow, true, gold) : undefined, ls: gold ? PLAYED_FAR : glow || !tag ? 0.72 : 1, ...(gold ? { cw: Math.ceil(gold[0] / 2) + 3, ch: Math.ceil(gold[1] / 2) + 3 } : null), n: c.count, g: 'c' as const, role: 'button', label: [c.name, LESS_AI_COURTS && surfaceKind(c.surface) ? `${surfaceAdjective[surfaceKind(c.surface)!]} court${c.count === 1 ? '' : 's'}` : null, tag, played ? `played here ${playedWords(played)}` : null, hitsSaid].filter(Boolean).join(', '),
      // Played on lately (its gold glow) shows at every zoom too (Dec 22, owner: "the yellow glow should be seen or green
      // glow should be seen from super far"), like a lit court and anything with something on.
      mz: on || tag || played ? undefined : COURTS_MIN_ZOOM };
  });
  // The still card: your city's courts as quiet dots, under everything.
  // The still card shows people and hits only; courts live on the full map (Oct 3, owner).
  // Open hits as flags, hung above any court pin at the same spot — on the
  // full map only. On the still card the flags crowded the city's name in the
  // middle, and the hits are listed just below it anyway (Oct 2).
  for (const h of expanded ? model.hits : []) {
    const on = h.hit.id === selectedHitId;
    // A hit at a court on the map is that court's "Hit 6pm" (its card lists it); picked, its flag shows.
    if (!on && h.hit.place.id && drawn.has(h.hit.place.id)) continue;
    // Crowded flags gather behind the soonest one.
    list.push({ id: `h:${h.hit.id}`, lat: h.at.lat, lng: h.at.lng, html: hitPinHtml(h.hit, on), anchor: 'bottom', offsetY: HIT_LIFT - (taller.get(h.hit.place.id ?? '') ?? 0), z: on ? 5 : 2, k: 'h', r: Date.parse(h.hit.startsAt) || 0, sel: on, g: 'h', role: 'button', label: `Open hit at ${h.hit.place.name}` });
  }
  for (const p of shown) {
    const on = p.user.id === selectedId;
    // At a lit court now (lightUp's atCourtNow): a face on its corner, or its "+N", in place of a pin of their own
    // (Oct 27 review). Picked, their own pin shows. So does a friend's whose spot there is hours old: the court no
    // longer counts them, and their pin says how long ago it was (sweep Dec 29).
    if (glow && expanded && !on && litCourtOf(glow, p.user.id)) continue;
    const size = on ? 42 : 34;
    // Open to hit is a class on the pin (cls), so it eases on and off in place rather than redrawing;
    // an open player stands above the plain ones beside them, so a neighbour never covers their ring.
    const widths = expanded ? nameWidths(p.user.name.split(' ')[0], { ago: agoShort(p.seenAt), open: listedUp(p), court: !!p.court }) : { fw: discSize(size), fws: discSize(size) };
    list.push({
      ...widths,
      id: `p:${p.user.id}`, lat: p.at.lat, lng: p.at.lng,
      html: playerPinHtml(p.user, { size, on, label: expanded, seenAt: p.seenAt, atCourt: !!p.court }),
      cls: listedUp(p) ? OPEN_CLASS : '', anchor: expanded ? 'top' : 'center', offsetY: expanded ? -discSize(size) / 2 : 0,
      z: on ? 5 : listedUp(p) ? 4 : 3, k: 'p', r: playerRank(p, now), sel: on, ds: discSize(size), g: 'p',
      // Checked in at a court: only players at one court ring round it (pinEngine). Their face alone, for a face-stack.
      at: !expanded ? undefined : p.court ? `c:${p.court.id}` : p.rough ? undefined : courtUnder(p.at), fh: expanded ? pileFaceHtml(p.user) : undefined,
      // On the still card the whole card is the one button; the pins only name who is there.
      role: expanded ? 'button' : undefined, label: p.user.name,
    });
  }
  // Your pin only where you last shared your location; location off, no pin.
  // Not on the still card: it shows your city, never your spot in it.
  const mine = meHold === 'out' ? null : meAt;
  // Waiting for the camera to come down (meHold 'keep'): your pin as it was before the tap.
  const meHidden = hidden || meHold === 'keep';
  // Hung by its top, the face on your spot; Open to hit switches its class, so the green ring draws in behind your card.
  // Never gathered: players crowding your spot gather into a "+N" beside you (fix).
  // Your tag: "You", with "· Playing now · <court>", "· Up to hit" or "· Hidden" when they show.
  const nowWords = playing ? ` · Playing now · ${cutWords(playing.courtName, 18)}` : '';
  // Your ring, or Up to hit itself: friends see you up either way, so your own pin says so too.
  const meUp = isOpenToHit(me) || (checkedIn && !meHidden);
  const meWidths = nameWidths(`You${nowWords}${meUp ? ' · Up to hit' : ''}${meHidden ? ' · Hidden' : ''}`, { open: meUp || !!playing });
  const meClass = [meUp ? OPEN_CLASS : '', playing ? PLAYING_CLASS : ''].filter(Boolean).join(' ');
  // Standing on a court (the one you are playing at first): players checked in at it ring round you. (Only an area: at none.)
  if (mine) list.push({ ...meWidths, at: model.meRough ? undefined : courtUnder(mine, playing?.courtId), id: 'me', lat: mine.lat, lng: mine.lng, html: mePinHtml(me, ME_SIZE, meHidden, playing ? playing.courtName : undefined), cls: meClass, anchor: 'top', offsetY: -discSize(ME_SIZE) / 2, z: 6, k: 'p', fix: true, r: -1, ds: discSize(ME_SIZE), g: 'p', role: 'button', label: 'You', up: !meHidden, rc: colors.brand, ...(land && !meHidden ? { land } : {}) });
  return list;
}

/**
 * The Community card drawing the full map's pins (the check-in zoom's v5, admins: NearbyMap's `fullCard`): the full map's
 * list as it is, but for two things. Its courts show at the card's zoom too (the full map shows them from about a city in,
 * COURTS_MIN_ZOOM, which the card is just short of and the push-in passes: they would come in part way). And your own pin
 * never drops in or pops there (it lands on you at the end of the dive, on the full map).
 */
export function onTheCard(list: CanvasMarker[]): CanvasMarker[] {
  return list.map((m) => (m.mz != null || m.up !== undefined || m.land ? { ...m, mz: undefined, up: undefined, land: undefined } : m));
}
