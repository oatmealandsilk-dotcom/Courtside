import { reportError } from '@/lib/crashReporting';
import { SIM_DRIVER, simLog } from '@/lib/simDriver';

/*
 * The map's move in (moveIn's MAP_BRIDGE), timed on the owner's own phone, as the check-in zoom's is (zoomTiming): one row
 * per open and one per Back, through the crash table we already have (app_errors, fatal: false; no new table). Only ever for
 * whoever the bridge reaches (admins first). A row reads, e.g.:
 *   [map-move-in] open | tap 0 start 240 landed 1130 painted 2310 swap 2345 filled 2350
 *   [map-move-in] back | back 0 go 160 closed 790 | fold
 * Every time is milliseconds from the tap (start: the zoom set going, landed: it has, painted: the full map has drawn,
 * swap: the bridge gone, filled: its names and other pins in; go: the page closed after the card's look and the fold,
 * closed: Community at rest again). Words after: moved (Back glided back to the card's view first), fold (Back folded
 * over Community's picture), late (the full map had not drawn 2.5 s after landing), finger (a finger took the bridge down).
 */
type Kind = 'open' | 'back';
interface Rec { kind: Kind; t0: number; marks: [string, number][]; notes: string[]; timer: ReturnType<typeof setTimeout> | null }
let rec: Rec | null = null;
const FILE_AFTER_MS = 6000;

export function mapTimingStart(kind: Kind, t0 = Date.now()) {
  mapTimingFile();
  rec = { kind, t0, marks: [], notes: [], timer: setTimeout(mapTimingFile, FILE_AFTER_MS) };
}
export function mapTimingMark(name: string, kind?: Kind) {
  if (!rec || (kind && rec.kind !== kind) || rec.marks.some(([n]) => n === name)) return;
  rec.marks.push([name, Date.now() - rec.t0]);
}
export function mapTimingNote(word: string) {
  if (rec && !rec.notes.includes(word)) rec.notes.push(word);
}
/** Filed now, once (a new open or Back files the last one first; otherwise a few seconds on). `kind`: only if it is that one's. */
export function mapTimingFile(kind?: Kind) {
  const r = rec;
  if (!r || (kind && r.kind !== kind)) return;
  rec = null;
  if (r.timer) clearTimeout(r.timer);
  const row = `[map-move-in] ${r.kind} | ${r.kind === 'open' ? 'tap' : 'back'} 0 ${r.marks.map(([n, t]) => `${n} ${t}`).join(' ')}${r.notes.length ? ` | ${r.notes.join(' ')}` : ''}`;
  if (SIM_DRIVER) simLog(row);
  void reportError(new Error(row), { where: 'map-move-in' });
}
