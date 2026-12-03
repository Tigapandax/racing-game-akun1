// Race state machine: grid, countdown lights, laps with checkpoint
// validation, live positions, and the finish. Pure logic — no DOM —
// so the headless tests in tools/ can run whole races in Node.

import { FIELD, TOTAL_LAPS, mulberry32 } from './config.js';
import { buildTrack, gridSlot, nearestOnTrack } from './track.js';
import { createCar, stepCar, collideCars, resetCarToTrack } from './car.js';
import { driveAI } from './ai.js';

export const PHASE = { TITLE: 'title', COUNTDOWN: 'countdown', RACING: 'racing', FINISHED: 'finished' };

export function createRace(seed) {
  const track = buildTrack();
  const rng = mulberry32(seed ?? 1);
  const cars = FIELD.map((spec, i) => {
    const car = createCar(spec, gridSlot(track, i));
    car.lane = (rng() - 0.5) * 44;
    car.totalProgress = -26 - Math.floor(i / 2) * 44;
    car.position = i + 1;
    return car;
  });
  return {
    track,
    cars,
    player: cars[0],
    phase: PHASE.TITLE,
    time: 0,
    countdown: 0,
    message: '',
    messageUntil: 0,
    finishOrder: [],
    events: [],
  };
}

export function startCountdown(race) {
  race.phase = PHASE.COUNTDOWN;
  race.countdown = 3.6;
  race.time = 0;
  race.events.push('countdown');
}

function updateCarProgress(race, car) {
  const near = nearestOnTrack(race.track, car.x, car.y, car.trackIndex);
  const prev = car.progress;
  car.trackIndex = near.index;
  // Progress is measured from the start/finish line, not sample zero.
  const L0 = race.track.length;
  car.progress = (near.progress - race.track.dist[race.track.startIndex] + L0) % L0;
  car.onTrackNow = near.distance <= race.track.halfWidth + 6;

  // Checkpoints must fall in order before the line counts.
  const m = race.track.samples.length;
  const nextCp = race.track.checkpoints[car.checkpointsHit];
  if (nextCp !== undefined) {
    const dCp = Math.abs(((near.index - nextCp) % m + m) % m);
    if (Math.min(dCp, m - dCp) < 26) car.checkpointsHit++;
  }
  // Crossing the line: progress wraps from near-full to near-zero.
  const L = race.track.length;
  if (prev > L * 0.82 && car.progress < L * 0.18 && car.checkpointsHit >= race.track.checkpoints.length) {
    car.checkpointsHit = 0;
    car.lap++;
    const lapTime = race.time - car.lapStartTime;
    car.lapStartTime = race.time;
    if (car.lap >= 1) {
      car.lastLap = lapTime;
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    if (car.player) {
      if (car.lap === TOTAL_LAPS - 1) setMessage(race, 'FINAL LAP', 2.2);
      else if (car.lap < TOTAL_LAPS) setMessage(race, `LAP ${car.lap + 1}`, 1.6);
    }
    if (car.lap >= TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = race.time;
      race.finishOrder.push(car.name);
      if (car.player) {
        race.phase = PHASE.FINISHED;
        setMessage(race, 'FINISH', 3);
        race.events.push('player-finished');
      }
    }
  }
  car.totalProgress = car.lap * L + car.progress;
}

function setMessage(race, text, seconds) {
  race.message = text;
  race.messageUntil = race.time + seconds;
}

function updatePositions(race) {
  const sorted = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((car, i) => {
    car.position = i + 1;
  });
  race.standings = sorted;
}

// playerInput: { throttle, steer, handbrake, reset }
export function stepRace(race, playerInput, dt) {
  if (race.phase === PHASE.COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE.RACING;
      race.time = 0;
      for (const car of race.cars) car.lapStartTime = 0;
      setMessage(race, 'GO!', 1.2);
      race.events.push('go');
    }
    return;
  }
  if (race.phase !== PHASE.RACING && race.phase !== PHASE.FINISHED) return;
  race.time += dt;

  for (const car of race.cars) {
    const near = nearestOnTrack(race.track, car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    const onTrack = near.distance <= race.track.halfWidth + 6;
    let input;
    if (car.player) {
      input = playerInput;
      if (playerInput.reset) {
        const m = race.track.samples.length;
        const i = car.trackIndex;
        const s = race.track.samples[i];
        resetCarToTrack(car, race.track, { x: s[0], y: s[1], heading: race.track.heading[i], index: i });
        input = { throttle: 0, steer: 0, handbrake: false };
      }
    } else {
      input = driveAI(car, race.track, race.player.totalProgress, dt);
    }
    if (car.finished) input = { throttle: 0.35, steer: input.steer, handbrake: false };
    stepCar(car, input, dt, onTrack);
  }
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      if (collideCars(race.cars[i], race.cars[j]) && (race.cars[i].player || race.cars[j].player)) {
        race.events.push('scrape');
      }
    }
  }
  for (const car of race.cars) updateCarProgress(race, car);
  updatePositions(race);
  if (race.message && race.time > race.messageUntil) race.message = '';
}

export function raceResults(race) {
  return race.standings.map((car) => ({
    position: car.position,
    name: car.name,
    player: car.player,
    finished: car.finished,
    finishTime: car.finishTime,
    bestLap: car.bestLap,
    lap: Math.min(car.lap + 1, TOTAL_LAPS),
  }));
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
