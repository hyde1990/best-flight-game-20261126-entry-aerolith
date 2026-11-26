// AEROLITH — Sky Courier: the staged scenes behind ?shot=start|play|storm|end.
// Each scene plays the real rules forward from a fresh world for a fixed time,
// steered by a simple autopilot (aim for the next beacon ring, slip around
// storm cells, ride a thermal when slow), so the frame is what real play
// looks like and the same seed always gives the same frame.
import { FLIGHT, GLIDER_X, SEA_Y, SKY_TOP } from './AeroConfig.js';
import { stepGlider } from './AeroPhysics.js';
import { EVENT_COMPLETE, EVENT_OVER, stepWorld } from './AeroWorld.js';
import {
  SCREEN_COMPLETE,
  SCREEN_OVER,
  SCREEN_PLAY,
  SCREEN_TITLE,
  recordTrailPoint,
} from './AeroRender.js';

const STEP = 1 / 60;
const START_SECONDS = 3.5;
const PLAY_SECONDS = 45;
const END_LIMIT_SECONDS = 600;

function nextBeacon(world) {
  for (const beacon of world.beacons) {
    if (!beacon.passed) return beacon;
  }
  return null;
}

function stormNear(world, glider, ahead) {
  for (const storm of world.storms) {
    const sx = storm.x - world.distance;
    // Include cells already overlapping the nose: avoidance must persist
    // until the storm is fully past, not stop the moment it reaches us.
    if (sx > GLIDER_X - 150 && sx < GLIDER_X + ahead) return storm;
  }
  return null;
}

function crowNear(world, glider, ahead) {
  for (const crow of world.crows) {
    const cx = crow.x - world.distance;
    if (cx > GLIDER_X && cx < GLIDER_X + ahead) return crow;
  }
  return null;
}

function thermalAhead(world, ahead) {
  for (const thermal of world.thermals) {
    const tx = thermal.x - world.distance;
    if (tx > GLIDER_X && tx < GLIDER_X + ahead) return thermal;
  }
  return null;
}

// Steer one fixed step. Returns { pitch, drift } for the physics step.
// Between beacons the autopilot rides the high jet stream for its tailwind —
// but only when fast enough to afford the climb, and never into a storm.
// Near a beacon it dives back to the ring's band.
function autopilot(world, glider) {
  let target = 360;
  const beacon = nextBeacon(world);
  const beaconAhead = beacon ? beacon.x - world.distance - GLIDER_X : Infinity;
  if (beacon) {
    const ahead = beaconAhead;
    // Far from the next ring: ride the jet stream when fast enough to
    // afford the climb; when slow, dive first and bank the speed. The dive
    // back to the ring starts 900 px out — a 350 px descent needs the time.
    if (ahead > 900 && !stormNear(world, glider, 900)) {
      target = glider.speed > 240 ? 195 : 420;
    } else {
      target = beacon.centre;
    }
  }
  if (glider.speed < 165) {
    const thermal = thermalAhead(world, 500);
    if (thermal) target = 360;
  }
  let drift = false;
  // Storms are wide (180 px of danger at the core) and the glider climbs
  // slowly, so the dodge starts 1200 px out — about a full screen of
  // human sees the cell coming. Near a ring, the storm only matters if it
  // blocks the ring line: a storm off the delivery line is flown past, not
  // dodged, so the dodge never hijacks an approach it does not threaten.
  const storm = stormNear(world, glider, 1200);
  if (storm) {
    const top = storm.y + 20;
    const bottom = storm.y + 210;
    const line = beacon && beaconAhead < 900 ? beacon.centre : target;
    if (line > top - 60 && line < bottom + 60) {
      // The dodge clears the storm's core, not its ragged visual edge: the
      // core starts 40 px inside the drawn top and ends 30 px inside the
      // drawn bottom, so 60 px of visual clearance is 100 px from a hit.
      const above = top - 60;
      const below = bottom + 60;
      const aboveOk = above > SKY_TOP + 20;
      const belowOk = below < SEA_Y - 40;
      // Pick the escape side nearest the ring when one is close: dodging
      // away from the delivery line is what strands the glider high, and
      // the ring is judged the instant it crosses the nose. A gust assists
      // a dodge in its own direction and fights the other way, so it
      // counts as 120 px against the side it opposes.
      const ref = beacon && beaconAhead < 900 ? beacon.centre : glider.y;
      const aboveScore = Math.abs(ref - above) + (world.gust && world.gust.dir > 0 ? 120 : 0);
      const belowScore = Math.abs(ref - below) + (world.gust && world.gust.dir < 0 ? 120 : 0);
      if (aboveOk && (!belowOk || aboveScore <= belowScore)) {
        target = above;
      } else if (belowOk) {
        target = below;
      } else {
        drift = true;
      }
      if (storm.x - world.distance < GLIDER_X + 260 && !aboveOk && !belowOk) drift = true;
    }
  }
  // Crows close fast (world scroll plus their own flight), and they bob, so
  // the dodge starts 420 px out with a wide margin and a firm sidestep.
  // Inside the final 400 px of a ring approach the delivery comes first: a
  // missed ring is lost for good, a crow hit only costs a heart.
  const crow = beaconAhead > 400 ? crowNear(world, glider, 420) : null;
  if (crow) {
    const cy = crow.y + Math.sin(world.time * 2.2 + crow.phase) * crow.amp;
    if (Math.abs(cy - target) < 110) target = cy > glider.y ? target - 120 : target + 120;
  }
  // A gust bends the flight path: aim against it, so the push lands the
  // glider on the intended line instead of off it.
  if (world.gust) target -= world.gust.dir * 50;
  target = Math.max(90, Math.min(600, target));
  const dy = target - glider.y;
  // A stiff gain: the ring is judged the instant it crosses the nose, so a
  // soft proportional law arrives late. The 10 px deadband stops hunting.
  let pitch = Math.abs(dy) < 10 ? 0 : Math.max(-1, Math.min(1, dy / 120));
  // A thermal lifts the glider even at level pitch — near a ring, pitch down
  // to cancel the lift, or the thermal carries the glider out of the band.
  // Only when the ring is at or below the glider: climbing to a ring above,
  // the lift helps and needs no cancelling. (In the low belt the lift can
  // exceed the max dive rate; then the only answer is to not be in a
  // thermal on final approach.)
  if (glider.inThermal && beaconAhead < 900 && dy >= 0) {
    const need =
      Math.asin(Math.min(1, (glider.thermalLift || 150) / Math.max(glider.speed, 1))) / FLIGHT.maxPitch;
    pitch = Math.max(-1, Math.min(1, pitch + need));
  }
  // Final approach: a stiffer gain, not bang-bang — bang-bang chatters
  // through the pitch slew and overshoots both ways. The ring is judged the
  // instant it crosses the nose, so the proportional law's asymptotic tail
  // still has to go: dy/80 inside 400 px, deadband 10 px.
  if (beacon && beaconAhead < 400) {
    pitch = Math.abs(dy) < 10 ? 0 : Math.max(-1, Math.min(1, dy / 80));
  }
  return { pitch, drift };
}

