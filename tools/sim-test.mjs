// Headless balance tests for APEX COIL GP, runnable with plain Node:
//   node tools/sim-test.mjs
// For each seed: the autopilot must complete all 3 laps and finish the
// race with the field close behind; the idle control (no input at all)
// must never complete a lap. A healthy build prints playerFinished
// true for every 'auto' line and false for every 'idle' line.
import { runSimTest } from '../game/src/sim.js';

const seeds = [1, 7, 42, 99, 2024];
for (const seed of seeds) {
  console.log(JSON.stringify(runSimTest(seed, 'auto', 600)));
}
for (const seed of seeds) {
  console.log(JSON.stringify(runSimTest(seed, 'idle', 120)));
}
