// All canvas drawing: the pre-rendered Serpent Ring world (grass, kerbs,
// grandstand, trees), the cars in four silhouettes, skid marks and dust,
// the HUD (lap counter, speedometer, minimap, standings), the title
// screen with its track map, and the results table.

import { GAME_TITLE, TRACK_NAME, TOTAL_LAPS, KMH_PER_UNIT, mulberry32 } from './config.js';
import { nearestSampleIndex } from './track.js';
import { formatTime, raceResults, PHASE } from './race.js';
import { forwardSpeed } from './car.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const FONT = 'Arial, Helvetica, sans-serif';

function pathFromSamples(ctx, samples, close = true) {
  ctx.beginPath();
  ctx.moveTo(samples[0][0], samples[0][1]);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i][0], samples[i][1]);
  if (close) ctx.closePath();
}

function offsetPoints(track, side) {
  const pts = [];
  for (let i = 0; i < track.samples.length; i++) {
    const s = track.samples[i];
    const h = track.heading[i] + (side * Math.PI) / 2;
    pts.push([s[0] + Math.cos(h) * track.halfWidth, s[1] + Math.sin(h) * track.halfWidth]);
  }
  return pts;
}

function drawStartLine(ctx, track) {
  const s = track.samples[track.startIndex];
  const h = track.heading[track.startIndex];
  ctx.save();
  ctx.translate(s[0], s[1]);
  ctx.rotate(h);
  const w = track.halfWidth * 2;
  // Chequered line: two rows across the full road width.
  const cols = 10;
  const cellW = w / cols;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#14141a';
      ctx.fillRect(-8 + r * 8, -w / 2 + c * cellW, 8, cellW);
    }
  }
  // Gantry just behind the line so the chequers stay visible.
  ctx.fillStyle = '#22242c';
  ctx.fillRect(-26, -w / 2 - 24, 10, 20);
  ctx.fillRect(-26, w / 2 + 4, 10, 20);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(-28, -w / 2 - 28, 14, w + 56);
  ctx.fillStyle = '#14141a';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(-21, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(TRACK_NAME.toUpperCase(), 0, 1);
  ctx.restore();
  ctx.restore();
}

