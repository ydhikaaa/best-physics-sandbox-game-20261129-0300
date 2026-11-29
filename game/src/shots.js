// TUMBLEWORKS — shots.js
// Deterministic screenshot scenes behind ?shot=start|play|collapse|goal.
// Each one builds a real scene from the game's own builders, steps the real
// simulation a fixed number of steps, and leaves one frame to photograph.
// The same seed always gives the same frame.

import { createWorld, stepWorld, makeBody, addBody, makePin, spawnParticles, mulberry32, explode } from './physics.js';
import { buildScene, buildBridge, buildTower, buildVehicle, FLOOR_Y } from './world.js';

const STEP = 1 / 60;

function stepN(world, n) {
  for (let i = 0; i < n; i++) stepWorld(world, STEP);
}

function pinAt(world, a, b, wx, wy, breakForce) {
  const toLocal = (body, x, y) => {
    const dx = x - body.x, dy = y - body.y;
    const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  };
  const ra = toLocal(a, wx, wy), rb = toLocal(b, wx, wy);
  const j = makePin(a, b, ra.x, ra.y, rb.x, rb.y, breakForce);
  world.joints.push(j);
  return j;
}

function plank(world, x, y, len, angle, color) {
  return addBody(world, makeBody({
    shape: 'box', kind: 'plank', x, y, w: len, h: 16, angle,
    color: color || '#b07a3f', density: 0.8, friction: 0.6,
  }));
}

function crate(world, x, y, size, color) {
  return addBody(world, makeBody({
    shape: 'box', kind: 'crate', x, y, w: size, h: size,
    color: color || '#c98f4e', density: 1.1, friction: 0.55,
  }));
}

function ball(world, x, y, r, color) {
  return addBody(world, makeBody({
    shape: 'circle', kind: 'ball', x, y, r,
    color: color || '#e2574c', density: 1, restitution: 0.55,
  }));
}

function wheel(world, x, y, r) {
  return addBody(world, makeBody({
    shape: 'circle', kind: 'wheel', x, y, r: r || 26,
    color: '#2e3440', density: 1.4, friction: 0.9, restitution: 0.15,
  }));
}

// start: a busy sandbox — tower, seesaw, balls mid-air, toolbar on show.
function stageStart(world) {
  buildScene(world, 'sandbox');
  ball(world, 620, 420, 22, '#e2574c');
  ball(world, 540, 300, 18, '#4c9be8');
  wheel(world, 820, 500, 26);
  stepN(world, 24);
  return {
    banner: '', bannerSub: '',
    showTitle: true, tool: 'beam', paused: false,
  };
}

// play: a plank-and-wheel vehicle mid-flight off the ramp jump, balls bouncing.
function stagePlay(world) {
  buildScene(world, 'vehicle');
  // A second vehicle launched off the ramp, mid-air.
  const chassis = plank(world, 700, 470, 190, -0.28, '#3f6fb5');
  const w1 = wheel(world, 640, 500, 28);
  const w2 = wheel(world, 760, 500, 28);
  pinAt(world, chassis, w1, 640, 500, 20000);
  pinAt(world, chassis, w2, 760, 500, 20000);
  chassis.vx = 420; chassis.vy = -260; chassis.av = 0.4;
  w1.vx = 420; w1.vy = -260; w2.vx = 420; w2.vy = -260;
  ball(world, 900, 380, 22, '#e2574c');
  ball(world, 980, 260, 18, '#58c96b');
  ball(world, 420, 200, 20, '#4c9be8');
  stepN(world, 30);
  return {
    banner: '', bannerSub: '',
    showTitle: false, tool: 'grab', paused: false,
  };
}

// collapse: the tower, mid-collapse — a bomb has just gone off at its base.
function stageCollapse(world) {
  buildScene(world, 'tower');
  explode(world, 900, FLOOR_Y - 90, 240, 1400);
  stepN(world, 30);
  return {
    banner: '', bannerSub: '',
    showTitle: false, tool: 'bomb', paused: false,
  };
}

// goal: the bridge challenge complete — cart crossing the plank bridge,
// flag waving, confetti in the air.
function stageGoal(world) {
  buildScene(world, 'bridge');
  const groundL = world.bodies.find((b) => b.kind === 'ground' && b.x < 640);
  const groundR = world.bodies.find((b) => b.kind === 'ground' && b.x > 640);
  // A finished bridge: three pinned planks spanning the canyon (gap x 600..740),
  // anchored to both ledges so it holds the cart.
  const p1 = plank(world, 560, FLOOR_Y - 18, 150, 0.02);
  const p2 = plank(world, 670, FLOOR_Y - 18, 150, -0.01);
  const p3 = plank(world, 780, FLOOR_Y - 18, 150, 0.01);
  pinAt(world, p1, p2, 630, FLOOR_Y - 18, 20000);
  pinAt(world, p2, p3, 725, FLOOR_Y - 18, 20000);
  pinAt(world, groundL, p1, 520, FLOOR_Y - 10, 20000);
  pinAt(world, groundR, p3, 830, FLOOR_Y - 10, 20000);
  // The cart: a crate on two wheels, rolling across the bridge.
  // Wheels rest on the plank tops (plank top = FLOOR_Y - 26, wheel r = 22).
  const cart = crate(world, 640, FLOOR_Y - 80, 46, '#e8b23c');
  cart.label = 'cargo';
  const cw1 = wheel(world, 620, FLOOR_Y - 48, 22);
  const cw2 = wheel(world, 664, FLOOR_Y - 48, 22);
  pinAt(world, cart, cw1, 620, FLOOR_Y - 48, 20000);
  pinAt(world, cart, cw2, 664, FLOOR_Y - 48, 20000);
  cart.vx = 130; cw1.vx = 130; cw2.vx = 130;
  stepN(world, 40);
  // Fresh confetti, spawned after the steps so it is still in the air.
  spawnParticles(world, 900, 300, 20, '#ffd23c', 260);
  spawnParticles(world, 700, 200, 14, '#4c9be8', 220);
  spawnParticles(world, 500, 260, 14, '#58c96b', 220);
  return {
    banner: 'CHALLENGE COMPLETE!', bannerSub: 'Bridge the Gap — the crate rolled across your bridge',
    showTitle: false, tool: 'beam', paused: false, challengeDone: true,
  };
}

export function stageShot(name) {
  const world = createWorld();
  world.rng = mulberry32(99);
  let ui;
  if (name === 'play') ui = stagePlay(world);
  else if (name === 'collapse') ui = stageCollapse(world);
  else if (name === 'goal') ui = stageGoal(world);
  else ui = stageStart(world);
  return { world, ui };
}

export { buildBridge, buildTower, buildVehicle, stepN };
