// AEROLITH — Sky Courier: the route itself.
// A seeded world of beacon towers, storm cells, crows, thermals, cloud
// islands, wind gusts and near-miss bonuses. The world steps forward in fixed
// steps; the glider never moves in x, the route scrolls past it.
// Altitude bands shape the route: storms crowd the high jet stream, crows
// hunt the low thermal belt, and the calm middle is the slow way home.
// Stepping allocates nothing: lists are compacted in place, rain and gust
// streaks are fixed pools, and every bolt's path is rolled once at spawn.
import {
  BEACONS,
  GLIDER_X,
  GUSTS,
  MAX_HEARTS,
  NEAR_MISS,
  ROUTE_BEACONS,
  SEA_Y,
  SKY_TOP,
  WORLD,
} from './AeroConfig.js';
import { bandForY } from './AeroBands.js';
import { makeRandom, range } from './AeroRandom.js';
import { scrollSpeed } from './AeroPhysics.js';

export const EVENT_DELIVERED = 1;
export const EVENT_BROKEN = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_COMPLETE = 16;
export const EVENT_NEAR_MISS = 32;

const GUST_STREAKS = 24;
const FLOATERS = 4;
const FLIGHT_SEA_COOLDOWN = 2;

export function makeWorld(seed) {
  const rng = makeRandom(seed);
  const world = {
    seed,
    rng,
    distance: 0,
    time: 0,
    score: 0,
    combo: 1,
    hearts: MAX_HEARTS,
    delivered: 0,
    bestCombo: 1,
    shake: 0,
    flash: 0,
    over: false,
    complete: false,
    seaCooldown: 0,
    shield: false,
    beacons: [],
    storms: [],
    crows: [],
    thermals: [],
    islands: [],
    clouds: [],
    flocks: [],
    rain: [],
    bolts: [],
    gust: null,
    nextGustIn: 2.5,
    gustStreaks: [],
    floaters: [],
    floaterNext: 0,
    nextStormAt: 1700,
    nextCrowAt: 1200,
    nextThermalAt: 900,
    nextIslandAt: 0,
    deliveredFlags: [],
  };
  for (let i = 0; i < ROUTE_BEACONS; i += 1) {
    const centre = pickBeaconHeight(world.rng, i);
    world.beacons.push({
      x: BEACONS.firstAt + i * BEACONS.spacing,
      centre,
      passed: false,
      hit: false,
    });
  }
  for (let i = 0; i < 26; i += 1) seedIsland(world, -200 + i * 320);
  world.nextIslandAt = 8000;
  for (let i = 0; i < 8; i += 1) {
    world.clouds.push({
      x: range(rng, -200, 1500),
      y: range(rng, 90, 300),
      w: range(rng, 120, 260),
      speed: range(rng, 0.03, 0.07),
    });
  }
  for (let i = 0; i < 2; i += 1) {
    world.flocks.push({ x: range(rng, 300, 1200), y: range(rng, 170, 330), phase: range(rng, 0, Math.PI * 2) });
  }
  for (let i = 0; i < GUST_STREAKS; i += 1) {
    world.gustStreaks.push({ x: range(rng, 0, 1280), y: range(rng, 0, 720), len: range(rng, 40, 90) });
  }
  for (let i = 0; i < FLOATERS; i += 1) {
    world.floaters.push({ x: 0, y: 0, text: '', life: 0 });
  }
  return world;
}

function pickBeaconHeight(rng, index) {
  const lanes = [210, 320, 440, 540];
  const lane = lanes[index % lanes.length];
  return lane + range(rng, -40, 40);
}

function seedIsland(world, x) {
  const rng = world.rng;
  world.islands.push({
    x,
    y: range(rng, 240, 620),
    w: range(rng, 150, 340),
    h: range(rng, 26, 60),
    layer: Math.floor(rng() * 4),
    puff: range(rng, 0, Math.PI * 2),
  });
}

function nearBeacon(world, x, margin) {
  for (const beacon of world.beacons) {
    if (Math.abs(beacon.x - x) < margin) return true;
  }
  return false;
}

