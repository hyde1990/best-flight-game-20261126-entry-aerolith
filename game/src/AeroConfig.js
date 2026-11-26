// AEROLITH — Sky Courier: tuning constants and the four sky stages.
// Every number here is the game's own; nothing is copied from another entry.
export const VIEW = { width: 1280, height: 720 };
export const GLIDER_X = 300;
export const SKY_TOP = 56;
export const SEA_Y = 648;
export const ROUTE_BEACONS = 8;
export const MAX_HEARTS = 3;
export const DRIFT_COOLDOWN = 5;
export const DRIFT_TIME = 0.7;

// Glider flight model: speed is the world's scroll speed; pitch trades height for speed.
export const FLIGHT = {
  speedMin: 95,
  speedMax: 430,
  speedCruise: 210,
  stallSpeed: 110,
  pitchRate: 2.6,
  maxPitch: 0.62,
};

// Beacons arrive along the route; the ring's centre height is the delivery band.
export const BEACONS = {
  firstAt: 1150,
  spacing: 1450,
  bandHalf: 58,
  ringRadius: 46,
  basePoints: 100,
  comboMax: 5,
};

// Hazards and helpers, spawned ahead of the glider on a seeded schedule.
export const WORLD = {
  stormEveryMin: 2000,
  stormEveryMax: 3000,
  stormWidth: 300,
  stormHeight: 210,
  crowEveryMin: 1200,
  crowEveryMax: 2100,
  thermalEveryMin: 1100,
  thermalEveryMax: 2000,
  thermalWidth: 130,
};

// The sky ages as the route goes on: dawn, gold, violet, then storm.
export const STAGES = [
  {
    name: 'DAWN',
    until: 2200,
    top: '#2b3a6b',
    mid: '#e8826b',
    low: '#ffc98a',
    sun: '#ffd9a0',
    islandFar: '#5a5f8f',
    islandNear: '#3d4066',
    cloud: 'rgba(255, 214, 178, 0.85)',
    sea: '#7d6a9e',
    rain: 0,
  },
  {
    name: 'GOLD',
    until: 4800,
    top: '#3f6fb4',
    mid: '#f2b25c',
    low: '#ffe9a8',
    sun: '#fff3c4',
    islandFar: '#6d7ea6',
    islandNear: '#46587c',
    cloud: 'rgba(255, 240, 205, 0.9)',
    sea: '#5f7fa8',
    rain: 0,
  },
  {
    name: 'VIOLET',
    until: 7800,
    top: '#33265e',
    mid: '#8a4d8f',
    low: '#e07a9a',
    sun: '#ffb3c1',
    islandFar: '#4c3a72',
    islandNear: '#33294f',
    cloud: 'rgba(226, 178, 214, 0.85)',
    sea: '#4a3f78',
    rain: 0.25,
  },
  {
    name: 'STORM',
    until: Infinity,
    top: '#141a2e',
    mid: '#2c3350',
    low: '#565d7d',
    sun: '#c8cede',
    islandFar: '#2a3049',
    islandNear: '#1c2138',
    cloud: 'rgba(148, 156, 190, 0.8)',
    sea: '#232a44',
    rain: 1,
  },
];

// A near miss on a storm edge pays and shields the combo once: flying close
// to danger is a decision with an upside, not just a risk.
export const NEAR_MISS = {
  margin: 46,
  points: 25,
};

// Wind gusts: short, screen-wide pushes that bend the flight path. Stronger
// up in the jet stream, where the air is already fast.
export const GUSTS = {
  everyMin: 2.2,
  everyMax: 4.5,
  duration: 0.9,
  strengthMin: 50,
  strengthMax: 90,
  highBandBoost: 1.15,
};

export function stageFor(distance) {
  for (let i = 0; i < STAGES.length; i += 1) {
    if (distance < STAGES[i].until) return STAGES[i];
  }
  return STAGES[STAGES.length - 1];
}
