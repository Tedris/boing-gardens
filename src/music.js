// The song is the sweep.
//
// The rope already turns at a beat - one skip per rope per revolution - so the
// music here does not have a tempo of its own. Its grid IS the sweep: one beat
// per revolution, bar lines every four revolutions, and the downbeat of every
// bar lands on a rope pass because the rope's own clock is what counts them.
// That is why a faster build plays the song faster without any code in this
// file knowing a card exists, and why the song cannot drift out of time with
// the player: there is only one clock, and it is the rope's.
//
// Songs are data, not files. A song is a list of bars; a bar is a list of
// notes; a note says where in the bar it lands (beat), how far from A3 it is
// (semitones), how long it rings (beats) and which voice sings it. The voices
// are synthesized here - the same oscillator-plus-envelope family as audio.js,
// on their own bus - so "no audio files" survives and a song is a few dozen
// lines of numbers you can write like chord charts.
//
// Intensity is the performance, not the composition: the song never changes,
// but how much of it is allowed to be heard does. The streak decides how many
// layers play (see game.js), a lost rope drops the streak and the arrangement
// falls back to the pulse, and the ease in sync() keeps the layers from
// snapping in and out.

import { sfx } from './audio.js';

const TAU = Math.PI * 2;
const A3 = 220;
const semi = (n) => A3 * Math.pow(2, n / 12);

const PULSE = 'pulse', BASS = 'bass', ARP = 'arp', LEAD = 'lead';

// --- the placeholder song ---------------------------------------------------
//
// "Garden Pulse": four bars in A minor pentatonic (A C D E G), built to sit
// under the sweep rather than over it. The pulse is the rope doubled - the
// low note on every second beat is the sweep you can hear as well as see.
// Bars 1-2 sit on A with the fifth under the second half, bar 3 moves to the
// minor third, bar 4 resolves home and low. Layers add on streak: bass walks
// the roots, an arpeggio climbs the off-beats, and a high line answers.
//
// Note: { b: beat in bar, n: semitones from A3, l: length in beats, v: voice }

const GARDEN_PULSE = {
  name: 'Garden Pulse',
  beats: 4,
  base: [
    [{ b: 0, n: 0, l: 1.8, v: PULSE }, { b: 2, n: 0, l: 1.8, v: PULSE }],
    [{ b: 0, n: 0, l: 1.8, v: PULSE }, { b: 2, n: 7, l: 1.8, v: PULSE }],
    [{ b: 0, n: 3, l: 1.8, v: PULSE }, { b: 2, n: 3, l: 1.8, v: PULSE }],
    [{ b: 0, n: 0, l: 1.8, v: PULSE }, { b: 2, n: -12, l: 1.8, v: PULSE }],
  ],
  layers: [
    // intensity >= 2: the bass walks
    [
      [{ b: 1, n: -12, l: 0.45, v: BASS }, { b: 3, n: -5, l: 0.45, v: BASS }],
      [{ b: 1, n: -12, l: 0.45, v: BASS }, { b: 3, n: -5, l: 0.45, v: BASS }],
      [{ b: 1, n: -9, l: 0.45, v: BASS }, { b: 3, n: -12, l: 0.45, v: BASS }],
      [{ b: 1, n: -12, l: 0.45, v: BASS }, { b: 3, n: -5, l: 0.45, v: BASS }],
    ],
    // intensity >= 3: the arpeggio climbs the off-beats
    [0, 1, 2, 3].map(() => [
      { b: 0.5, n: 12, l: 0.22, v: ARP }, { b: 1.5, n: 15, l: 0.22, v: ARP },
      { b: 2.5, n: 19, l: 0.22, v: ARP }, { b: 3.5, n: 22, l: 0.22, v: ARP },
    ]),
    // intensity >= 4: a high line answers the pulse
    [
      [{ b: 3, n: 24, l: 0.5, v: LEAD }],
      [{ b: 3, n: 22, l: 0.5, v: LEAD }],
      [{ b: 3, n: 19, l: 0.5, v: LEAD }],
      [{ b: 3, n: 15, l: 0.9, v: LEAD }],
    ],
  ],
};

// --- voices -----------------------------------------------------------------

