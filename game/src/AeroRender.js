// AEROLITH — Sky Courier: everything the eye sees.
// Four sky stages, four parallax island layers, godrays, a ribbon trail, rain,
// lightning, and a HUD built to read in one still frame. All art is drawn in
// code; no image, font or sound file is loaded.
// Performance: static gradients live in AeroSprites (baked once, blitted with
// drawImage); the trail is a fixed ring buffer, never allocated per frame;
// the draw never rolls dice, so a staged frame is reproducible.
import { BEACONS, GLIDER_X, SEA_Y, VIEW, stageFor } from './AeroConfig.js';
import { BANDS, bandForY, headingFor } from './AeroBands.js';
import { driftActive } from './AeroPhysics.js';
import { medalFor } from './AeroWorld.js';
import {
  chargeGlow,
  highCloud,
  seaStrip,
  skyStrip,
  starFieldTile,
  stormCloud,
  sunGlow,
} from './AeroSprites.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const PARALLAX = [0.14, 0.3, 0.55, 0.82];
const SKY_TOP = 56;

// The ribbon trail: a fixed ring of 90 point slots, reused forever. No object
// is allocated per frame; aging happens in updateTrail, never inside a draw.
const TRAIL_MAX = 90;
const trailSlots = [];
for (let i = 0; i < TRAIL_MAX; i += 1) {
  trailSlots.push({ wx: 0, y: 0, age: 0, boost: false });
}
let trailHead = 0;
let trailCount = 0;

export function resetTrail() {
  trailHead = 0;
  trailCount = 0;
}

export function recordTrailPoint(worldX, y, boosting) {
  const slot = trailSlots[trailHead];
  slot.wx = worldX;
  slot.y = y;
  slot.age = 0;
  slot.boost = boosting;
  trailHead = (trailHead + 1) % TRAIL_MAX;
  if (trailCount < TRAIL_MAX) trailCount += 1;
}

// Age the trail one step. Called from the game loop before drawing, so a draw
// never mutates state.
export function updateTrail(dt) {
  for (let i = 0; i < trailCount; i += 1) {
    const slot = trailSlots[(trailHead - trailCount + i + TRAIL_MAX) % TRAIL_MAX];
    slot.age += dt;
  }
  while (trailCount > 0) {
    const oldest = trailSlots[(trailHead - trailCount + TRAIL_MAX) % TRAIL_MAX];
    if (oldest.age <= 1.6) break;
    trailCount -= 1;
  }
}

function pushTrail(x, y, boosting) {
  recordTrailPoint(x, y, boosting);
}

// Deterministic shake: a sum of sines keyed on world time, so the same frame
// staged twice shakes the same way. drawScene never calls Math.random.
function shakeOffset(t) {
  const s = Math.sin(t * 47.3) * 0.5 + Math.sin(t * 31.7 + 1.3) * 0.5;
  const c = Math.cos(t * 39.1) * 0.5 + Math.cos(t * 53.9 + 2.1) * 0.5;
  return [s, c];
}

export function drawScene(ctx, world, glider, screen, best) {
  const stage = stageFor(world.distance);
  const t = world.time;
  ctx.save();
  if (world.shake > 0) {
    const [sx, sy] = shakeOffset(t);
    ctx.translate(sx * world.shake * 14, sy * world.shake * 14);
  }
  drawSky(ctx, stage, t);
  drawSunAndRays(ctx, stage, t);
  drawIslands(ctx, world, stage, 0);
  drawIslands(ctx, world, stage, 1);
  drawClouds(ctx, world);
  drawThermals(ctx, world);
  drawIslands(ctx, world, stage, 2);
  // No beacons behind the title: the first ring sits dead centre there and
  // the tower column runs through the letters.
  if (screen !== SCREEN_TITLE) drawBeacons(ctx, world, glider);
  drawStorms(ctx, world, t);
  drawCrows(ctx, world, t);
  drawFlocks(ctx, world, t);
  drawIslands(ctx, world, stage, 3);
  drawSea(ctx, stage, t);
  if (screen === SCREEN_PLAY || screen === SCREEN_OVER || screen === SCREEN_COMPLETE) {
    pushTrail(world.distance, glider.y, world.combo >= 3);
  }
  drawTrail(ctx, world);
  drawGlider(ctx, glider, world, t);
  drawRain(ctx, world, stage);
  drawGustStreaks(ctx, world);
  drawBolts(ctx, world);
  if (world.flash > 0) {
    ctx.globalAlpha = world.flash * 0.45;
    ctx.fillStyle = '#e6eeff';
    ctx.fillRect(-20, -20, VIEW.width + 40, VIEW.height + 40);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawHud(ctx, world, glider, screen);
  if (screen !== SCREEN_TITLE) drawAltitudeTape(ctx, world, glider);
  drawFloaters(ctx, world);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, best);
  if (screen === SCREEN_OVER) drawOver(ctx, world, best);
  if (screen === SCREEN_COMPLETE) drawComplete(ctx, world, best);
  if (glider.stalled && screen === SCREEN_PLAY) drawStallWarning(ctx, t);
  if (world.gust && screen === SCREEN_PLAY) drawGustIndicator(ctx, world);
}

