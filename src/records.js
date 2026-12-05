// Saved runs, and the two boards built from them.
//
// A finished run leaves exactly two numbers behind: the score it banked and the height it
// reached. Those are the two boards the title panel shows, and both are read off the saved rows
// rather than kept in parallel with them, so a record can never disagree with the run it came
// from. Every run writes a row, whether it ended in a wipeout or in space, so a long run is on
// the boards even when it was never good at either number.
//
// What used to be saved was one number: the best skip count, under `boing-gardens-best`. Skips
// are what raise a level, not what a run is remembered by, and once these two boards exist the
// number has nowhere to be shown - so the first time this module touches storage the old key is
// removed, rather than left behind as a number nothing can draw.
// Daily rows are stamped with the UTC day they belong to (daily.js). A daily row is a row
// like any other - score, height, the same two boards - except that its boards are cut to
// its own day, and the stamp is also its expiry: once the date stops matching today, no
// board can show the row any more, and the next write drops it rather than keeping rows
// nothing can draw. Ordinary rows carry no day and live on the all-time boards untouched.
import { today } from './daily.js';

const KEY = 'boing-gardens-runs';
const OLD_KEY = 'boing-gardens-best';

export const BOARD = 5;     // rows per board: the panel has room for five
const KEEP = 24;            // rows kept: every one a board still needs, plus history

let runs = null;

function load() {
  if (runs) return runs;
  runs = [];
  let raw = null;
  try { raw = localStorage.getItem(KEY) } catch { return runs }   // no storage: boards live in memory
  if (raw === null) { try { localStorage.removeItem(OLD_KEY) } catch { /* nothing to remove */ } }
  try {
    const store = JSON.parse(raw);
    if (store && Array.isArray(store.runs)) {
      runs = store.runs.filter((r) => r && typeof r.score === 'number' && typeof r.height === 'number');
    }
  } catch { /* a row that will not parse is worse than no rows at all */ }
  return runs;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, runs })) } catch { /* the boards still work */ }
}

/** Best first, ties broken by the run that skipped more, then by the newer run. */
const by = (k) => (a, b) => (b[k] - a[k]) || (b.skips - a.skips) || (b.id - a.id);

/** Trim one partition to KEEP rows, worst-on-both-boards first. Same rule as the whole
    store used to have; splitting the store into daily and ordinary partitions is what makes
    the rule have to run per partition, or today's daily rows would be trimmed away by the
    all-time history they share no board with. */
function trim(rows) {
  if (rows.length <= KEEP) return rows;
  const rank = (k) => { const s = rows.slice(); s.sort(by(k)); return (x) => s.indexOf(x) };
  const rs = rank('score'), rh = rank('height');
  const worst = (x) => Math.max(rs(x), rh(x));
  return rows.slice().sort((a, b) => worst(a) - worst(b)).slice(0, KEEP);
}

/**
 * Bank a finished run and hand back its row, whose `id` is what marks it on the panel.
 *
 * Trimming is by rank, not by age: a board must never lose the record it is showing, so the row
 * cut is the one that sits worst on *both* boards rather than simply the oldest.
 *
 * Stamping is on the way in, so a row can only ever carry the day the run was played on;
 * expiring is on the way out, so yesterday's daily rows go when a write proves the store is
 * being touched again, rather than on a timer nobody set.
 */
export function addRun(row) {
  const r = { id: Date.now(), score: 0, height: 0, skips: 0, level: 1, won: false, jumper: '',
    streak: 0, time: 0, daily: '', ...row };
  runs = load();
  runs = runs.filter((x) => !x.daily || x.daily === today());
  runs.push(r);
  const day0 = r.daily || '';
  runs = trim(runs.filter((x) => (x.daily || '') === day0)).concat(
    trim(runs.filter((x) => (x.daily || '') !== day0)));
  save();
  return r;
}
 
/** The top rows of one board - `'score'` or `'height'` - best first, read off the partition
    the panel is showing: ordinary rows, or the rows of one daily date. A daily board of a day
    nothing was played reads empty, which is the truth rather than yesterday's scores. */
export function board(kind, n = BOARD, daily = '') {
  return load().filter((r) => (r.daily || '') === daily).slice().sort(by(kind)).slice(0, n);
 }