function scatterTrees(ctx, track) {
  const rng = mulberry32(20261203);
  const b = track.bounds;
  let placed = 0;
  let guard = 0;
  while (placed < 150 && guard++ < 4000) {
    const x = b.minX - 220 + rng() * (b.maxX - b.minX + 440);
    const y = b.minY - 220 + rng() * (b.maxY - b.minY + 440);
    let clear = true;
    for (let i = 0; i < track.samples.length; i += 6) {
      const s = track.samples[i];
      if ((s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y) < (track.halfWidth + 46) ** 2) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const r = 12 + rng() * 16;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(x + 4, y + 5, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rng() > 0.5 ? '#2d5a2e' : '#356b33';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    placed++;
  }
}

function drawGrandstand(ctx, track) {
  // South of the start straight: stand block, crowd dots, pit building.
  const s = track.samples[track.startIndex];
  const x = s[0] - 190;
  const y = s[1] + track.halfWidth + 46;
  ctx.fillStyle = '#8b93a1';
  ctx.fillRect(x, y, 380, 54);
  ctx.fillStyle = '#6e7684';
  ctx.fillRect(x, y, 380, 12);
  const rng = mulberry32(77);
  const crowd = ['#e63946', '#ffd23e', '#4361ee', '#f5f5f5', '#2a9d8f', '#ef476f'];
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
    ctx.fillRect(x + 6 + rng() * 368, y + 16 + rng() * 32, 4, 4);
  }
  const px = s[0] - 170;
  const py = s[1] - track.halfWidth - 92;
  ctx.fillStyle = '#d8dce3';
  ctx.fillRect(px, py, 340, 44);
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(px, py, 340, 10);
  ctx.fillStyle = '#ffd23e';
  for (let i = 0; i < 8; i++) ctx.fillRect(px + 12 + i * 42, py + 18, 30, 16);
  ctx.fillStyle = '#22242c';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('PIT LANE', px + 170, py - 6);
}

function drawTyreStacks(ctx, track) {
  // Outside the hairpin: red and white tyre stacks.
  let worst = 0;
  let wi = 0;
  for (let i = 0; i < track.samples.length; i++) {
    if (track.curve[i] > worst) {
      worst = track.curve[i];
      wi = i;
    }
  }
  for (let k = -14; k <= 14; k += 2) {
    const i = (wi + k + track.samples.length) % track.samples.length;
    const s = track.samples[i];
    const h = track.heading[i] - Math.PI / 2;
    const x = s[0] + Math.cos(h) * (track.halfWidth + 20);
    const y = s[1] + Math.sin(h) * (track.halfWidth + 20);
    ctx.fillStyle = k % 4 === 0 ? '#e63946' : '#f5f5f5';
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function buildWorldCanvas(track) {
  const margin = 320;
  const b = track.bounds;
  const w = Math.ceil(b.maxX - b.minX + margin * 2);
  const h = Math.ceil(b.maxY - b.minY + margin * 2);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.translate(margin - b.minX, margin - b.minY);

  // Grass with mow stripes.
  ctx.fillStyle = '#40783c';
  ctx.fillRect(b.minX - margin, b.minY - margin, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = b.minX - margin; x < b.maxX + margin; x += 180) {
    ctx.fillRect(x, b.minY - margin, 90, h);
  }

  // Kerbs: white band, red dashes over it, then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  pathFromSamples(ctx, track.samples);
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = track.halfWidth * 2 + 15;
  ctx.stroke();
  pathFromSamples(ctx, track.samples);
  ctx.strokeStyle = '#c1272d';
  ctx.lineWidth = track.halfWidth * 2 + 15;
  ctx.setLineDash([30, 30]);
  ctx.stroke();
  ctx.setLineDash([]);
  pathFromSamples(ctx, track.samples);
  ctx.strokeStyle = '#33363d';
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke();
  // Worn racing line sheen.
  pathFromSamples(ctx, track.samples);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = track.halfWidth * 1.1;
  ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    pathFromSamples(ctx, offsetPoints(track, side));
    ctx.strokeStyle = 'rgba(245,245,245,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Centre dashes on the straights read as speed.
  pathFromSamples(ctx, track.samples);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.setLineDash([16, 26]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx, track);
  drawGrandstand(ctx, track);
  drawTyreStacks(ctx, track);
  scatterTrees(ctx, track);
  return { canvas, offsetX: margin - b.minX, offsetY: margin - b.minY };
}

export function createEffects() {
  return { skids: [], dust: [], shake: 0 };
}

export function updateEffects(fx, race, dt) {
  for (const car of race.cars) {
    const speed = Math.hypot(car.vx, car.vy);
    if ((car.drifting || car.offTrack) && speed > 70) {
      const back = 12;
      fx.skids.push({
        x: car.x - Math.cos(car.heading) * back,
        y: car.y - Math.sin(car.heading) * back,
        a: 0.5,
      });
      if (car.offTrack) {
        fx.dust.push({
          x: car.x - Math.cos(car.heading) * back + (Math.random() - 0.5) * 10,
          y: car.y - Math.sin(car.heading) * back + (Math.random() - 0.5) * 10,
          r: 4 + Math.random() * 5,
          life: 0.7,
        });
      }
    }
  }
  if (fx.skids.length > 2600) fx.skids.splice(0, fx.skids.length - 2600);
  for (const s of fx.skids) s.a -= dt * 0.02;
  fx.skids = fx.skids.filter((s) => s.a > 0.05);
  for (const p of fx.dust) {
    p.life -= dt;
    p.r += dt * 14;
  }
  fx.dust = fx.dust.filter((p) => p.life > 0);
  fx.shake = Math.max(0, fx.shake - dt * 3);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 4, 19, 10, car.heading, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.heading);
  // Wheels.
  ctx.fillStyle = '#101014';
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    roundRect(ctx, -5, -2.6, 10, 5.2, 2);
    ctx.fill();
    ctx.restore();
  };
  wheel(11, -9.5, car.steerVisual * 0.5);
  wheel(11, 9.5, car.steerVisual * 0.5);
  wheel(-11, -9.5, 0);
  wheel(-11, 9.5, 0);

  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  if (car.shape === 'f1') {
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(8, -3.4);
    ctx.lineTo(-4, -6.4);
    ctx.lineTo(-13, -6.4);
    ctx.lineTo(-13, 6.4);
    ctx.lineTo(-4, 6.4);
    ctx.lineTo(8, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.trim;
    ctx.fillRect(-17, -10, 4.5, 20);
    ctx.fillRect(14, -8, 3.4, 16);
    ctx.fillStyle = '#14141a';
    ctx.beginPath();
    ctx.arc(-2, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (car.shape === 'proto') {
    roundRect(ctx, -17, -9.5, 34, 19, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.trim;
    ctx.fillRect(-17, -9.5, 5, 19);
    ctx.fillStyle = '#14141a';
    ctx.beginPath();
    ctx.ellipse(1, 0, 8, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = car.color;
    ctx.fillRect(-14, -1.4, 9, 2.8);
  } else if (car.shape === 'hatch') {
    roundRect(ctx, -15, -8.5, 30, 17, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#14141a';
    roundRect(ctx, -7, -6, 13, 12, 4);
    ctx.fill();
    ctx.fillStyle = car.trim;
    ctx.fillRect(9, -8.5, 4, 17);
    ctx.fillRect(-15.5, -7, 3, 14);
  } else {
    // gt
    roundRect(ctx, -17, -8.5, 34, 17, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.trim;
    ctx.fillRect(-3, -8.5, 5, 17);
    ctx.fillStyle = '#14141a';
    roundRect(ctx, -8, -5.6, 12, 11.2, 4);
    ctx.fill();
    ctx.fillStyle = car.trim;
    ctx.fillRect(-18.5, -9.5, 3.4, 19);
  }
  // Number roundel.
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath();
  ctx.arc(6, 0, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14141a';
  ctx.font = `bold 7px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.position), 6, 0.4);
  ctx.restore();

  // Name tag.
  ctx.font = `bold 10px ${FONT}`;
  ctx.textAlign = 'center';
  const label = car.player ? 'YOU' : car.name;
  const w = ctx.measureText(label).width + 10;
  ctx.fillStyle = car.player ? 'rgba(255,210,62,0.92)' : 'rgba(10,10,16,0.55)';
  roundRect(ctx, car.x - w / 2, car.y - 30, w, 14, 4);
  ctx.fill();
  ctx.fillStyle = car.player ? '#14141a' : '#f5f5f5';
  ctx.fillText(label, car.x, car.y - 19.5);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,12,20,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const b = race.track.bounds;
  const sx = (w - 18) / (b.maxX - b.minX);
  const sy = (h - 18) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + (w - (b.maxX - b.minX) * s) / 2;
  const oy = y + (h - (b.maxY - b.minY) * s) / 2;
  ctx.beginPath();
  race.track.samples.forEach((p, i) => {
    const px = ox + (p[0] - b.minX) * s;
    const py = oy + (p[1] - b.minY) * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(245,245,245,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Start tick.
  const st = race.track.samples[race.track.startIndex];
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(ox + (st[0] - b.minX) * s - 2, oy + (st[1] - b.minY) * s - 5, 4, 10);
  for (const car of race.cars) {
    const px = ox + (car.x - b.minX) * s;
    const py = oy + (car.y - b.minY) * s;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(px, py, car.player ? 4.6 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (car.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(245,245,245,0.75)';
  ctx.font = `bold 10px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(TRACK_NAME.toUpperCase(), x + 9, y + 14);
}

function drawSpeedometer(ctx, race) {
  const x = VIEW_W - 196;
  const y = VIEW_H - 128;
  panel(ctx, x, y, 178, 110);
  const speed = Math.abs(forwardSpeed(race.player));
  const kmh = Math.round(speed * KMH_PER_UNIT);
  const ratio = Math.min(1, speed / 330);
  const cx = x + 52;
  const cy = y + 62;
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  ctx.strokeStyle = ratio > 0.85 ? '#e63946' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * ratio));
  ctx.stroke();
  ctx.fillStyle = '#f5f5f5';
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(String(kmh), x + 96, y + 52);
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillStyle = 'rgba(245,245,245,0.7)';
  ctx.fillText('km/h', x + 97, y + 70);
  ctx.fillText(race.player.drifting ? 'DRIFT!' : race.player.offTrack ? 'OFF TRACK' : '', x + 97, y + 90);
}

function drawHud(ctx, race) {
  const p = race.player;
  // Lap / time panel.
  panel(ctx, 16, 14, 216, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold 25px ${FONT}`;
  ctx.fillText(`LAP ${Math.min(p.lap + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 44);
  ctx.fillStyle = '#f5f5f5';
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(`TIME  ${formatTime(race.time)}`, 30, 70);
  ctx.fillStyle = 'rgba(245,245,245,0.75)';
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`BEST  ${formatTime(p.bestLap)}`, 30, 92);

  // Position + standings.
  panel(ctx, VIEW_W - 216, 14, 200, 196);
  ctx.fillStyle = '#f5f5f5';
  ctx.font = `bold 25px ${FONT}`;
  ctx.fillText(`POS ${p.position}/8`, VIEW_W - 202, 44);
  ctx.font = `bold 12.5px ${FONT}`;
  (race.standings ?? race.cars).forEach((car, i) => {
    const y = 68 + i * 17;
    ctx.fillStyle = car.color;
    ctx.fillRect(VIEW_W - 202, y - 9, 10, 10);
    ctx.fillStyle = car.player ? '#ffd23e' : 'rgba(245,245,245,0.9)';
    ctx.fillText(`${i + 1}  ${car.name}${car.finished ? '  ✓' : ''}`, VIEW_W - 186, y);
  });

  drawMinimap(ctx, race, 16, VIEW_H - 168, 226, 150);
  drawSpeedometer(ctx, race);

  // Centre message.
  if (race.message) {
    ctx.textAlign = 'center';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillStyle = 'rgba(10,12,20,0.55)';
    const w = ctx.measureText(race.message).width + 56;
    roundRect(ctx, VIEW_W / 2 - w / 2, 118, w, 76, 14);
    ctx.fill();
    ctx.fillStyle = race.message === 'GO!' ? '#51e07a' : '#ffd23e';
    ctx.fillText(race.message, VIEW_W / 2, 168);
  }
  // Off-track hint.
  if (p.offTrack && Math.abs(forwardSpeed(p)) < 40 && race.phase === PHASE.RACING) {
    ctx.textAlign = 'center';
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillStyle = '#f5f5f5';
    ctx.fillText('Off the road — press R to reset to the track', VIEW_W / 2, VIEW_H - 34);
  }
  // Controls reminder, small.
  ctx.textAlign = 'center';
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = 'rgba(245,245,245,0.55)';
  ctx.fillText('WASD / arrows drive · Space handbrake · R reset · P pause · M mute · hold mouse to steer', VIEW_W / 2, VIEW_H - 12);
}

function drawCountdown(ctx, race) {
  const lit = Math.max(0, Math.min(3, 3 - Math.floor(race.countdown / 1.2)));
  ctx.textAlign = 'center';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillStyle = '#f5f5f5';
  ctx.fillText('READY…', VIEW_W / 2, 150);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#e63946' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 56 + i * 56, 196, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.stroke();
  }
}

export function drawFrame(ctx, race, world, fx) {
  const p = race.player;
  const speedRatio = Math.min(1, Math.abs(forwardSpeed(p)) / 330);
  const zoom = 1.12 - speedRatio * 0.22;
  const camX = p.x + p.vx * 0.32;
  const camY = p.y + p.vy * 0.32;
  ctx.fillStyle = '#2c5a2c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  const shakeX = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake * 7 : 0;
  const shakeY = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake * 7 : 0;
  ctx.translate(VIEW_W / 2 + shakeX, VIEW_H / 2 + shakeY);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  ctx.drawImage(world.canvas, -world.offsetX, -world.offsetY);
  // Skid marks.
  ctx.fillStyle = '#17181c';
  for (const s of fx.skids) {
    ctx.globalAlpha = s.a * 0.55;
    ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
  // Dust.
  for (const d of fx.dust) {
    ctx.fillStyle = `rgba(190,170,130,${Math.min(0.4, d.life * 0.5)})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const sorted = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCar(ctx, car);
  ctx.restore();

  // Speed streaks at the frame edges.
  if (speedRatio > 0.72 && race.phase === PHASE.RACING) {
    ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.72) * 0.5})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const y = 60 + i * 66 + ((race.time * 900 + i * 130) % 40);
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(8 + 40 + speedRatio * 50, y);
      ctx.moveTo(VIEW_W - 8, y + 20);
      ctx.lineTo(VIEW_W - 8 - 40 - speedRatio * 50, y + 20);
      ctx.stroke();
    }
  }

  drawHud(ctx, race);
  if (race.phase === PHASE.COUNTDOWN) drawCountdown(ctx, race);
}

export function drawButton(ctx, x, y, w, h, label) {
  ctx.fillStyle = '#ffd23e';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.fillStyle = '#14141a';
  ctx.font = `bold 21px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return { x, y, w, h };
}

function drawTrackMap(ctx, track, x, y, w, h) {
  const b = track.bounds;
  const s = Math.min((w - 30) / (b.maxX - b.minX), (h - 30) / (b.maxY - b.minY));
  const ox = x + (w - (b.maxX - b.minX) * s) / 2;
  const oy = y + (h - (b.maxY - b.minY) * s) / 2;
  const px = (p) => [ox + (p[0] - b.minX) * s, oy + (p[1] - b.minY) * s];
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const [cx, cy] = px(p);
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 13;
  ctx.stroke();
  ctx.strokeStyle = '#33363d';
  ctx.lineWidth = 9;
  ctx.stroke();
  const st = px(track.samples[track.startIndex]);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(st[0] - 3, st[1] - 10, 6, 20);
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillStyle = '#f5f5f5';
  ctx.textAlign = 'left';
  ctx.fillText('START / FINISH', st[0] + 10, st[1] + 4);
  // Corner labels anchored to the circuit's named features.
  const hp = px(track.samples[nearestSampleIndex(track, 1760, 340)]);
  ctx.fillText('HAIRPIN', hp[0] - 26, hp[1] - 14);
  const sp = px(track.samples[nearestSampleIndex(track, 1000, 560)]);
  ctx.fillText('S-CURVES', sp[0] - 30, sp[1] + 26);
  const grid = px(track.samples[nearestSampleIndex(track, 1500, 1500)]);
  ctx.fillText('GRANDSTAND STRAIGHT', grid[0] - 60, grid[1] + 24);
}

export function drawTitle(ctx, race) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#101828');
  grad.addColorStop(1, '#1d2b1d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText(GAME_TITLE, VIEW_W / 2, 84);
  ctx.fillStyle = '#f5f5f5';
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText(`${TRACK_NAME} · ${TOTAL_LAPS} laps · 8 cars · brake early for the hairpin`, VIEW_W / 2, 116);

  panel(ctx, 70, 140, 700, 420);
  drawTrackMap(ctx, race.track, 70, 140, 700, 420);

  panel(ctx, 800, 140, 410, 420);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText('THE FIELD', 826, 176);
  ctx.font = `bold 15px ${FONT}`;
  race.cars.forEach((car, i) => {
    const y = 206 + i * 30;
    ctx.fillStyle = car.color;
    roundRect(ctx, 826, y - 13, 26, 15, 4);
    ctx.fill();
    ctx.fillStyle = car.player ? '#ffd23e' : '#f5f5f5';
    ctx.fillText(car.player ? 'YOU — GT' : `${car.name} — ${car.shape.toUpperCase()}`, 864, y);
  });
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText('HOW TO DRIVE', 826, 466);
  ctx.fillStyle = '#f5f5f5';
  ctx.font = `14.5px ${FONT}`;
  const lines = [
    'WASD / arrows — steer, accelerate, brake',
    'Space — handbrake (drift the hairpin)',
    'R — reset to the track · P — pause · M — mute',
    'Mouse — hold on the track to steer + go',
    'Grass is slow. Kerbs are fast. Walls are tyres.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 826, 494 + i * 23));

  return drawButton(ctx, VIEW_W / 2 - 150, 596, 300, 56, 'START RACE');
}

export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(8,10,16,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 92, 660, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText(`FINISH — P${race.player.position}`, VIEW_W / 2, 152);
  ctx.fillStyle = '#f5f5f5';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`${TRACK_NAME} · ${TOTAL_LAPS} laps · your best lap ${formatTime(race.player.bestLap)}`, VIEW_W / 2, 180);

  const rows = raceResults(race);
  ctx.font = `bold 16px ${FONT}`;
  ctx.textAlign = 'left';
  const x0 = VIEW_W / 2 - 290;
  ctx.fillStyle = 'rgba(245,245,245,0.65)';
  ctx.fillText('POS', x0, 222);
  ctx.fillText('DRIVER', x0 + 70, 222);
  ctx.fillText('TIME', x0 + 330, 222);
  ctx.fillText('BEST LAP', x0 + 470, 222);
  rows.forEach((r, i) => {
    const y = 254 + i * 34;
    if (r.player) {
      ctx.fillStyle = 'rgba(255,210,62,0.16)';
      roundRect(ctx, x0 - 12, y - 22, 604, 30, 6);
      ctx.fill();
    }
    ctx.fillStyle = r.player ? '#ffd23e' : '#f5f5f5';
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(String(r.position), x0, y);
    ctx.fillText(r.name, x0 + 70, y);
    ctx.fillText(r.finished ? formatTime(r.finishTime) : `lap ${r.lap}`, x0 + 330, y);
    ctx.fillText(formatTime(r.bestLap), x0 + 470, y);
  });
  return drawButton(ctx, VIEW_W / 2 - 150, 580, 300, 54, 'RACE AGAIN');
}