function drawSky(ctx, stage, t) {
  ctx.drawImage(skyStrip(stage), 0, 0, VIEW.width, VIEW.height);
  const tile = starFieldTile();
  const off = (t * 4) % 1400;
  ctx.drawImage(tile, off - 1400, 0);
  ctx.drawImage(tile, off, 0);
}

function drawSunAndRays(ctx, stage, t) {
  const sx = 1020;
  const sy = 128;
  ctx.drawImage(sunGlow(stage), sx - 230, sy - 230);
  ctx.fillStyle = stage.sun;
  ctx.beginPath();
  ctx.arc(sx, sy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.5 + Math.sin(t * 0.07) * 0.03);
  ctx.fillStyle = 'rgba(255, 244, 214, 0.055)';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-120 - i * 50, 560);
    ctx.lineTo(-50 - i * 50, 560);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawIslands(ctx, world, stage, layer) {
  const factor = PARALLAX[layer];
  const shade = layer < 2 ? stage.islandFar : stage.islandNear;
  for (const island of world.islands) {
    if (island.layer !== layer) continue;
    const x = island.x - world.distance * factor;
    if (x < -420 || x > VIEW.width + 420) continue;
    const y = island.y + layer * 12;
    ctx.fillStyle = shade;
    ctx.globalAlpha = layer === 0 ? 0.55 : layer === 1 ? 0.75 : 1;
    ctx.beginPath();
    ctx.ellipse(x, y, island.w / 2, island.h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - island.w * 0.28, y + island.h * 0.22, island.w * 0.3, island.h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + island.w * 0.3, y + island.h * 0.2, island.w * 0.26, island.h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    if (layer >= 2) {
      ctx.fillStyle = stage.cloud;
      ctx.beginPath();
      ctx.ellipse(x, y - island.h * 0.42, island.w * 0.42, island.h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// High drifting clouds fill the middle third the islands never reach.
function drawClouds(ctx, world) {
  const sprite = highCloud();
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (const cloud of world.clouds) {
    if (cloud.x < -320 || cloud.x > VIEW.width + 320) continue;
    ctx.drawImage(sprite, cloud.x, cloud.y, cloud.w, cloud.w * 0.35);
  }
  ctx.restore();
}

function drawThermals(ctx, world) {
  for (const thermal of world.thermals) {
    const x = thermal.x - world.distance;
    if (x < -80 || x > VIEW.width + 80) continue;
    const shimmer = Math.sin(world.time * 3 + thermal.seed * 9) * 6;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(255, 250, 220, 0.22)';
    ctx.lineWidth = 1.5;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 34 + shimmer, SEA_Y);
      ctx.quadraticCurveTo(x + i * 34 - shimmer, 420, x + i * 34 + shimmer * 0.5, 130);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 250, 220, 0.55)';
    for (let i = 0; i < 5; i += 1) {
      const yy = 180 + ((world.time * 90 + i * 110 + thermal.seed * 300) % 440);
      ctx.beginPath();
      ctx.arc(x + Math.sin(yy * 0.02 + i) * 18, yy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawBeacons(ctx, world, glider) {
  for (const beacon of world.beacons) {
    const x = beacon.x - world.distance;
    if (x < -160 || x > VIEW.width + 160) continue;
    const baseY = SEA_Y - 6;
    ctx.save();
    // Tower on its cloud island.
    ctx.fillStyle = '#2c2f4d';
    ctx.beginPath();
    ctx.ellipse(x, baseY + 6, 96, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#565e96';
    ctx.fillRect(x - 13, beacon.centre + 40, 26, baseY - beacon.centre - 34);
    ctx.fillStyle = '#6b74ad';
    ctx.fillRect(x - 20, beacon.centre + 34, 40, 10);
    // Beacon lamp.
    const pulse = 0.6 + Math.sin(world.time * 4 + beacon.x * 0.01) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = beacon.hit ? '#7dffa8' : '#ffd678';
    ctx.beginPath();
    ctx.arc(x, beacon.centre + 28, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#ffd678';
    ctx.beginPath();
    ctx.arc(x, beacon.centre + 28, 18 + pulse * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Delivery ring.
    ctx.strokeStyle = beacon.hit ? 'rgba(125, 255, 168, 0.9)' : 'rgba(255, 226, 150, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, beacon.centre, BEACONS.ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    // The altitude band itself: two dashed guide lines at centre±58, green
    // while the glider is inside the band, amber while it is outside. The
    // band is vertical — the lines show the rule the old dashed circle hid.
    const inBand = Math.abs(glider.y - beacon.centre) <= BEACONS.bandHalf;
    ctx.strokeStyle = inBand ? 'rgba(125, 255, 168, 0.9)' : 'rgba(255, 190, 90, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    for (const edge of [-BEACONS.bandHalf, BEACONS.bandHalf]) {
      const y = beacon.centre + edge;
      ctx.beginPath();
      ctx.moveTo(x - 150, y);
      ctx.lineTo(x + 150, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 150, y - 6);
      ctx.lineTo(x - 150, y + 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 150, y - 6);
      ctx.lineTo(x + 150, y + 6);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Parcel waiting at the ring.
    if (!beacon.hit) {
      ctx.fillStyle = '#c98f4e';
      ctx.fillRect(x - 11, beacon.centre - 9, 22, 18);
      ctx.strokeStyle = '#7a5220';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 11, beacon.centre - 9, 22, 18);
      ctx.beginPath();
      ctx.moveTo(x, beacon.centre - 9);
      ctx.lineTo(x, beacon.centre + 9);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawStorms(ctx, world, t) {
  const sprite = stormCloud();
  const glow = chargeGlow();
  for (const storm of world.storms) {
    const x = storm.x - world.distance;
    if (x < -420 || x > VIEW.width + 420) continue;
    const wobble = Math.sin(t * 1.3 + storm.seed * 12) * 4;
    ctx.drawImage(sprite, x - 260 + wobble, storm.y - 20);
    // Charged heart of the cloud, glowing softly before a strike.
    const charge = 0.5 + Math.sin(t * 2.4 + storm.seed * 20) * 0.5;
    const size = 2 * (52 + charge * 18);
    ctx.globalAlpha = 0.5 + charge * 0.4;
    ctx.drawImage(glow, x - size / 2, storm.y + 62 - size / 2, size, size);
    ctx.globalAlpha = 1;
  }
}

function strokeBoltPath(ctx, bolt) {
  ctx.beginPath();
  ctx.moveTo(bolt.x + bolt.pts[0].x, bolt.y + bolt.pts[0].y);
  for (let i = 1; i < bolt.pts.length; i += 1) {
    ctx.lineTo(bolt.x + bolt.pts[i].x, bolt.y + bolt.pts[i].y);
  }
  for (const branch of bolt.branches) {
    ctx.moveTo(bolt.x + branch[0].x, bolt.y + branch[0].y);
    for (let i = 1; i < branch.length; i += 1) {
      ctx.lineTo(bolt.x + branch[i].x, bolt.y + branch[i].y);
    }
  }
  ctx.stroke();
}

// A bolt is drawn from the path rolled at spawn: one thick branched channel,
// a wide soft glow pass under a bright core.
function drawBolts(ctx, world) {
  for (const bolt of world.bolts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, bolt.life * 4));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(180, 200, 255, 0.35)';
    ctx.lineWidth = 10;
    strokeBoltPath(ctx, bolt);
    ctx.strokeStyle = '#dce8ff';
    ctx.lineWidth = 3.5;
    strokeBoltPath(ctx, bolt);
    ctx.restore();
  }
}

function drawCrows(ctx, world, t) {
  for (const crow of world.crows) {
    const x = crow.x - world.distance;
    if (x < -60 || x > VIEW.width + 60) continue;
    const y = crow.y + Math.sin(t * 2.2 + crow.phase) * crow.amp;
    const flap = Math.sin(t * 10 + crow.phase) * 0.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.35, 1.35);
    ctx.fillStyle = '#14141f';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(-16, -14 - flap * 10, -26, -6 - flap * 8);
    ctx.quadraticCurveTo(-14, -2, -4, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.quadraticCurveTo(-16, 12 + flap * 10, -26, 6 + flap * 8);
    ctx.quadraticCurveTo(-14, 2, -4, -2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -2);
    ctx.lineTo(24, 0);
    ctx.lineTo(14, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// Distant bird flocks: five chevrons in a V, drifting slowly across the sky.
function drawFlocks(ctx, world, t) {
  ctx.save();
  ctx.strokeStyle = 'rgba(20, 20, 31, 0.8)';
  ctx.lineWidth = 2;
  for (const flock of world.flocks) {
    const flap = Math.sin(t * 8 + flock.phase) * 3;
    for (let i = 0; i < 5; i += 1) {
      const bx = flock.x + (i - 2) * 22;
      const by = flock.y + Math.abs(i - 2) * 12;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by + flap * 0.3);
      ctx.lineTo(bx, by - 4);
      ctx.lineTo(bx + 7, by + flap * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSea(ctx, stage, t) {
  ctx.drawImage(seaStrip(stage), 0, SEA_Y - 6, VIEW.width, VIEW.height - SEA_Y + 42);
  ctx.fillStyle = stage.cloud;
  for (let i = 0; i < 10; i += 1) {
    const x = ((i * 197 - t * 26) % 1500 + 1500) % 1500 - 110;
    const y = SEA_Y + 14 + (i % 3) * 16;
    ctx.beginPath();
    ctx.ellipse(x, y, 120, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrail(ctx, world) {
  if (trailCount < 2) return;
  for (let i = 1; i < trailCount; i += 1) {
    const a = trailSlots[(trailHead - trailCount + i - 1 + TRAIL_MAX) % TRAIL_MAX];
    const b = trailSlots[(trailHead - trailCount + i + TRAIL_MAX) % TRAIL_MAX];
    const fade = 1 - b.age / 1.6;
    if (fade <= 0) continue;
    ctx.globalAlpha = fade * (b.boost ? 0.95 : 0.75);
    ctx.strokeStyle = b.boost ? '#ffd678' : '#fff4d6';
    ctx.lineWidth = 2 + fade * 7;
    ctx.beginPath();
    ctx.moveTo(GLIDER_X - (world.distance - a.wx), a.y);
    ctx.lineTo(GLIDER_X - (world.distance - b.wx), b.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawGlider(ctx, glider, world, t) {
  const boosting = world.combo >= 3;
  const tilt = driftActive(glider) ? 0.5 : 0;
  const stretch = glider.squash > 0 ? 1 + glider.squash * 0.16 : 1;
  const blink = glider.invulnerable > 0 && Math.floor(t * 12) % 2 === 0;
  ctx.save();
  ctx.translate(GLIDER_X, glider.y);
  ctx.rotate(glider.pitch * 0.7 + tilt);
  ctx.scale(1.45 * stretch, 1.45 / Math.sqrt(stretch));
  if (blink) ctx.globalAlpha = 0.35;
  // Main wing, swept back, tilted hard while drifting.
  ctx.fillStyle = boosting ? '#ffd678' : '#f4ede0';
  ctx.beginPath();
  ctx.moveTo(6, -2);
  ctx.quadraticCurveTo(-6, -26 - tilt * 22, -34, -20 - tilt * 26);
  ctx.quadraticCurveTo(-16, -8, 2, 2);
  ctx.closePath();
  ctx.fill();
  // Lower wing.
  ctx.fillStyle = '#d9cdb4';
  ctx.beginPath();
  ctx.moveTo(4, 4);
  ctx.quadraticCurveTo(-10, 18, -30, 12);
  ctx.quadraticCurveTo(-14, 6, 2, 6);
  ctx.closePath();
  ctx.fill();
  // Fuselage.
  ctx.fillStyle = '#e8543f';
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f7f2e6';
  ctx.beginPath();
  ctx.ellipse(6, -2, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cockpit glow.
  ctx.fillStyle = '#bfe8ff';
  ctx.beginPath();
  ctx.arc(14, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.fillStyle = '#c7432f';
  ctx.beginPath();
  ctx.moveTo(-26, -2);
  ctx.lineTo(-38, -12);
  ctx.lineTo(-34, 0);
  ctx.closePath();
  ctx.fill();
  // Parcel slung under the fuselage.
  ctx.fillStyle = '#c98f4e';
  ctx.fillRect(-8, 8, 16, 12);
  ctx.strokeStyle = '#7a5220';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-8, 8, 16, 12);
  ctx.restore();
}

function drawRain(ctx, world, stage) {
  if (stage.rain <= 0) return;
  const count = Math.floor(world.rain.length * stage.rain);
  ctx.strokeStyle = 'rgba(190, 205, 235, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    const drop = world.rain[i];
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - 4, drop.y + 14);
  }
  ctx.stroke();
}

// Fast diagonal streaks while a gust blows: the wind you can see.
function drawGustStreaks(ctx, world) {
  if (!world.gust) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 250, 220, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const streak of world.gustStreaks) {
    ctx.moveTo(streak.x, streak.y);
    ctx.lineTo(streak.x - 26, streak.y - world.gust.dir * 18);
  }
  ctx.stroke();
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 16, 34, 0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(ctx, world, glider, screen) {
  const band = bandForY(glider.y);
  ctx.save();
  ctx.textBaseline = 'middle';
  panel(ctx, 16, 14, 300, 64);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(world.score).padStart(5, '0'), 32, 40);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 246, 224, 0.75)';
  ctx.fillText('SCORE', 32, 62);
  ctx.fillStyle = world.combo >= 3 ? '#ffd678' : '#fff6e0';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`COMBO x${world.combo}`, 640, 40);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 246, 224, 0.75)';
  ctx.fillText(world.bestCombo > 1 ? `BEST x${world.bestCombo}` : 'DELIVER IN THE RING', 640, 62);

  ctx.textAlign = 'right';
  for (let i = 0; i < 3; i += 1) {
    const hx = 1232 - i * 34;
    ctx.fillStyle = i < world.hearts ? '#ff5d6c' : 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.moveTo(hx, 52);
    ctx.bezierCurveTo(hx - 11, 40, hx - 24, 50, hx, 64);
    ctx.bezierCurveTo(hx + 24, 50, hx + 11, 40, hx, 52);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 246, 224, 0.85)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`BEACONS ${world.delivered}/8`, 1248, 92);
  if (world.shield) {
    ctx.fillStyle = '#ffd678';
    ctx.fillText('SHIELD READY', 1248, 116);
  }

  panel(ctx, 16, 648, 440, 56);
  ctx.textAlign = 'left';
  const cells = [
    [`${Math.round(glider.speed * 0.9)} KT`, 'SPEED', 32],
    [`${Math.max(0, Math.round((SEA_Y - glider.y) / 10)) * 10} FT`, 'ALTITUDE', 150],
    [`${Math.floor(world.distance / 100) * 100} M`, 'DISTANCE', 268],
    [`${String(headingFor(glider)).padStart(3, '0')}°`, 'HEADING', 386],
  ];
  for (const [value, label, x] of cells) {
    ctx.fillStyle = '#fff6e0';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(value, x, 668);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 246, 224, 0.75)';
    ctx.fillText(label, x, 690);
  }

  panel(ctx, 934, 648, 330, 56);
  ctx.textAlign = 'right';
  ctx.fillStyle = driftActive(glider) ? '#ffd678' : '#fff6e0';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(
    driftActive(glider) ? 'DRIFT!' : glider.driftCooldown > 0 ? `DRIFT ${glider.driftCooldown.toFixed(1)}s` : 'DRIFT READY',
    1248,
    668,
  );
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = band.color;
  ctx.fillText(`BAND ${band.name} · ${band.desc}`, 1248, 690);
  ctx.restore();
}

// The altitude tape: the three bands as coloured zones on the left edge, the
// glider's marker, and amber dots for the beacons still ahead. The trade-off,
// readable in one still frame.
function drawAltitudeTape(ctx, world, glider) {
  const x = 10;
  const top = 120;
  const bottom = 600;
  const mapY = (y) => top + ((y - SKY_TOP) / (SEA_Y - SKY_TOP)) * (bottom - top);
  ctx.save();
  ctx.fillStyle = 'rgba(255, 246, 224, 0.9)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SKY ${stageFor(world.distance).name}`, x, top - 8);
  for (const band of BANDS) {
    ctx.fillStyle = band.color;
    ctx.globalAlpha = 0.16;
    ctx.fillRect(x, mapY(band.top), 18, mapY(band.bottom) - mapY(band.top));
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, top, 18, bottom - top);
  ctx.fillStyle = 'rgba(255, 246, 224, 0.9)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (const band of BANDS) {
    const mid = (mapY(band.top) + mapY(band.bottom)) / 2;
    ctx.fillText(band.id, x + 24, mid + 3);
  }
  ctx.fillStyle = '#ffd678';
  for (const beacon of world.beacons) {
    if (beacon.passed) continue;
    ctx.beginPath();
    ctx.arc(x + 9, mapY(beacon.centre), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const gy = mapY(glider.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x + 18, gy);
  ctx.lineTo(x + 30, gy - 6);
  ctx.lineTo(x + 30, gy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFloaters(ctx, world) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '700 20px system-ui, sans-serif';
  for (const floater of world.floaters) {
    if (floater.life <= 0) continue;
    ctx.globalAlpha = Math.min(1, floater.life);
    ctx.fillStyle = '#ffd678';
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.restore();
}

function drawTitle(ctx, world, best) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 32, 0.52)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd678';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('A WIND-POWERED COURIER RUN', 640, 168);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '800 92px system-ui, sans-serif';
  ctx.fillText('AEROLITH', 640, 252);
  ctx.fillStyle = 'rgba(255, 246, 224, 0.9)';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('— Sky Courier —', 640, 300);
  ctx.font = '400 19px system-ui, sans-serif';
  ctx.fillText('Trade height for speed. Ride the thermals. Thread the storm.', 640, 348);
  ctx.fillText('Deliver every parcel through the beacon rings.', 640, 378);
  panel(ctx, 370, 420, 540, 108);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('W / S or MOUSE — pitch   ·   SHIFT — wing-tilt drift', 640, 452);
  ctx.fillText('Deliver in the ring to build combo  ·  Storms cost a heart', 640, 484);
  ctx.fillStyle = '#ffd678';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', 640, 566);
  if (best > 0) {
    ctx.fillStyle = 'rgba(255, 246, 224, 0.85)';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(`BEST SCORE ${best}`, 640, 610);
  }
  ctx.restore();
}

function drawOver(ctx, world, best) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 32, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5d6c';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('LOST IN THE STORM', 640, 280);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(`Score ${world.score}   ·   Deliveries ${world.delivered}/8   ·   Best combo x${world.bestCombo}`, 640, 336);
  if (world.score >= best && world.score > 0) {
    ctx.fillStyle = '#ffd678';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('NEW BEST SCORE!', 640, 380);
  }
  ctx.fillStyle = 'rgba(255, 246, 224, 0.9)';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Press R to fly again', 640, 440);
  ctx.restore();
}

function drawComplete(ctx, world, best) {
  const medal = medalFor(world);
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 32, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7dffa8';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('ROUTE COMPLETE!', 640, 250);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(
    world.delivered >= 8
      ? `All 8 parcels delivered   ·   Score ${world.score}   ·   Best combo x${world.bestCombo}`
      : `${world.delivered} of 8 parcels delivered   ·   Score ${world.score}   ·   Best combo x${world.bestCombo}`,
    640,
    306,
  );
  if (medal) {
    ctx.fillStyle = medal === 'GOLD' ? '#ffd678' : medal === 'SILVER' ? '#dfe6f2' : '#e0a06a';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(`${medal} MEDAL`, 640, 362);
  }
  if (world.score >= best && world.score > 0) {
    ctx.fillStyle = '#ffd678';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('NEW BEST SCORE!', 640, 406);
  }
  ctx.fillStyle = 'rgba(255, 246, 224, 0.9)';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Press R to fly the route again', 640, 470);
  ctx.restore();
}

function drawStallWarning(ctx, t) {
  if (Math.floor(t * 3) % 2 === 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5d6c';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('STALL — DIVE TO REGAIN SPEED', 640, 120);
  ctx.restore();
}

function drawGustIndicator(ctx, world) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd678';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText(world.gust.dir < 0 ? 'GUST ↑ RIDE IT' : 'GUST ↓ HOLD ON', 640, 86);
  ctx.restore();
}
