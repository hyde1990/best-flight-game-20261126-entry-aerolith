// AEROLITH — Sky Courier: game loop and state machine.
// Title -> play -> route complete / lost in the storm -> fly again.
// A `?shot=` query stages a deterministic scene for screenshots; every other
// load is the live game. `window.__shotReady` fires once a staged scene is drawn.
import { VIEW } from './AeroConfig.js';
import { makeGlider, stepGlider } from './AeroPhysics.js';
import { makeWorld, stepWorld, EVENT_OVER, EVENT_COMPLETE } from './AeroWorld.js';
import {
  SCREEN_COMPLETE,
  SCREEN_OVER,
  SCREEN_PLAY,
  SCREEN_TITLE,
  drawScene,
  resetTrail,
  updateTrail,
} from './AeroRender.js';
import { consumeRestart, consumeStart, makeInput } from './AeroInput.js';
import { stageShot } from './AeroShots.js';

const BEST_KEY = 'aerolith-best-score';
const STEP = 1 / 60;

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private mode or no storage: the score just is not kept.
  }
}

export function bootGame(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const input = makeInput(canvas);
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || '1') || 1;

  let world = makeWorld(seed);
  let glider = makeGlider();
  let screen = SCREEN_TITLE;
  let best = loadBest();
  let staged = false;

  function reset() {
    world = makeWorld(seed);
    glider = makeGlider();
    resetTrail();
    staged = false;
  }

  function frame(now) {
    const dt = Math.min(0.05, now / 1000 - (frame.last || now / 1000));
    frame.last = now / 1000;

    if (shot && !staged) {
      screen = stageShot(shot, world, glider);
      staged = true;
      drawScene(ctx, world, glider, screen, best);
      window.__shotReady = true;
      return;
    }

    if (screen === SCREEN_TITLE) {
      world.time += dt;
      // Discard a restart pressed on the title: it must not arm a restart
      // that fires later, when the run ends.
      consumeRestart(input);
      if (consumeStart(input)) {
        screen = SCREEN_PLAY;
        resetTrail();
      }
    } else if (screen === SCREEN_PLAY) {
      // Discard a restart pressed during play: R does nothing here, and a
      // stale restart must not skip the end screen when the run ends.
      consumeRestart(input);
      stepGlider(glider, input.pitch, input.drift, dt);
      const events = stepWorld(world, glider, dt);
      if (events & EVENT_OVER) {
        screen = SCREEN_OVER;
        if (world.score > best) {
          best = world.score;
          saveBest(best);
        }
      } else if (events & EVENT_COMPLETE) {
        screen = SCREEN_COMPLETE;
        if (world.score > best) {
          best = world.score;
          saveBest(best);
        }
      }
    } else {
      // Discard a start pressed on an end screen: it must not auto-start
      // the game the moment R brings the title back.
      consumeStart(input);
      if (consumeRestart(input)) {
        reset();
        screen = SCREEN_TITLE;
      }
    }

    drawScene(ctx, world, glider, screen, best);
    updateTrail(dt);
    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
  return { world, glider };
}