function stepOnce(world, glider) {
  const steer = autopilot(world, glider);
  stepGlider(glider, steer.pitch, steer.drift, STEP);
  const events = stepWorld(world, glider, STEP);
  recordTrailPoint(world.distance, glider.y, world.combo >= 3);
  return events;
}

function runSteps(world, glider, seconds) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events = stepOnce(world, glider);
    if (events & (EVENT_OVER | EVENT_COMPLETE)) break;
  }
  return events;
}

function stormInView(world, minX, maxX) {
  for (const storm of world.storms) {
    const sx = storm.x - world.distance;
    if (sx >= minX && sx <= maxX) return true;
  }
  return false;
}

// Stage the named scene on the fresh world/glider and return the screen to draw.
export function stageShot(name, world, glider) {
  if (name === 'start') {
    runSteps(world, glider, START_SECONDS);
    return SCREEN_TITLE;
  }
  if (name === 'storm') {
    // Step until the storm sky has arrived and a storm cell is in frame; then
    // wait briefly for a lightning bolt to be alive — the bolt is a bonus,
    // the storm frame is the requirement.
    let steps = 0;
    while (steps < 36000) {
      const events = stepOnce(world, glider);
      steps += 1;
      if (events & (EVENT_OVER | EVENT_COMPLETE)) break;
      if (world.distance >= 7800 && stormInView(world, 100, 1150)) break;
    }
    let waited = 0;
    while (world.bolts.length === 0 && waited < 180 && !world.over && !world.complete) {
      stepOnce(world, glider);
      waited += 1;
    }
    return world.over ? SCREEN_OVER : SCREEN_PLAY;
  }
  if (name === 'end') {
    const events = runSteps(world, glider, END_LIMIT_SECONDS);
    if (world.complete) return SCREEN_COMPLETE;
    return events & EVENT_OVER ? SCREEN_OVER : SCREEN_PLAY;
  }
  // Default: the play scene — mid-flight with a combo built and a storm ahead.
  let guard = 0;
  while (guard < 60) {
    const events = runSteps(world, glider, 1);
    guard += 1;
    if (events & (EVENT_OVER | EVENT_COMPLETE)) break;
    if (world.delivered >= 3 && world.combo >= 3 && stormInView(world, 100, 1150)) break;
    if (world.time >= PLAY_SECONDS) break;
  }
  return world.over ? SCREEN_OVER : SCREEN_PLAY;
}
