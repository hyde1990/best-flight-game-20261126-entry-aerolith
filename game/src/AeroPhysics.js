// AEROLITH — Sky Courier: the glider's flight model.
// Height and speed are one resource: diving spends height for speed, climbing
// spends speed for height. Drop below stall speed and the glider sinks.
// The altitude band shapes the trade: the high jet stream is fast but
// climbing there costs 1.15x speed, the low thermal belt lifts hardest, and
// climbing recharges the drift twice as fast — height spent becomes drift.
import { FLIGHT, SKY_TOP, SEA_Y, DRIFT_TIME, DRIFT_COOLDOWN } from './AeroConfig.js';
import { bandForY } from './AeroBands.js';

export function makeGlider() {
  return {
    y: 340,
    pitch: 0,
    speed: FLIGHT.speedCruise,
    driftLeft: 0,
    driftCooldown: 0,
    invulnerable: 0,
    squash: 0,
    stalled: false,
    inThermal: false,
    thermalLift: 0,
    gustPush: 0,
    bandId: 'MID',
    tailwind: 1,
  };
}

// Steer the glider one fixed step (dt in seconds). `pitchInput` is continuous
// in [-1, 1]: -1 full climb, 0 level, 1 full dive. `driftHeld` requests the
// wing-tilt drift. The glider is mutated.
export function stepGlider(glider, pitchInput, driftHeld, dt) {
  const band = bandForY(glider.y);
  glider.bandId = band.id;
  glider.tailwind = band.tailwind;

  const target = pitchInput * FLIGHT.maxPitch;
  const rate = FLIGHT.pitchRate * dt;
  glider.pitch += Math.max(-rate, Math.min(rate, target - glider.pitch));

  if (driftHeld && glider.driftCooldown <= 0 && glider.driftLeft <= 0) {
    glider.driftLeft = DRIFT_TIME;
    glider.driftCooldown = DRIFT_COOLDOWN;
  }
  if (glider.driftLeft > 0) glider.driftLeft -= dt;
  if (glider.driftCooldown > 0) {
    glider.driftCooldown -= dt;
    if (glider.pitch < 0) glider.driftCooldown -= dt;
  }
  if (glider.invulnerable > 0) glider.invulnerable -= dt;
  if (glider.squash > 0) glider.squash -= dt * 2.2;

  // Climbing bleeds speed (more in the jet stream); diving builds it; drag
  // always pulls toward cruise.
  const vertical = Math.sin(glider.pitch);
  if (vertical < 0) glider.speed += vertical * 95 * band.climbCost * dt;
  else glider.speed += vertical * 160 * dt;
  glider.speed += (FLIGHT.speedCruise - glider.speed) * 0.35 * dt;
  if (glider.driftLeft > 0) glider.speed += 300 * dt;
  glider.speed = Math.max(FLIGHT.speedMin, Math.min(FLIGHT.speedMax, glider.speed));

  glider.stalled = glider.speed < FLIGHT.stallSpeed;
  let vy = vertical * glider.speed + (glider.gustPush || 0);
  if (glider.stalled) vy = Math.max(vy, 90);
  if (glider.inThermal) vy -= glider.thermalLift || 150;
  glider.y += vy * dt;

  if (glider.y < SKY_TOP) {
    glider.y = SKY_TOP;
    if (glider.pitch < 0) glider.pitch = 0;
  }
  if (glider.y > SEA_Y) glider.y = SEA_Y;
}

// How fast the world scrolls past the glider this step: airspeed times the
// band's tailwind, so the jet stream really is faster ground.
export function scrollSpeed(glider) {
  return glider.speed * glider.tailwind;
}

export function driftActive(glider) {
  return glider.driftLeft > 0;
}
