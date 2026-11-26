// AEROLITH — Sky Courier: the altitude bands.
// Altitude is the game's strategic axis: every band pays differently, so the
// pilot is always choosing WHERE to fly, not just how to steer.
//   HIGH — JET STREAM: +30% speed from the tailwind, but climbing there costs
//          1.6x speed and the storm anvils live up here, striking more often.
//   MID  — CRUISE: steady air, no bonus, no penalty. The safe, slow way home.
//   LOW  — THERMAL BELT: thermals lift 1.6x, but the crows hunt down here and
//          the cloud sea bites at the bottom.
import { SEA_Y, SKY_TOP } from './AeroConfig.js';

export const BANDS = [
  {
    id: 'HIGH',
    name: 'JET STREAM',
    top: SKY_TOP,
    bottom: 220,
    color: '#ffd678',
    tailwind: 1.3,
    climbCost: 1.15,
    thermalLift: 90,
    desc: '+30% SPEED · STORM AIR',
  },
  {
    id: 'MID',
    name: 'CRUISE',
    top: 220,
    bottom: 480,
    color: '#7dffa8',
    tailwind: 1.0,
    climbCost: 1.0,
    thermalLift: 150,
    desc: 'STEADY AIR',
  },
  {
    id: 'LOW',
    name: 'THERMAL BELT',
    top: 480,
    bottom: SEA_Y,
    color: '#ffb36b',
    tailwind: 1.0,
    climbCost: 1.0,
    thermalLift: 240,
    desc: 'LIFT x1.6 · CROW AIR',
  },
];

export function bandForY(y) {
  for (const band of BANDS) {
    if (y < band.bottom) return band;
  }
  return BANDS[BANDS.length - 1];
}

export function altitudeFeet(y) {
  return Math.max(0, Math.round((SEA_Y - y) / 10)) * 10;
}

// Heading of the velocity vector: 090 is due east, 000 is straight up.
// Climbing bends the heading north of east, diving bends it south, so the
// instrument reads live instead of sitting on one number.
export function headingFor(glider) {
  const vx = Math.max(1, glider.speed);
  const vy =
    Math.sin(glider.pitch) * glider.speed -
    (glider.inThermal ? glider.thermalLift || 0 : 0);
  const up = -vy;
  const deg = 90 - (Math.atan2(up, vx) * 180) / Math.PI;
  return Math.max(0, Math.min(180, Math.round(deg)));
}
