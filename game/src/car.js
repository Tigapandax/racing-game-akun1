// Arcade car physics: velocity split into forward and lateral parts.
// Lateral grip keeps the car planted; the handbrake drops grip so the
// rear steps out into a readable drift. Grass caps speed and drags hard,
// so cutting a corner never pays.

import { CAR } from './config.js';

export function createCar(spec, slotPose) {
  return {
    name: spec.name,
    color: spec.color,
    trim: spec.trim,
    shape: spec.shape,
    player: spec.player === true,
    skill: spec.skill ?? 1,
    x: slotPose.x,
    y: slotPose.y,
    heading: slotPose.heading,
    vx: 0,
    vy: 0,
    trackIndex: slotPose.index,
    progress: 0,
    lap: 0,
    checkpointsHit: 0,
    lapStartTime: 0,
    bestLap: null,
    lastLap: null,
    finished: false,
    finishTime: null,
    offTrack: false,
    drifting: false,
    steerVisual: 0,
    lane: 0,
    wobble: 0,
  };
}

export function carSpeed(car) {
  return Math.hypot(car.vx, car.vy);
}

export function forwardSpeed(car) {
  return car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
}

// input: { throttle: -1..1, steer: -1..1, handbrake: bool }
export function stepCar(car, input, dt, onTrack) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const fwd = car.vx * fx + car.vy * fy;
  const latX = car.vx - fx * fwd;
  const latY = car.vy - fy * fwd;
  const speed = Math.hypot(car.vx, car.vy);

  // Steering bites harder as speed builds, then eases off at top speed.
  const steerAuthority = Math.min(1, Math.abs(fwd) / 90) * (1 - Math.min(0.35, Math.abs(fwd) / 1400));
  const turn = input.steer * CAR.steerRate * steerAuthority * dt * (fwd < -1 ? -1 : 1);
  car.heading += turn;
  car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, dt * 14);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);

  // Engine / brake along the nose.
  let accel = 0;
  if (input.throttle > 0) accel = CAR.accel * input.throttle;
  else if (input.throttle < 0) accel = (fwd > 4 ? -CAR.brake : -CAR.accel * 0.55) * -input.throttle;
  let nvx = nfx * fwd + latX + nfx * accel * dt;
  let nvy = nfy * fwd + latY + nfy * accel * dt;

  // Grip: bleed lateral velocity. Handbrake keeps the slide alive.
  const grip = input.handbrake ? CAR.driftGrip : CAR.grip;
  const keep = Math.exp(-grip * dt);
  const nf = nvx * nfx + nvy * nfy;
  const nlx = (nvx - nfx * nf) * keep;
  const nly = (nvy - nfy * nf) * keep;
  nvx = nfx * nf + nlx;
  nvy = nfy * nf + nly;
  car.drifting = Math.hypot(nlx, nly) > 46 && speed > 90;

  // Drag and caps. Off the tarmac the car bogs down fast.
  const dragK = onTrack ? CAR.drag : CAR.offTrackDrag;
  const dragKeep = Math.exp(-dragK * dt * 0.32);
  nvx *= dragKeep;
  nvy *= dragKeep;
  const cap = onTrack ? CAR.topSpeed : CAR.offTrackTop;
  const ns = Math.hypot(nvx, nvy);
  if (ns > cap) {
    nvx = (nvx / ns) * cap;
    nvy = (nvy / ns) * cap;
  }
  if (nf < -CAR.reverseSpeed) {
    nvx = nfx * -CAR.reverseSpeed + nlx;
    nvy = nfy * -CAR.reverseSpeed + nly;
  }

  car.vx = nvx;
  car.vy = nvy;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.offTrack = !onTrack;
}

// Soft circle collision: cars trade a little speed and push apart,
// so door-to-door racing scrapes instead of exploding.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const min = 30;
  if (d2 >= min * min || d2 === 0) return false;
  const d = Math.sqrt(d2);
  const push = ((min - d) / d) * 0.5;
  a.x -= dx * push;
  a.y -= dy * push;
  b.x += dx * push;
  b.y += dy * push;
  const damp = 0.86;
  a.vx *= damp;
  a.vy *= damp;
  b.vx *= damp;
  b.vy *= damp;
  return true;
}

// Put a stranded car back on the centreline, facing along the track.
export function resetCarToTrack(car, track, pose) {
  car.x = pose.x;
  car.y = pose.y;
  car.heading = pose.heading;
  car.trackIndex = pose.index;
  car.vx = Math.cos(pose.heading) * 40;
  car.vy = Math.sin(pose.heading) * 40;
}
