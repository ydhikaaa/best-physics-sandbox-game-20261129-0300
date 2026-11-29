// TUMBLEWORKS — world.js
// Builds the playfield: ground, walls, props and the three challenge
// scenarios (Bridge the Gap, Topple the Tower, Reach the Flag), plus the
// sandbox starter scene. Every builder is deterministic given its seed.

import {
  makeBody, addBody, makePin,
  spawnParticles, mulberry32,
} from './physics.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const FLOOR_Y = 724;

export const CHALLENGES = [
  {
    id: 'sandbox', name: 'Free Play Sandbox',
    blurb: 'No rules. Build anything, then break it.',
    goal: 'Build, play, break, rebuild.',
  },
  {
    id: 'bridge', name: 'Bridge the Gap',
    blurb: 'Span the canyon with planks and pins, then roll the crate across.',
    goal: 'Get the crate to the far ledge.',
  },
  {
    id: 'tower', name: 'Topple the Tower',
    blurb: 'A tower of crates stands on the platform. Knock every block off it.',
    goal: 'Clear all tower blocks off the platform.',
  },
  {
    id: 'vehicle', name: 'Reach the Flag',
    blurb: 'Build a rolling vehicle from wheels and beams and roll it to the flag.',
    goal: 'Roll any part of your vehicle past the flag.',
  },
];

function addGround(world, withCanyon) {
  if (withCanyon) {
    addBody(world, makeBody({ shape: 'box', x: 300, y: FLOOR_Y + 40, w: 600, h: 80, fixed: true, kind: 'ground', color: '#7a5a38' }));
    addBody(world, makeBody({ shape: 'box', x: 1010, y: FLOOR_Y + 40, w: 540, h: 80, fixed: true, kind: 'ground', color: '#7a5a38' }));
  } else {
    addBody(world, makeBody({ shape: 'box', x: 640, y: FLOOR_Y + 40, w: 1280, h: 80, fixed: true, kind: 'ground', color: '#7a5a38' }));
  }
  // Side walls keep parts in play.
  addBody(world, makeBody({ shape: 'box', x: -20, y: 400, w: 40, h: 900, fixed: true, kind: 'wall', color: '#00000000' }));
  addBody(world, makeBody({ shape: 'box', x: 1300, y: 400, w: 40, h: 900, fixed: true, kind: 'wall', color: '#00000000' }));
}

function addRamp(world) {
  // A gentle downhill ramp on the left so wheeled builds roll right.
  addBody(world, makeBody({
    shape: 'box', x: 240, y: 660, w: 420, h: 26, angle: -0.16,
    fixed: true, kind: 'ramp', color: '#8a6a44', friction: 0.25,
  }));
}

function makeCrate(world, x, y, size, color) {
  return addBody(world, makeBody({
    shape: 'box', kind: 'crate', x, y, w: size, h: size,
    color: color || '#c98f4e', density: 1.1, friction: 0.55,
  }));
}

function makeBall(world, x, y, r, color) {
  return addBody(world, makeBody({
    shape: 'circle', kind: 'ball', x, y, r,
    color: color || '#e2574c', density: 1, restitution: 0.55,
  }));
}

function makeWheel(world, x, y, r) {
  return addBody(world, makeBody({
    shape: 'circle', kind: 'wheel', x, y, r: r || 26,
    color: '#2e3440', density: 1.4, friction: 0.9, restitution: 0.15,
  }));
}

function makePlank(world, x, y, len, angle, color) {
  return addBody(world, makeBody({
    shape: 'box', kind: 'plank', x, y, w: len, h: 16, angle: angle || 0,
    color: color || '#b07a3f', density: 0.8, friction: 0.6,
  }));
}

function pinAt(world, a, b, wx, wy, breakForce) {
  const toLocal = (body, wx2, wy2) => {
    const dx = wx2 - body.x, dy = wy2 - body.y;
    const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  };
  const ra = toLocal(a, wx, wy), rb = toLocal(b, wx, wy);
  const j = makePin(a, b, ra.x, ra.y, rb.x, rb.y, breakForce);
  world.joints.push(j);
  return j;
}

export function buildSandbox(world) {
  addGround(world, false);
  addRamp(world);
  // A starter tower of crates on the right.
  const tx = 980;
  for (let row = 0; row < 4; row++) {
    const n = 4 - row;
    for (let i = 0; i < n; i++) {
      makeCrate(world, tx + (i - (n - 1) / 2) * 52, FLOOR_Y - 26 - row * 52, 48,
        row % 2 ? '#c98f4e' : '#a86f35');
    }
  }
  // A plank seesaw on the left, a few balls and a wheel.
  const pivot = addBody(world, makeBody({ shape: 'box', kind: 'prop', x: 420, y: FLOOR_Y - 30, w: 60, h: 60, fixed: true, color: '#6b7280' }));
  const seesaw = makePlank(world, 420, FLOOR_Y - 70, 260, -0.12);
  pinAt(world, pivot, seesaw, 420, FLOOR_Y - 60, 20000);
  makeBall(world, 300, 300, 24, '#e2574c');
  makeBall(world, 360, 180, 18, '#4c9be8');
  makeWheel(world, 700, FLOOR_Y - 30, 26);
  makePlank(world, 760, FLOOR_Y - 12, 150, 0.1);
}

