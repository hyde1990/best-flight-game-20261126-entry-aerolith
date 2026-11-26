// AEROLITH — Sky Courier: sprites baked once, drawn cheap.
// A CanvasGradient is expensive to build every frame, so every static gradient
// is rendered once into an offscreen canvas and then blitted with drawImage.
// A sky strip is 1 px wide: a vertical gradient is identical in every column,
// so the whole sky costs one 1x720 blit per frame.
import { VIEW, SEA_Y } from './AeroConfig.js';

const skyStrips = new Map();
const sunGlows = new Map();
const seaStrips = new Map();
let stormSprite = null;
let chargeSprite = null;
let starTile = null;
let cloudSprite = null;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function skyStrip(stage) {
  let strip = skyStrips.get(stage.name);
  if (!strip) {
    strip = makeCanvas(1, VIEW.height);
    const ctx = strip.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, stage.top);
    g.addColorStop(0.55, stage.mid);
    g.addColorStop(1, stage.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1, VIEW.height);
    skyStrips.set(stage.name, strip);
  }
  return strip;
}

export function sunGlow(stage) {
  let sprite = sunGlows.get(stage.name);
  if (!sprite) {
    sprite = makeCanvas(460, 460);
    const ctx = sprite.getContext('2d');
    const g = ctx.createRadialGradient(230, 230, 10, 230, 230, 220);
    g.addColorStop(0, stage.sun);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 460, 460);
    sunGlows.set(stage.name, sprite);
  }
  return sprite;
}

export function seaStrip(stage) {
  let strip = seaStrips.get(stage.name);
  if (!strip) {
    const h = VIEW.height - SEA_Y + 36;
    strip = makeCanvas(1, h);
    const ctx = strip.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, stage.sea);
    g.addColorStop(1, '#1a1f38');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1, h);
    seaStrips.set(stage.name, strip);
  }
  return strip;
}

// One storm cloud, baked once: every storm cell on screen is the same size
// (300x210), so one sprite serves them all. Drawn at (x - 260, storm.y - 20).
export function stormCloud() {
  if (stormSprite) return stormSprite;
  const sprite = makeCanvas(520, 280);
  const ctx = sprite.getContext('2d');
  const puffs = [
    [-0.42, 0.1, 0.3],
    [-0.24, -0.12, 0.36],
    [-0.05, 0.02, 0.4],
    [0.16, -0.14, 0.34],
    [0.36, 0.06, 0.28],
    [-0.33, 0.3, 0.26],
    [0.28, 0.3, 0.24],
  ];
  for (const [dx, dy, r] of puffs) {
    const px = 260 + dx * 300;
    const py = 90 + dy * 210;
    const grad = ctx.createRadialGradient(px, py - 10, 4, px, py, 300 * r);
    grad.addColorStop(0, 'rgba(52, 58, 92, 0.95)');
    grad.addColorStop(0.7, 'rgba(28, 33, 58, 0.95)');
    grad.addColorStop(1, 'rgba(16, 20, 38, 0.92)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, 300 * r, 300 * r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(14, 18, 36, 0.95)';
  ctx.beginPath();
  ctx.ellipse(260, 220, 150, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  stormSprite = sprite;
  return sprite;
}

// The charged heart of a storm, glowing before a strike. Pulsed with
// globalAlpha at draw time, so one sprite serves every charge level.
export function chargeGlow() {
  if (chargeSprite) return chargeSprite;
  const sprite = makeCanvas(140, 140);
  const ctx = sprite.getContext('2d');
  const g = ctx.createRadialGradient(70, 70, 2, 70, 70, 70);
  g.addColorStop(0, 'rgba(200, 214, 255, 0.9)');
  g.addColorStop(1, 'rgba(200, 214, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 140, 140);
  chargeSprite = sprite;
  return sprite;
}

// The star field, baked once: 26 dots on a 1400x300 tile, drawn twice with a
// wrap offset so the field drifts without rebuilding any path per frame.
export function starFieldTile() {
  if (starTile) return starTile;
  const tile = makeCanvas(1400, 300);
  const ctx = tile.getContext('2d');
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  for (let i = 0; i < 26; i += 1) {
    const x = (i * 173) % 1400;
    const y = 40 + ((i * 97) % 260);
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  starTile = tile;
  return tile;
}

// One soft high cloud for the drifting mid-sky layer.
export function highCloud() {
  if (cloudSprite) return cloudSprite;
  const sprite = makeCanvas(260, 90);
  const ctx = sprite.getContext('2d');
  const puffs = [
    [70, 55, 62],
    [130, 42, 74],
    [190, 56, 58],
  ];
  for (const [x, y, r] of puffs) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  cloudSprite = sprite;
  return sprite;
}
