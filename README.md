# Make the best racing game — APEX COIL GP

[![best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Tigapandax/racing-game-akun1/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Tigapandax/racing-game-akun1/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Entry for the [make.fun bounty "Make the best racing game"](https://make.fun/bounty/best-racing-game-20261202-2000) (competition `best-racing-game-20261202-2000`).

## The game

**APEX COIL GP** — a top-down circuit racer on the **Serpent Ring**: a grandstand straight, a fast sweep, a tight hairpin ringed with tyre stacks, and an S-complex that rewards braking early. You race 3 laps against 7 rival drivers in four car silhouettes (GT, F1, prototype, hatch), each with its own pace and racing line. The field stays close: rivals brake for corners, hunt for gaps, and a gentle rubber band keeps the pack honest without scripting the result.

- Complete race structure: title screen with track map, countdown lights, 3 laps with checkpoint-validated lap counting, live positions, finish and a full results table with best laps.
- Driving feel: arcade physics with real drift (handbrake drops rear grip), skid marks, off-track dust and bog-down, door-to-door scrapes, speed streaks and a speed-sensitive camera.
- HUD off the road: lap counter, race clock, best lap, position and standings, an analogue speedometer with km/h readout, and a live minimap of the whole circuit.
- Sound is generated in WebAudio: engine note by speed, drift hiss, countdown beeps, finish jingle. No audio files, no network.
- Controls: WASD/arrows, Space handbrake, R reset, P pause, M mute — or hold the mouse on the track to steer and accelerate.

## How it works

`game/` is plain static files (HTML + ES modules, no library, no build step). The simulation core (`track.js`, `car.js`, `ai.js`, `race.js`, `sim.js`) is DOM-free, so whole races run headless in Node: `node tools/sim-test.mjs` verifies the autopilot finishes all 3 laps on five seeds while an idle car never completes one. `main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

Play locally:

```sh
node serve.ts   # then open http://localhost:8080
```

Hand in locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