function spawnStorm(world, x) {
  const rng = world.rng;
  // Storm anvils live high: the jet stream is storm air.
  const top = range(rng, SKY_TOP + 30, 300);
  world.storms.push({
    x,
    y: top,
    w: WORLD.stormWidth,
    h: WORLD.stormHeight,
    seed: rng(),
    strikeIn: range(rng, 0.4, 2.2),
    nearMissed: false,
  });
}

function spawnCrow(world, x) {
  const rng = world.rng;
  // Crows hunt low, over the thermal belt.
  world.crows.push({
    x,
    y: range(rng, 420, 590),
    phase: range(rng, 0, Math.PI * 2),
    speed: range(rng, 60, 110),
    amp: range(rng, 14, 42),
  });
}

function spawnThermal(world, x) {
  const rng = world.rng;
  world.thermals.push({ x, w: WORLD.thermalWidth, seed: rng() });
}

function spawnFloater(world, x, y, text) {
  const slot = world.floaters[world.floaterNext];
  world.floaterNext = (world.floaterNext + 1) % FLOATERS;
  slot.x = x;
  slot.y = y;
  slot.text = text;
  slot.life = 1.4;
}

// A bolt's whole path is rolled once, at spawn: the render draws the stored
// points, so a bolt never changes shape while it lives and no draw call rolls dice.
function rollBolt(rng, x, y) {
  const pts = [{ x: 0, y: 0 }];
  let bx = 0;
  let by = 0;
  for (let i = 0; i < 5; i += 1) {
    bx += (rng() - 0.5) * 26;
    by += 34;
    pts.push({ x: bx, y: by });
  }
  const branches = [];
  for (let b = 0; b < 2; b += 1) {
    const start = pts[1 + Math.floor(rng() * 3)];
    const branch = [{ x: start.x, y: start.y }];
    let px = start.x;
    let py = start.y;
    const dir = rng() < 0.5 ? -1 : 1;
    for (let i = 0; i < 3; i += 1) {
      px += dir * (14 + rng() * 18);
      py += 22 + rng() * 10;
      branch.push({ x: px, y: py });
    }
    branches.push(branch);
  }
  return { x, y, life: 0.3, pts, branches };
}

// Compact a list in place, keeping every item whose test passes. No new array.
function compactInPlace(list, keep) {
  let w = 0;
  for (let r = 0; r < list.length; r += 1) {
    if (keep(list[r])) {
      list[w] = list[r];
      w += 1;
    }
  }
  list.length = w;
}

