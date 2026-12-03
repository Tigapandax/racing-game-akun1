// APEX COIL GP boot: wires input, audio, simulation and rendering into
// the game loop. Also handles the ?shot= staging used for screenshots
// (deterministic fast-forward to a chosen moment, then one frozen
// frame) and ?autopilot=1, which lets the headless browser test drive.

import { createRace, startCountdown, stepRace, PHASE } from './race.js';
import { createInput, hitButton } from './input.js';
import { createAudio } from './audio.js';
import { buildWorldCanvas, createEffects, updateEffects, drawFrame, drawTitle, drawResults } from './render.js';
import { driveAutopilot } from './ai.js';
import { STEP } from './sim.js';
import { forwardSpeed } from './car.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1);
const shot = params.get('shot');
const autopilotMode = params.get('autopilot') === '1';

let race = createRace(seed);
const world = buildWorldCanvas(race.track);
let fx = createEffects();
const input = createInput(canvas);
const audio = createAudio();
let paused = false;
let button = null;
let lastCountdownWhole = 4;
let wasFinished = false;

function playerScreenPos() {
  return { x: canvas.width / 2, y: canvas.height / 2 };
}

function advance(dt, drive) {
  const before = race.events.length;
  stepRace(race, drive, dt);
  updateEffects(fx, race, dt);
  for (let i = before; i < race.events.length; i++) {
    if (race.events[i] === 'scrape') {
      fx.shake = 1;
      audio.scrape();
    }
  }
  if (race.phase === PHASE.COUNTDOWN) {
    const whole = Math.ceil(race.countdown);
    if (whole !== lastCountdownWhole && whole >= 1 && whole <= 3) {
      audio.countdownBeep(false);
      lastCountdownWhole = whole;
    }
  }
  if (race.phase === PHASE.RACING && lastCountdownWhole !== 0) {
    audio.countdownBeep(true);
    lastCountdownWhole = 0;
  }
  if (race.player.finished && !wasFinished) {
    wasFinished = true;
    audio.finishJingle();
  }
  audio.engine(
    Math.min(1, Math.abs(forwardSpeed(race.player)) / 330),
    race.player.drifting,
    race.phase === PHASE.RACING,
  );
}

function newRace() {
  race = createRace(seed);
  fx = createEffects();
  lastCountdownWhole = 4;
  wasFinished = false;
  paused = false;
  startCountdown(race);
}

function draw() {
  if (race.phase === PHASE.TITLE) {
    button = drawTitle(ctx, race);
    return;
  }
  drawFrame(ctx, race, world, fx);
  if (race.phase === PHASE.FINISHED) {
    button = drawResults(ctx, race);
  } else {
    button = null;
  }
  if (paused) {
    ctx.fillStyle = 'rgba(8,10,16,0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f5f5f5';
    ctx.font = 'bold 44px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    ctx.font = '16px Arial, Helvetica, sans-serif';
    ctx.fillText('Press P to resume', canvas.width / 2, canvas.height / 2 + 36);
  }
}

// ---- screenshot staging: run the real simulation to a chosen moment ----
function stageShot(kind) {
  if (kind === 'title') {
    race = createRace(seed);
    draw();
    return;
  }
  race = createRace(seed);
  fx = createEffects();
  startCountdown(race);
  const auto = () => driveAutopilot(race.player, race.track);
  if (kind === 'start') {
    for (let i = 0; i < Math.round(2.6 / STEP); i++) advance(STEP, auto());
    draw();
    return;
  }
  if (kind === 'play') {
    // Fast-forward until lap 2 in the hairpin sector with a rival close:
    // the busiest honest frame the race produces.
    let best = null;
    for (let i = 0; i < Math.round(300 / STEP); i++) {
      advance(STEP, auto());
      const p = race.player;
      const frac = p.progress / race.track.length;
      const rivalsNear = race.cars.filter(
        (c) => !c.player && Math.hypot(c.x - p.x, c.y - p.y) < 340,
      ).length;
      if (p.lap >= 1 && frac > 0.38 && frac < 0.66 && rivalsNear >= 2 && Math.abs(forwardSpeed(p)) > 110) {
        best = i;
        break;
      }
      if (race.phase === PHASE.FINISHED) break;
    }
    if (best === null) {
      // Fallback: any lap-2 moment at speed.
      for (let i = 0; i < Math.round(120 / STEP) && race.phase !== PHASE.FINISHED; i++) {
        advance(STEP, auto());
        if (race.player.lap >= 1 && Math.abs(forwardSpeed(race.player)) > 160) break;
      }
    }
    draw();
    return;
  }
  if (kind === 'finish') {
    for (let i = 0; i < Math.round(600 / STEP); i++) {
      advance(STEP, auto());
      if (race.phase === PHASE.FINISHED) break;
    }
    // Let the rest of the field finish so the table shows real times.
    for (let i = 0; i < Math.round(40 / STEP) && race.finishOrder.length < race.cars.length; i++) {
      advance(STEP, auto());
    }
    draw();
  }
}

window.__raceState = () => ({
  phase: race.phase,
  lap: race.player.lap,
  position: race.player.position,
  finished: race.player.finished,
  time: Number(race.time.toFixed(1)),
  speed: Math.round(Math.abs(forwardSpeed(race.player))),
});

if (shot) {
  stageShot(shot);
  window.__shotReady = true;
} else {
  if (autopilotMode) newRace();
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const polled = input.poll(playerScreenPos());
    if (polled.mutePressed) audio.setMuted(!audio.muted);
    if (polled.pausePressed && (race.phase === PHASE.RACING || race.phase === PHASE.COUNTDOWN)) {
      paused = !paused;
    }
    if (race.phase === PHASE.TITLE && (polled.startPressed || hitButton(polled.clicked, button))) {
      audio.unlock();
      newRace();
    } else if (race.phase === PHASE.FINISHED && (polled.startPressed || hitButton(polled.clicked, button))) {
      audio.unlock();
      newRace();
    }
    if (!paused) {
      acc += dt;
      let guard = 0;
      const maxSteps = autopilotMode ? 240 : 6;
      while (acc >= STEP && guard++ < maxSteps) {
        const drive = autopilotMode ? driveAutopilot(race.player, race.track) : polled;
        advance(STEP, drive);
        acc -= autopilotMode ? STEP / 24 : STEP;
      }
      if (guard >= maxSteps) acc = 0;
    }
    draw();
    if (autopilotMode) document.title = JSON.stringify(window.__raceState());
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
