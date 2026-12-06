// Boot: canvas, fixed-step loop, one-button input.
import { createGame, SLOT } from './game.js';
import { sfx } from './audio.js';

const stage = document.getElementById('stage');
const game = createGame(stage);

function fit() {
  game.resize(innerWidth, innerHeight);
}
addEventListener('resize', fit);
fit();

const PRESS = new Set(['Space', 'ArrowUp', 'KeyW', 'Enter', 'NumpadEnter']);
let pressed = false;

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (PRESS.has(e.code)) {
    e.preventDefault();
    // with the help panel up, the jump key closes it instead of jumping underneath
    if (helpOpen()) { toggleHelp(false); return; }
    if (!pressed) { pressed = true; game.press(); }
  } else if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
    toggleHelp();
  } else if (SLOT.includes(e.code)) {
    game.pick(SLOT.indexOf(e.code));
  } else if (e.code === 'KeyM') {
    toggleMute();
  } else if (e.code === 'KeyH') {
    toggleContrast();
  } else if (e.code === 'KeyR') {
    game.quickRestart();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.code === 'Escape' && helpOpen()) toggleHelp(false);
    else togglePause();
  } else if (e.code === 'KeyC') {
    game.cycleCharacter();
  } else if (e.code === 'KeyD') {
    game.toggleDaily();
  }
});
addEventListener('keyup', (e) => {
  if (PRESS.has(e.code)) { pressed = false; game.release(); }
});

// One button, two hands: a key on a desk, a tap anywhere on a phone. These live
// on the window because #screen and #draft cover the canvas, so a tap on the
// title or on the backdrop never reached #stage - with the listener on the
// stage, a touch-only machine could not start a run at all.
// #daily is a control and not the one button: arming the daily must never also start a run.
// #help joins the list for the same reason: a tap on the panel that lists the controls
// closes it, and must not also be a jump underneath.
const isControl = (t) => !!(t && t.closest && t.closest('#mute, #pause, #swap, #contrast, #helpbtn, #daily, #help, .card'));
const down = (e) => {
  if (e.pointerType === 'touch') game.setTouchUI(true);
  if (e.button !== undefined && e.button > 0) return;
  if (helpOpen()) { toggleHelp(false); return; }
  if (isControl(e.target)) return;
  game.press();
};
const up = () => game.release();
// iOS 12 and a few in-app webviews never fire pointer events, which otherwise
// leaves a fully rendered game wired to nothing at all: the taps simply have no
// listener. Bind the older touch/mouse pairs there.
if (window.PointerEvent) {
  addEventListener('pointerdown', down);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
} else {
  addEventListener('touchstart', (e) => {
    game.setTouchUI(true);
    if (helpOpen()) { toggleHelp(false); return; }
    if (!isControl(e.target)) game.press();
  }, { passive: true });
  addEventListener('touchend', up);
  addEventListener('touchcancel', up);
  addEventListener('mousedown', down);
  addEventListener('mouseup', up);
}
// Losing the window is not a wipeout: the run waits instead of sweeping on
// without a player, which is the difference between alt-tabbing and dying.
addEventListener('blur', () => { pressed = false; game.release(); game.setPause(true); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { game.setPause(true); }
});
// stop the page from scrolling / long-press selecting on touch
addEventListener('contextmenu', (e) => e.preventDefault());

// Settings that outlive the page: mute and high contrast are both remembered, so a player
// who mutes once does not mute again on every visit. One key, one object, best-effort:
// private windows and full storages throw, and a setting that will not save is a setting
// that lasts until the tab closes, which is still better than one lost every time.
const PREF_KEY = 'boing-gardens-prefs';
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem(PREF_KEY)) || {} } catch { prefs = {} }
function savePrefs() {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)) } catch { /* lasts until close */ }
}

const muteBtn = document.getElementById('mute');
function applyMute(m) {
  muteBtn.dataset.m = m ? '1' : '0';
  muteBtn.innerHTML = m ? '&#9835;' : '&#9835;&#822;';
  sfx.mute(m);
  game.setMusicMuted(m);   // the song stops being scheduled as well as being silenced
}
function toggleMute() {
  const m = muteBtn.dataset.m !== '1';
  applyMute(m);
  prefs.muted = m;
  savePrefs();
}
if (prefs.muted) applyMute(true);
muteBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMute();
});

const contrastBtn = document.getElementById('contrast');
function applyContrast(on) {
  document.documentElement.dataset.contrast = on ? '1' : '0';
  contrastBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function toggleContrast() {
  const on = document.documentElement.dataset.contrast !== '1';
  applyContrast(on);
  prefs.contrast = on;
  savePrefs();
}
if (prefs.contrast) applyContrast(true);
contrastBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleContrast();
});

// The panel that lists the controls, on demand. Opening it pauses a live run - a sweep left
// turning while the reader looks up the keys would end the run without them - and closing
// gives the pause back only if this opening was the reason for it, so a run the player had
// already paused themselves stays paused.
const helpEl = document.getElementById('help');
let helpPaused = false;
const helpOpen = () => helpEl.classList.contains('on');
function toggleHelp(on) {
  const want = on === undefined ? !helpOpen() : on;
  if (want === helpOpen()) return;
  if (want) {
    helpPaused = game.state === 'run' || game.state === 'ready';
    if (helpPaused) game.setPause(true);
  } else if (helpPaused) {
    game.setPause(false);
    helpPaused = false;
  }
  helpEl.classList.toggle('on', want);
  helpEl.setAttribute('aria-hidden', want ? 'false' : 'true');
}

const pauseBtn = document.getElementById('pause');
function togglePause() {
  game.togglePause();
  paintPause();
}
/** The glyph says what the button will do next, because on a phone it is the only
    way into a pause - a frozen two-bar icon would just look broken. */
function paintPause() {
  const p = game.paused ? '1' : '0';
  if (pauseBtn.dataset.p === p) return;
  pauseBtn.dataset.p = p;
  pauseBtn.innerHTML = p === '1' ? '&#9654;' : '&#10073;&#10073;';
}
pauseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  togglePause();
});
paintPause();

document.getElementById('swap').addEventListener('click', (e) => {
  e.stopPropagation();
  game.cycleCharacter();
});

document.getElementById('daily').addEventListener('click', (e) => {
  e.stopPropagation();
  game.toggleDaily();
});

document.getElementById('helpbtn').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleHelp(true);
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.step(dt);
  paintPause();          // the panel can also be lifted by a tap anywhere
  game.render();          // the pixel buffer and the one post pass, in game.js
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// PWA: the worker makes the game offline and installable. Registered on load so
// boot is never delayed by it, and resolved against this script's own URL so
// the root-level sw.js is found whatever path the page is served under. Failure
// is not fatal - the game runs, it just stays online-only - so it is a warning
// and not the boot channel's business.
if ('serviceWorker' in navigator) {
  addEventListener('load', () => {
    navigator.serviceWorker
      .register(new URL('../sw.js', import.meta.url))
      .catch((err) => console.warn('service worker not registered:', err));
  });
}

// small surface for automated checks
window.game = game;