// One fixed step of the route. `glider` carries y/pitch/speed and is mutated
// only through its damage/invulnerability fields. Returns an event bitmask.
export function stepWorld(world, glider, dt) {
  if (world.over || world.complete) return 0;
  let events = 0;
  const scroll = scrollSpeed(glider) * dt;
  world.distance += scroll;
  world.time += dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 2.4);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 3);
  if (world.seaCooldown > 0) world.seaCooldown -= dt;
  for (const floater of world.floaters) {
    if (floater.life > 0) {
      floater.life -= dt;
      floater.y -= 26 * dt;
    }
  }

  // Wind gusts: short screen-wide pushes, stronger up in the jet stream.
  world.nextGustIn -= dt;
  if (world.nextGustIn <= 0) {
    const band = bandForY(glider.y);
    const strength = range(world.rng, GUSTS.strengthMin, GUSTS.strengthMax) * (band.id === 'HIGH' ? GUSTS.highBandBoost : 1);
    world.gust = {
      dir: world.rng() < 0.5 ? -1 : 1,
      strength,
      left: GUSTS.duration,
    };
    world.nextGustIn = range(world.rng, GUSTS.everyMin, GUSTS.everyMax);
  }
  if (world.gust) {
    world.gust.left -= dt;
    glider.gustPush = world.gust.dir * world.gust.strength;
    if (world.gust.left <= 0) {
      world.gust = null;
      glider.gustPush = 0;
    }
  }
  for (const streak of world.gustStreaks) {
    streak.x -= (scroll * 2.2 + 260) * dt;
    streak.y += (world.gust ? world.gust.dir * 300 : 40) * dt;
    if (streak.x < -120) {
      streak.x = 1320;
      streak.y = range(world.rng, 0, 720);
    }
    if (streak.y < -40) streak.y = 740;
    if (streak.y > 760) streak.y = -20;
  }

  // Spawn ahead of the glider as the route unrolls. Storms and crows never
  // spawn on top of a beacon: the ring must always be reachable. A blocked
  // spawn retries shortly after the beacon zone instead of swallowing the
  // whole interval — otherwise the beacon-dense late route goes quiet.
  const ahead = world.distance + 1500;
  if (ahead > world.nextStormAt) {
    const sx = world.distance + 1500 + range(world.rng, 0, 350);
    if (!nearBeacon(world, sx, 480)) {
      spawnStorm(world, sx);
      world.nextStormAt += range(world.rng, WORLD.stormEveryMin, WORLD.stormEveryMax);
    } else {
      world.nextStormAt = world.distance + 1500 + 500;
    }
  }
  if (ahead > world.nextCrowAt) {
    const cx = world.distance + 1500 + range(world.rng, 0, 300);
    if (!nearBeacon(world, cx, 340)) {
      spawnCrow(world, cx);
      world.nextCrowAt += range(world.rng, WORLD.crowEveryMin, WORLD.crowEveryMax);
    } else {
      world.nextCrowAt = world.distance + 1500 + 500;
    }
  }
  if (ahead > world.nextThermalAt) {
    spawnThermal(world, world.distance + 1500 + range(world.rng, 0, 300));
    world.nextThermalAt += range(world.rng, WORLD.thermalEveryMin, WORLD.thermalEveryMax);
  }
  while (world.nextIslandAt < ahead + 400) {
    seedIsland(world, world.nextIslandAt);
    world.nextIslandAt += 320;
  }

  // Beacons: judge the pass the moment the tower crosses the glider.
  for (const beacon of world.beacons) {
    if (beacon.passed) continue;
    const bx = beacon.x - world.distance;
    if (bx > GLIDER_X + 30) continue;
    beacon.passed = true;
    const inBand = Math.abs(glider.y - beacon.centre) <= BEACONS.bandHalf;
    if (inBand) {
      beacon.hit = true;
      world.delivered += 1;
      world.score += BEACONS.basePoints * world.combo;
      world.bestCombo = Math.max(world.bestCombo, world.combo);
      world.combo = Math.min(BEACONS.comboMax, world.combo + 1);
      glider.squash = 1;
      events |= EVENT_DELIVERED;
      if (world.delivered >= ROUTE_BEACONS) {
        world.complete = true;
        events |= EVENT_COMPLETE;
      }
    } else if (world.shield) {
      // A near-miss shield eats the break: the combo survives one miss.
      world.shield = false;
      events |= EVENT_BROKEN;
    } else {
      world.combo = 1;
      events |= EVENT_BROKEN;
    }
    // The last tower ends the route whether it was hit or missed: a missed
    // parcel is a lost parcel, not a reason to fly on forever.
    if (beacon === world.beacons[world.beacons.length - 1] && !world.complete) {
      world.complete = true;
      events |= EVENT_COMPLETE;
    }
  }

  // Thermals lift the glider while it sits inside one; the lift is strongest
  // in the low thermal belt and weakest up in the jet stream.
  glider.inThermal = false;
  glider.thermalLift = 0;
  const band = bandForY(glider.y);
  for (const thermal of world.thermals) {
    const tx = thermal.x - world.distance;
    if (Math.abs(tx - GLIDER_X) < thermal.w / 2) {
      glider.inThermal = true;
      glider.thermalLift = band.thermalLift;
    }
  }

  // Storms and crows hurt on touch, once per hit, with a short grace window.
  // Grazing a storm's edge without touching it is a near miss: it pays and
  // shields the combo once. The storm's hitbox is its core, not its ragged
  // visual edge (40 px inside the drawn top, 30 px inside the drawn
  // bottom, 60 px inside each drawn side), so a graze that only clips the
  // cloud wisps does not count.
  if (glider.invulnerable <= 0) {
    for (const storm of world.storms) {
      const sx = storm.x - world.distance;
      const inHitBox =
        Math.abs(sx - GLIDER_X) < storm.w / 2 - 60 &&
        glider.y > storm.y + 40 &&
        glider.y < storm.y + storm.h - 30;
      if (inHitBox) {
        events |= hurt(world, glider);
        break;
      }
      if (!storm.nearMissed) {
        const inGrazeBox =
          Math.abs(sx - GLIDER_X) < storm.w / 2 - 60 + NEAR_MISS.margin &&
          glider.y > storm.y + 40 - NEAR_MISS.margin &&
          glider.y < storm.y + storm.h - 30 + NEAR_MISS.margin;
        if (inGrazeBox) {
          storm.nearMissed = true;
          world.score += NEAR_MISS.points;
          world.shield = true;
          spawnFloater(world, GLIDER_X, glider.y - 46, `+${NEAR_MISS.points} NEAR MISS`);
          events |= EVENT_NEAR_MISS;
        }
      }
    }
    if (!(events & EVENT_HIT)) {
      for (const crow of world.crows) {
        const cx = crow.x - world.distance;
        const cy = crow.y + Math.sin(world.time * 2.2 + crow.phase) * crow.amp;
        if (Math.abs(cx - GLIDER_X) < 42 && Math.abs(cy - glider.y) < 34) {
          events |= hurt(world, glider);
          break;
        }
      }
    }
  }

  // The cloud sea bites: dipping into it costs a heart, then lifts the glider out.
  if (glider.y >= SEA_Y - 2 && world.seaCooldown <= 0) {
    world.seaCooldown = FLIGHT_SEA_COOLDOWN;
    glider.y = SEA_Y - 130;
    events |= hurt(world, glider);
  }

  // Lightning: a storm throws a bolt every so often; the sky flashes and shakes.
  // Up in the jet stream the storms strike almost twice as often.
  const inJetStream = band.id === 'HIGH';
  for (const storm of world.storms) {
    storm.strikeIn -= dt;
    if (storm.strikeIn > 0) continue;
    storm.strikeIn = inJetStream
      ? range(world.rng, 0.8, 1.8)
      : range(world.rng, 1.2, 3.0);
    const sx = storm.x - world.distance;
    if (sx > -100 && sx < 1400) {
      world.bolts.push(rollBolt(world.rng, sx + range(world.rng, -70, 70), storm.y + storm.h - 20));
      world.flash = 1;
      world.shake = Math.max(world.shake, 0.55);
    }
  }
  for (const bolt of world.bolts) bolt.life -= dt;
  compactInPlace(world.bolts, (bolt) => bolt.life > 0);

  // Move crows, drop what has scrolled past, keep the island field full.
  for (const crow of world.crows) crow.x -= crow.speed * dt;
  compactInPlace(world.storms, (s) => s.x - world.distance > -500);
  compactInPlace(world.crows, (c) => c.x - world.distance > -200);
  compactInPlace(world.thermals, (t) => t.x - world.distance > -300);
  compactInPlace(world.islands, (island) => island.x - world.distance > -500);
  for (const cloud of world.clouds) {
    cloud.x -= scroll * cloud.speed;
    if (cloud.x < -320) {
      cloud.x = 1400;
      cloud.y = range(world.rng, 90, 300);
    }
  }
  for (const flock of world.flocks) {
    flock.x -= 14 * dt;
    if (flock.x < -120) {
      flock.x = 1400;
      flock.y = range(world.rng, 170, 330);
    }
  }

  // Rain drifts down in the later skies; its amount follows the stage.
  if (world.rain.length < 90) {
    world.rain.push({
      x: range(world.rng, 0, 1280),
      y: range(world.rng, -40, 0),
      speed: range(world.rng, 420, 640),
    });
  }
  for (const drop of world.rain) {
    drop.y += drop.speed * dt;
    drop.x -= 60 * dt;
    if (drop.y > 720) {
      drop.y = range(world.rng, -40, 0);
      drop.x = range(world.rng, 0, 1280);
    }
  }
  return events;
}

function hurt(world, glider) {
  world.hearts -= 1;
  // A shield saves the combo, never the heart: the hit still costs.
  if (world.shield) world.shield = false;
  else world.combo = 1;
  glider.invulnerable = 1.6;
  glider.squash = 1;
  world.shake = 1;
  if (world.hearts <= 0) {
    world.hearts = 0;
    world.over = true;
    return EVENT_HIT | EVENT_OVER;
  }
  return EVENT_HIT;
}

export function medalFor(world) {
  if (world.delivered >= 8 && world.hearts === 3) return 'GOLD';
  if (world.delivered >= 6) return 'SILVER';
  if (world.delivered >= 4) return 'BRONZE';
  return null;
}
