// Headless race runner shared by the Node tests and the screenshot
// staging: fixed-step simulation with the autopilot at the wheel, or
// with no input at all (the idle control must never finish).

import { createRace, startCountdown, stepRace, raceResults, PHASE } from './race.js';
import { driveAutopilot } from './ai.js';
import { TOTAL_LAPS } from './config.js';

export const STEP = 1 / 60;

export function runSimTest(seed, mode, seconds) {
  const race = createRace(seed);
  startCountdown(race);
  const steps = Math.round(seconds / STEP);
  let maxLapSeen = 0;
  for (let i = 0; i < steps; i++) {
    const input =
      mode === 'auto'
        ? driveAutopilot(race.player, race.track)
        : { throttle: 0, steer: 0, handbrake: false };
    stepRace(race, input, STEP);
    if (race.player.lap > maxLapSeen) maxLapSeen = race.player.lap;
    if (race.phase === PHASE.FINISHED && mode === 'auto') {
      // Let the rest of the field trickle in for the spread reading.
      for (let k = 0; k < 60 * 45 && race.finishOrder.length < race.cars.length; k++) {
        stepRace(race, driveAutopilot(race.player, race.track), STEP);
      }
      break;
    }
  }
  const results = raceResults(race);
  const finishTimes = results.filter((r) => r.finished).map((r) => r.finishTime);
  return {
    seed,
    mode,
    phase: race.phase,
    playerFinished: race.player.finished,
    playerPosition: race.player.position,
    playerLaps: race.player.lap,
    maxLapSeen,
    raceTime: Number(race.time.toFixed(1)),
    finishers: race.finishOrder.length,
    spreadSeconds:
      finishTimes.length > 1 ? Number((Math.max(...finishTimes) - Math.min(...finishTimes)).toFixed(1)) : null,
    bestLap: race.player.bestLap ? Number(race.player.bestLap.toFixed(2)) : null,
    totalLaps: TOTAL_LAPS,
  };
}

// Advance a fresh race to a staged moment for screenshots.
// stage: 'start' (grid, lights lit) | 'play' (mid-race) | 'finish' (results)
export function stageRace(seed, stage) {
  const race = createRace(seed);
  startCountdown(race);
  if (stage === 'start') {
    for (let i = 0; i < Math.round(1.4 / STEP); i++) stepRace(race, idle(), STEP);
    return race;
  }
  const target = stage === 'play' ? 62 : 60 * 20;
  for (let i = 0; i < Math.round(target / STEP); i++) {
    stepRace(race, driveAutopilot(race.player, race.track), STEP);
    if (stage === 'finish' && race.phase === PHASE.FINISHED) break;
  }
  return race;
}

function idle() {
  return { throttle: 0, steer: 0, handbrake: false };
}
