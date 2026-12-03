// APEX COIL GP — shared constants: the circuit, the field, the race rules.

export const GAME_TITLE = 'APEX COIL GP';
export const TRACK_NAME = 'Serpent Ring';
export const TOTAL_LAPS = 3;
export const FIELD_SIZE = 8;

// Closed circuit centreline control points (world units, clockwise).
// Bottom straight holds the start/finish line; the top holds a tight
// hairpin and an S-complex that reward braking early.
export const TRACK_POINTS = [
  [420, 1520],
  [1150, 1520],
  [1850, 1500],
  [2360, 1360],
  [2560, 1040],
  [2410, 690],
  [2060, 520],
  [1760, 340],
  [1490, 520],
  [1240, 370],
  [1000, 560],
  [750, 380],
  [520, 540],
  [320, 820],
  [390, 1160],
];
export const TRACK_HALF_WIDTH = 58;

// Progress fractions where a car must register before its lap counts.
export const CHECKPOINT_FRACTIONS = [0.25, 0.5, 0.75];

// The field: distinct silhouettes and liveries, told apart at a glance.
// shape: 'gt' | 'f1' | 'hatch' | 'proto' — drawn differently in render.js.
export const FIELD = [
  { name: 'YOU', color: '#ffd23e', trim: '#1c1c22', shape: 'gt', player: true },
  { name: 'VESK', color: '#e63946', trim: '#ffffff', shape: 'f1', skill: 0.99 },
  { name: 'ORLA', color: '#2a9d8f', trim: '#0b2e2a', shape: 'proto', skill: 0.985 },
  { name: 'BRUNO', color: '#4361ee', trim: '#ffffff', shape: 'gt', skill: 0.978 },
  { name: 'PIP', color: '#f4845f', trim: '#3a1c10', shape: 'hatch', skill: 0.97 },
  { name: 'NOVA', color: '#9b5de5', trim: '#ffffff', shape: 'f1', skill: 0.962 },
  { name: 'TANK', color: '#6c757d', trim: '#ffd23e', shape: 'hatch', skill: 0.955 },
  { name: 'MIRA', color: '#ef476f', trim: '#ffffff', shape: 'proto', skill: 0.948 },
];

// Car performance (world units per second; the speedometer shows km/h).
export const CAR = {
  length: 34,
  width: 17,
  topSpeed: 330,
  reverseSpeed: 70,
  accel: 210,
  brake: 330,
  drag: 0.55,
  grip: 9.5,
  driftGrip: 2.6,
  steerRate: 2.9,
  offTrackTop: 120,
  offTrackDrag: 2.4,
};
export const KMH_PER_UNIT = 0.82;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