export function buildBridge(world) {
  addGround(world, true);
  // The crate that must cross, on the left ledge.
  const crate = makeCrate(world, 480, FLOOR_Y - 26, 52, '#e8b23c');
  crate.label = 'cargo';
  world.crate = crate;
  // A few starter planks on the left ledge.
  makePlank(world, 420, FLOOR_Y - 10, 130, 0.05);
  makePlank(world, 500, FLOOR_Y - 10, 130, -0.04);
  makeWheel(world, 350, FLOOR_Y - 28, 24);
  world.flag = { x: 980, y: FLOOR_Y };
}

export function buildTower(world) {
  addGround(world, false);
  // A raised platform and a tall tower of blocks on it.
  const platform = addBody(world, makeBody({ shape: 'box', kind: 'platform', x: 900, y: FLOOR_Y - 40, w: 340, h: 80, fixed: true, color: '#5b6470' }));
  world.platform = { x0: platform.x - 170, x1: platform.x + 170, top: FLOOR_Y - 80 };
  const rng = mulberry32(42);
  const tower = [];
  let y = world.platform.top;
  for (let row = 0; row < 7; row++) {
    const w = 3 - Math.floor(row / 3);
    for (let i = 0; i < w; i++) {
      const b = makeCrate(world, 900 + (i - (w - 1) / 2) * 54 + (rng() - 0.5) * 4,
        y - 26, 50, row % 2 ? '#c98f4e' : '#8f5a2b');
      b.label = 'tower';
      tower.push(b);
    }
    y -= 52;
  }
  world.towerBlocks = tower;
  // A ball and spare parts on the left for the player.
  makeBall(world, 250, 300, 26, '#e2574c');
  makeBall(world, 320, 180, 20, '#4c9be8');
  makePlank(world, 420, FLOOR_Y - 10, 160, 0.06);
}

export function buildVehicle(world) {
  addGround(world, false);
  addRamp(world);
  // A half-built starter vehicle: chassis + two wheels, pinned.
  const chassis = makePlank(world, 300, 560, 190, 0, '#3f6fb5');
  chassis.label = 'chassis';
  const w1 = makeWheel(world, 240, 600, 28);
  const w2 = makeWheel(world, 360, 600, 28);
  pinAt(world, chassis, w1, 240, 600, 20000);
  pinAt(world, chassis, w2, 360, 600, 20000);
  world.vehicleParts = [chassis, w1, w2];
  makeBall(world, 620, 300, 22, '#e2574c');
  makePlank(world, 700, FLOOR_Y - 10, 150, 0.05);
  world.flag = { x: 1150, y: FLOOR_Y };
}

export function buildScene(world, challengeId) {
  world.bodies = []; world.joints = []; world.particles = [];
  world.towerBlocks = []; world.vehicleParts = [];
  world.crate = null; world.flag = null; world.platform = null;
  world.challenge = CHALLENGES.find((c) => c.id === challengeId) || CHALLENGES[0];
  if (challengeId === 'bridge') buildBridge(world);
  else if (challengeId === 'tower') buildTower(world);
  else if (challengeId === 'vehicle') buildVehicle(world);
  else buildSandbox(world);
  return world;
}

export function checkChallenge(world) {
  const id = world.challenge.id;
  if (id === 'bridge' && world.crate) {
    // Crate crossed the canyon (gap x 600..740) onto the far ledge.
    return world.crate.x > 760 && world.crate.y > FLOOR_Y - 90;
  }
  if (id === 'tower' && world.towerBlocks.length > 0) {
    // Every tower block is off the platform: below its top or beyond its sides.
    const p = world.platform;
    return world.towerBlocks.every((b) =>
      b.y > p.top + 140 || b.x < p.x0 - 30 || b.x > p.x1 + 30);
  }
  if (id === 'vehicle' && world.flag) {
    return world.bodies.some((b) => !b.fixed && !b.removed
      && (b.kind === 'wheel' || b.kind === 'plank' || b.kind === 'crate')
      && b.x > world.flag.x - 10);
  }
  return false;
}

export function celebrate(world) {
  for (let i = 0; i < 5; i++) {
    spawnParticles(world, 300 + i * 170, 220, 16,
      ['#ffd23c', '#4c9be8', '#e2574c', '#58c96b'][i % 4], 300);
  }
}