function voice(v, freq, when, dur, gain) {
  const ctx = sfx.ctx();
  if (!ctx) return;
  const t = Math.max(when, ctx.currentTime + 0.005);
  const o = ctx.createOscillator(), g = ctx.createGain();
  // every voice is the same shape - attack, hold, decay - with the character
  // in the wave and the attack time; the pulse is the softest and lowest of
  // them, because it is doubling the rope rather than singing over it.
  if (v === PULSE) { o.type = 'sine'; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); }
  else if (v === BASS) { o.type = 'triangle'; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * 0.9, t + 0.015); }
  else if (v === ARP) { o.type = 'square'; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * 0.5, t + 0.006); }
  else { o.type = 'triangle'; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * 0.7, t + 0.06); }
  o.frequency.value = freq;
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(sfx.musicBus());
  o.start(t);
  o.stop(t + dur + 0.02);
}

// --- the engine -------------------------------------------------------------

const LOOKAHEAD = 0.12;   // seconds of notes scheduled ahead of the sweep
const TICK = 30;          // ms between scheduler wakes

export function createMusic(song = GARDEN_PULSE) {
  let playing = false, timer = null, muted = false;
  let intensity = 1, target = 1;
  // The last sync is the only time source: the sweep's angle, its speed, and
  // the audio clock at that instant. Everything scheduled is measured forward
  // from it, in angle, divided by the speed - so a speed change between frames
  // bends the next 120 ms of scheduling by a few milliseconds, which is below
  // hearing and far below the grid's own tolerance.
  let angle = 0, speed = 0, ctxNow = 0;
  let nextBarAngle = 0;

  const barLen = TAU * song.beats;

  function notesFor(bar) {
    const out = song.base[bar % song.base.length].slice();
    for (let i = 0; i < song.layers.length; i++) {
      if (intensity >= i + 2) out.push(...song.layers[i][bar % song.layers[i].length]);
    }
    return out;
  }

  function schedule() {
    const c = sfx.ctx();
    if (!c || muted || !speed) return;
    const horizon = angle + speed * LOOKAHEAD;
    while (nextBarAngle < horizon) {
      const bar = Math.round(nextBarAngle / barLen);
      for (const n of notesFor(bar)) {
        const when = ctxNow + (nextBarAngle + n.b * (TAU / song.beats) - angle) / speed;
        if (when >= ctxNow - 0.02) voice(n.v, semi(n.n), when, n.l * TAU / speed, 0.13);
      }
      nextBarAngle += barLen;
    }
  }

  function tick() {
    if (!playing) return;
    schedule();
    timer = setTimeout(tick, TICK);
  }

  return {
    get playing() { return playing; },
    /** The game calls this every frame with the sweep's state: the clock angle
        (unbounded, the same one collision reads), the speed, and the audio
        clock right now. While a run is live it is the music's whole world;
        while the sweep is frozen (pause, draft, panel) it simply stops being
        called and the song waits exactly where it was. */
    sync(a, sp, now) {
      angle = a; speed = sp; ctxNow = now;
      if (!playing) return;
      intensity += (target - intensity) * 0.03;
      if (intensity < 1) intensity = 1;
    },
    start() {
      if (playing) return;
      if (!sfx.ctx()) return;
      playing = true;
      intensity = target;
      // The bar grid is anchored at angle 0 - which is also where the sweep's
      // clock parks every run (rope.js:AT_START counts from it), so the first
      // bar of every run starts on the same beat of the same phrase.
      nextBarAngle = Math.floor(angle / barLen) * barLen;
      sfx.resume();
      tick();
    },
    stop() {
      playing = false;
      if (timer) { clearTimeout(timer); timer = null; }
      // notes already scheduled within the lookahead ring out; that tail is
      // the run ending under a last chord, not a glitch.
    },
    setIntensity(v) { target = Math.max(1, Math.min(4, v)); },
    setMuted(v) { muted = v; },
    /** For checks: what the engine thinks is happening, without listening. */
    state() {
      const loop = song.beats * song.base.length;
      const inLoop = (((angle / TAU) % loop) + loop) % loop;
      return {
        playing, muted, song: song.name,
        intensity: Math.round(intensity * 100) / 100,
        beat: Math.round(inLoop * 100) / 100,
        bar: Math.round(nextBarAngle / barLen),
      };
    },
  };
}
