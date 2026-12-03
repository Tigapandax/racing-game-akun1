// The Serpent Ring: a closed Catmull-Rom centreline sampled into points
// with cumulative distance. Cars measure progress, off-track distance and
// corner curvature against these samples.

import { TRACK_POINTS, TRACK_HALF_WIDTH, CHECKPOINT_FRACTIONS } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      samples.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const m = samples.length;
  const dist = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % m];
    dist[i + 1] = dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = dist[m];
  // Heading and curvature per sample (curvature drives AI braking).
  const heading = new Float64Array(m);
  const curve = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 2 + m) % m];
    const b = samples[(i + 2) % m];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  for (let i = 0; i < m; i++) {
    let d = heading[(i + 6) % m] - heading[(i - 6 + m) % m];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curve[i] = Math.abs(d);
  }
  // Smooth curvature so braking zones are readable, not jittery.
  const smooth = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    let s = 0;
    for (let k = -8; k <= 8; k++) s += curve[(i + k + m) % m];
    smooth[i] = s / 17;
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of samples) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  // The start/finish line sits mid-way along the bottom straight, so the
  // grid forms on flat tarmac with the grandstand alongside.
  let startIndex = 0;
  let bestD = Infinity;
  for (let i = 0; i < m; i++) {
    const d = (samples[i][0] - 950) ** 2 + (samples[i][1] - 1515) ** 2;
    if (d < bestD) {
      bestD = d;
      startIndex = i;
    }
  }
  return {
    samples,
    dist,
    length,
    heading,
    curve: smooth,
    halfWidth: TRACK_HALF_WIDTH,
    bounds: { minX, minY, maxX, maxY },
    checkpoints: CHECKPOINT_FRACTIONS.map((fr) => (startIndex + Math.floor(fr * m)) % m),
    startIndex,
  };
}

// Nearest sample to (x, y), searching a window around the car's last index.
export function nearestOnTrack(track, x, y, hint) {
  const m = track.samples.length;
  let best = hint;
  let bestD = Infinity;
  const window = 90;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % m) + m) % m;
    const s = track.samples[i];
    const d = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the window missed (teleport/reset), fall back to a full scan.
  if (bestD > 400 * 400) {
    for (let i = 0; i < m; i++) {
      const s = track.samples[i];
      const d = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, distance: Math.sqrt(bestD), progress: track.dist[best] };
}

// Sample nearest to a world point (used for map labels and staging).
export function nearestSampleIndex(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.samples.length; i++) {
    const d = (track.samples[i][0] - x) ** 2 + (track.samples[i][1] - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

// Point `ahead` world units past sample `index`, offset sideways by `lane`.
export function pointAhead(track, index, ahead, lane) {
  const m = track.samples.length;
  const target = track.dist[index] + ahead;
  let i = index;
  let guard = 0;
  while (guard++ < m) {
    const nextDist = track.dist[i] + segmentLength(track, i);
    if (track.dist[index] + ahead <= nextDist || ahead < 0) break;
    i = (i + 1) % m;
    if (track.dist[i] > target && i !== index) break;
  }
  const s = track.samples[i];
  const h = track.heading[i];
  return {
    x: s[0] + Math.cos(h + Math.PI / 2) * lane,
    y: s[1] + Math.sin(h + Math.PI / 2) * lane,
    heading: h,
    index: i,
  };
}

function segmentLength(track, i) {
  const m = track.samples.length;
  const a = track.samples[i];
  const b = track.samples[(i + 1) % m];
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

// Worst curvature in the next `ahead` units — the AI's braking signal.
export function curvatureAhead(track, index, ahead) {
  const m = track.samples.length;
  const steps = Math.max(4, Math.round(ahead / (track.length / m)));
  let worst = 0;
  for (let k = 0; k < steps; k++) {
    const c = track.curve[(index + k) % m];
    if (c > worst) worst = c;
  }
  return worst;
}

// Grid slot: two columns behind the start line, facing along the track.
export function gridSlot(track, slot) {
  const m = track.samples.length;
  const back = 26 + Math.floor(slot / 2) * 44;
  const lane = slot % 2 === 0 ? -24 : 24;
  const stepsBack = Math.round(back / (track.length / m));
  const i = (((track.startIndex - stepsBack) % m) + m) % m;
  const s = track.samples[i];
  const h = track.heading[i];
  return {
    x: s[0] + Math.cos(h + Math.PI / 2) * lane,
    y: s[1] + Math.sin(h + Math.PI / 2) * lane,
    heading: h,
    index: i,
  };
}
