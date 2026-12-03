// The daily run: one seed per calendar day, so the draft offered today is the same draft
// everyone else is offered. Nothing is fetched and nothing is agreed between machines - the
// date is the whole protocol, which is why it is read in UTC: a run started at 23:50 local
// should be the same day's puzzle in two time zones, and a date that rolled at someone else's
// midnight is a different day's board for no reason the player could see.
//
// The stream is only half the feature; game.js decides what draws from it. Two streams, not
// one: with a shared stream a player's crit luck would advance the draft's cursor, so two
// players who picked the same cards would still be handed different offers, and the shared
// puzzle would only be shared by luck.

/** Today's date in UTC, `2026-12-03`: the seed, the board's label, and the expiry stamp all
    at once - a daily row is kept exactly as long as its own date string is today. */
export const today = () => new Date().toISOString().slice(0, 10);

/**
 * A deterministic generator from a string tag (the date, plus which stream it is).
 *
 * FNV-1a into mulberry32: ten lines, no dependency, and every browser lands on the same
 * first number for the same tag - which is the only property the daily needs. It is not a
 * good hash for anything adversarial; nobody is choosing a date to game a draft.
 */
export function dailyRng(tag) {
  let h = 0x811c9dc5;
  for (let i = 0; i < tag.length; i++) h = Math.imul(h ^ tag.charCodeAt(i), 0x01000193);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
