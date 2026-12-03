// Rival drivers. Each one aims at a point on the racing line ahead of
// its car, brakes for the worst curvature it can see coming, and holds
// a personal lane offset so the field spreads across the road instead
// of forming a single-file train. A gentle rubber band keeps the pack
// honest: runaway leaders ease off a touch, stragglers find a little.

import { CAR } from './config.js';
import { pointAhead, curvatureAhead } from './track.js';
import { forwardSpeed } from './car.js';

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Corner speed the curvature allows: sharp hairpins demand real braking.
export function cornerSpeed(curve, skill) {
  const base = 330 - Math.min(240, curve * 340);
  return Math.max(72, base) * (0.9 + skill * 0.12);
}

export function driveAI(car, track, playerProgress, dt) {
  const speed = Math.abs(forwardSpeed(car));
  const lookAhead = 60 + speed * 0.55;
  // Personal lane drifts slowly so rivals hunt for gaps.
  car.wobble += dt * 0.35;
  const lane = car.lane + Math.sin(car.wobble + car.skill * 20) * 9;
  const target = pointAhead(track, car.trackIndex, lookAhead, lane);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const err = angleDelta(want, car.heading);
  const steer = Math.max(-1, Math.min(1, err * 2.4));

  const curve = curvatureAhead(track, car.trackIndex, 90 + speed * 0.9);
  let targetSpeed = cornerSpeed(curve, car.skill);
  // Rubber band against the player, capped so it never feels scripted.
  const gap = car.totalProgress - playerProgress;
  if (gap < -450) targetSpeed *= 1.05;
  else if (gap > 450) targetSpeed *= 0.96;
  targetSpeed = Math.min(targetSpeed, CAR.topSpeed * (0.93 + car.skill * 0.075));

  let throttle = 1;
  if (speed > targetSpeed + 12) throttle = -0.85;
  else if (speed > targetSpeed - 6) throttle = 0.25;
  const handbrake = Math.abs(err) > 0.85 && speed > 150;
  return { throttle, steer, handbrake };
}

// The autopilot used by the headless tests and the screenshot staging:
// a competent club racer with the player's exact car.
export function driveAutopilot(car, track) {
  const speed = Math.abs(forwardSpeed(car));
  const target = pointAhead(track, car.trackIndex, 55 + speed * 0.5, 0);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const err = angleDelta(want, car.heading);
  const steer = Math.max(-1, Math.min(1, err * 2.6));
  const curve = curvatureAhead(track, car.trackIndex, 80 + speed * 0.85);
  const targetSpeed = Math.min(CAR.topSpeed * 0.99, cornerSpeed(curve, 0.99));
  let throttle = 1;
  if (speed > targetSpeed + 10) throttle = -0.9;
  else if (speed > targetSpeed - 4) throttle = 0.3;
  return { throttle, steer, handbrake: Math.abs(err) > 0.9 && speed > 160 };
}
