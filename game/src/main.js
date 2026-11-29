// TUMBLEWORKS — main.js
// Boot and the one loop: fixed 1/60 s steps, the renderer paints what is
// there, the HUD tracks the challenge, and ?shot=start|play|collapse|goal
// stages a deterministic scene instead of running the loop, then sets
// window.__shotReady for a screenshot.
//
// Controls: mouse places/drags (tools 1-0), R rotate, G gravity, C clear,
// Space pause, Del delete. Click a challenge chip to switch scenarios.

import { createWorld, stepWorld } from './physics.js';
import { buildScene, checkChallenge, celebrate, VIEW_W, VIEW_H } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createSound } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

window.__pageErrors = 0;
window.__pageErrorLog = [];
window.addEventListener('error', (e) => {
  window.__pageErrors++;
  window.__pageErrorLog.push(String(e.message || e.error).slice(0, 200));
});

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const renderer = createRenderer(canvas);
const sound = createSound();

const GRAVITY_MODES = [
  { label: 'Earth 1.0×', value: 1400 },
  { label: 'Moon 0.4×', value: 560 },
  { label: 'Zero-G 0×', value: 0 },
];
let gravityIndex = 0;

const ui = {
  tool: 'beam',
  paused: false,
  fps: 60,
  gravityLabel: GRAVITY_MODES[0].label,
  banner: '',
  bannerSub: '',
  showTitle: true,
  challengeDone: false,
  ghost: null,
};

let world;
let input;

function applyChallenge(id) {
  buildScene(world, id);
  ui.challengeDone = false;
  ui.banner = '';
  ui.bannerSub = '';
  ui.showTitle = id === 'sandbox';
  sound.click();
}

function wireInput() {
  // Toolbar + challenge chips are canvas-drawn: route clicks to them FIRST
  // (registered before createInput so stopImmediatePropagation blocks the
  // game pointer handler for chip clicks).
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    if (input && input.clickAt(x, y)) e.stopImmediatePropagation();
  }, true);
  input = createInput(canvas, world, {
    sound: (name) => {
      if (name === 'boom') sound.boom();
      else if (name === 'unlock') sound.unlock();
      else sound.click();
    },
    action: (name) => {
      if (name === 'pause') { ui.paused = !ui.paused; sound.click(); }
      else if (name === 'gravity') {
        gravityIndex = (gravityIndex + 1) % GRAVITY_MODES.length;
        world.gravity = GRAVITY_MODES[gravityIndex].value;
        ui.gravityLabel = GRAVITY_MODES[gravityIndex].label;
        sound.click();
      } else if (name === 'clear') {
        const keep = world.challenge.id;
        buildScene(world, keep);
        ui.challengeDone = false;
        ui.banner = '';
        sound.click();
      } else if (name.startsWith('challenge:')) {
        applyChallenge(name.slice('challenge:'.length));
      }
    },
  });
}

function syncUi() {
  ui.tool = input.state.tool;
  ui.ghost = input.state.ghost;
}

function finishChallenge() {
  ui.challengeDone = true;
  ui.banner = 'CHALLENGE COMPLETE!';
  ui.bannerSub = `${world.challenge.name} — build another, or break it and try again`;
  celebrate(world);
  sound.jingle();
}

function runShot() {
  const staged = stageShot(shot);
  world = staged.world;
  Object.assign(ui, staged.ui);
  wireInput();
  input.setTool(ui.tool || 'beam');
  renderer.draw(world, ui, world.time);
  window.__game = { world, ui };
  window.__shotReady = true;
}

function runGame() {
  world = createWorld();
  buildScene(world, 'sandbox');
  wireInput();
  input.setTool('beam');
  window.__game = { world, ui };

  let last = performance.now();
  let acc = 0;
  let frames = 0, fpsTime = 0;
  let prevBreaks = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > MAX_FRAME) dt = MAX_FRAME;
    frames++; fpsTime += dt;
    if (fpsTime >= 0.5) {
      ui.fps = Math.round(frames / fpsTime);
      frames = 0; fpsTime = 0;
    }
    if (!ui.paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) {
        stepWorld(world, STEP);
        acc -= STEP;
        n++;
        if (world.stats.breaks > prevBreaks) {
          prevBreaks = world.stats.breaks;
          sound.snap();
        }
        if (!ui.challengeDone && world.challenge.id !== 'sandbox' && checkChallenge(world)) {
          finishChallenge();
        }
      }
      if (n === 5) acc = 0;
    }
    syncUi();
    renderer.draw(world, ui, world.time);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot();
else runGame();
