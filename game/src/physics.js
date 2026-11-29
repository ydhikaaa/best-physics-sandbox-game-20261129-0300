// TUMBLEWORKS — physics.js
// A small hand-written 2D rigid-body engine: circles and boxes, gravity,
// impulse collisions (circle-circle, circle-box, box-box via SAT), friction,
// restitution, pin / rope / spring joints with stress breakage, and sleeping.
// No external engine code is used anywhere in this game.

let nextBodyId = 1;
let nextJointId = 1;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld() {
  return {
    bodies: [], joints: [], particles: [],
    gravity: 1400, time: 0, shake: 0,
    stats: { collisions: 0, breaks: 0 },
    rng: mulberry32(1337),
  };
}

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    kind: opts.kind || 'box',
    shape: opts.shape || 'box',
    x: opts.x || 0, y: opts.y || 0,
    vx: opts.vx || 0, vy: opts.vy || 0,
    angle: opts.angle || 0, av: opts.av || 0,
    w: opts.w || 40, h: opts.h || 40, r: opts.r || 20,
    fixed: !!opts.fixed,
    density: opts.density ?? 1,
    restitution: opts.restitution ?? 0.25,
    friction: opts.friction ?? 0.45,
    color: opts.color || '#c98f4e',
    label: opts.label || '',
    asleep: false, sleepTimer: 0,
    removed: false,
    flash: 0,
  };
  const area = b.shape === 'circle' ? Math.PI * b.r * b.r : b.w * b.h;
  b.mass = b.fixed ? 0 : (area / 1000) * b.density;
  b.invMass = b.fixed ? 0 : 1 / b.mass;
  b.inertia = b.fixed ? 0 : (b.shape === 'circle'
    ? 0.5 * b.mass * b.r * b.r
    : (b.mass * (b.w * b.w + b.h * b.h)) / 12);
  b.invI = b.fixed ? 0 : 1 / b.inertia;
  return b;
}

export function addBody(world, body) { world.bodies.push(body); return body; }

export function makePin(a, b, ax, ay, bx, by, breakForce) {
  return {
    id: nextJointId++, type: 'pin', a, b,
    ax, ay, bx, by, // local anchor offsets
    rest: Math.hypot((b.x + bx) - (a.x + ax), (b.y + by) - (a.y + ay)),
    breakForce: breakForce ?? 9000, stress: 0, broken: false,
  };
}

export function makeRope(a, b, ax, ay, bx, by) {
  return {
    id: nextJointId++, type: 'rope', a, b, ax, ay, bx, by,
    rest: Math.hypot((b.x + bx) - (a.x + ax), (b.y + by) - (a.y + ay)),
    breakForce: Infinity, stress: 0, broken: false,
  };
}

export function makeSpring(a, b, ax, ay, bx, by, stiffness) {
  return {
    id: nextJointId++, type: 'spring', a, b, ax, ay, bx, by,
    rest: Math.hypot((b.x + bx) - (a.x + ax), (b.y + by) - (a.y + ay)),
    stiffness: stiffness ?? 0.12, breakForce: Infinity, stress: 0, broken: false,
  };
}

export function worldPoint(body, lx, ly) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function localPoint(body, wx, wy) {
  const dx = wx - body.x, dy = wy - body.y;
  const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function bodyVertices(body) {
  const hw = body.w / 2, hh = body.h / 2;
  return [
    worldPoint(body, -hw, -hh), worldPoint(body, hw, -hh),
    worldPoint(body, hw, hh), worldPoint(body, -hw, hh),
  ];
}

export function pointInBody(body, x, y) {
  if (body.shape === 'circle') {
    const dx = x - body.x, dy = y - body.y;
    return dx * dx + dy * dy <= body.r * body.r;
  }
  const p = localPoint(body, x, y);
  return Math.abs(p.x) <= body.w / 2 && Math.abs(p.y) <= body.h / 2;
}

export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (!b.fixed && !b.removed && pointInBody(b, x, y)) return b;
  }
  return null;
}

function wake(body) { body.asleep = false; body.sleepTimer = 0; }

function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x, ry = py - body.y;
  body.av += body.invI * (rx * iy - ry * ix);
  wake(body);
}

// ---- collisions ----

function collideCircles(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy), min = a.r + b.r;
  if (dist >= min || dist === 0) return null;
  const nx = dx / dist, ny = dy / dist;
  return { nx, ny, pen: min - dist, px: a.x + nx * a.r, py: a.y + ny * a.r };
}

function closestOnBox(box, x, y) {
  const p = localPoint(box, x, y);
  const cx = Math.max(-box.w / 2, Math.min(box.w / 2, p.x));
  const cy = Math.max(-box.h / 2, Math.min(box.h / 2, p.y));
  return worldPoint(box, cx, cy);
}

function collideCircleBox(circle, box) {
  const closest = closestOnBox(box, circle.x, circle.y);
  let dx = circle.x - closest.x, dy = circle.y - closest.y;
  let dist = Math.hypot(dx, dy);
  if (dist >= circle.r) {
    // Circle centre inside the box: push out along the smallest exit axis.
    const p = localPoint(box, circle.x, circle.y);
    if (Math.abs(p.x) > box.w / 2 || Math.abs(p.y) > box.h / 2) return null;
    const ex = box.w / 2 - Math.abs(p.x), ey = box.h / 2 - Math.abs(p.y);
    if (ex < ey) {
      const s = p.x >= 0 ? 1 : -1;
      const wp = worldPoint(box, s * box.w / 2, p.y);
      return { nx: s * Math.cos(box.angle), ny: s * Math.sin(box.angle), pen: ex + circle.r, px: wp.x, py: wp.y };
    }
    const s = p.y >= 0 ? 1 : -1;
    const wp = worldPoint(box, p.x, s * box.h / 2);
    return { nx: -s * Math.sin(box.angle), ny: s * Math.cos(box.angle), pen: ey + circle.r, px: wp.x, py: wp.y };
  }
  if (dist === 0) { dx = 0; dy = -1; dist = 1; }
  return { nx: dx / dist, ny: dy / dist, pen: circle.r - dist, px: closest.x, py: closest.y };
}

function projectBox(box, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const v of bodyVertices(box)) {
    const d = v.x * ax + v.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function pointInRotatedBox(box, x, y) {
  const p = localPoint(box, x, y);
  return Math.abs(p.x) <= box.w / 2 && Math.abs(p.y) <= box.h / 2;
}

function collideBoxes(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let bestOverlap = Infinity, bestAxis = null;
  for (const ax of axes) {
    const pa = projectBox(a, ax.x, ax.y), pb = projectBox(b, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) { bestOverlap = overlap; bestAxis = ax; }
  }
  // Normal must point from A to B.
  let nx = bestAxis.x, ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact point: average of the deepest vertices of each box inside the other.
  const pts = [];
  for (const v of bodyVertices(a)) if (pointInRotatedBox(b, v.x, v.y)) pts.push(v);
  for (const v of bodyVertices(b)) if (pointInRotatedBox(a, v.x, v.y)) pts.push(v);
  let px, py;
  if (pts.length > 0) {
    px = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    py = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  } else {
    px = (a.x + b.x) / 2; py = (a.y + b.y) / 2;
  }
  return { nx, ny, pen: bestOverlap, px, py };
}

function resolveContact(a, b, c) {
  const rvx = (b.vx - b.av * (c.py - b.y)) - (a.vx - a.av * (c.py - a.y));
  const rvy = (b.vy + b.av * (c.px - b.x)) - (a.vy + a.av * (c.px - a.x));
  const vn = rvx * c.nx + rvy * c.ny;
  const rax = c.px - a.x, ray = c.py - a.y;
  const rbx = c.px - b.x, rby = c.py - b.y;
  const rnA = rax * c.ny - ray * c.nx, rnB = rbx * c.ny - rby * c.nx;
  const kn = a.invMass + b.invMass + a.invI * rnA * rnA + b.invI * rnB * rnB;
  if (kn === 0) return;
  // Wake sleeping bodies on a real hit.
  if (vn < -30) { wake(a); wake(b); }
  if (vn < 0) {
    const e = vn < -120 ? Math.min(a.restitution, b.restitution) : 0;
    const jn = -(vn * (1 + e)) / kn;
    applyImpulse(a, -jn * c.nx, -jn * c.ny, c.px, c.py);
    applyImpulse(b, jn * c.nx, jn * c.ny, c.px, c.py);
    // Friction.
    const tx = -c.ny, ty = c.nx;
    const vt = rvx * tx + rvy * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kn;
    const maxF = Math.abs(jn) * mu;
    jt = Math.max(-maxF, Math.min(maxF, jt));
    applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
    applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
    if (vn < -160) a.flash = b.flash = 1;
  }
  // Positional correction (split by inverse mass).
  const totalInv = a.invMass + b.invMass;
  if (totalInv > 0) {
    const corr = Math.max(c.pen - 0.5, 0) * 0.8 / totalInv;
    a.x -= c.nx * corr * a.invMass; a.y -= c.ny * corr * a.invMass;
    b.x += c.nx * corr * b.invMass; b.y += c.ny * corr * b.invMass;
  }
}

function findContact(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircles(a, b);
  if (a.shape === 'circle') {
    const c = collideCircleBox(a, b);
    return c ? { nx: -c.nx, ny: -c.ny, pen: c.pen, px: c.px, py: c.py } : null;
  }
  if (b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxes(a, b);
}

// ---- joints ----

function solveJoint(j) {
  const { a, b } = j;
  if (a.removed || b.removed) return;
  const pa = worldPoint(a, j.ax, j.ay), pb = worldPoint(b, j.bx, j.by);
  let dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  const nx = dx / dist, ny = dy / dist;
  if (j.type === 'spring') {
    const stretch = dist - j.rest;
    const rvx = (b.vx - b.av * (pb.y - b.y)) - (a.vx - a.av * (pa.y - a.y));
    const rvy = (b.vy + b.av * (pb.x - b.x)) - (a.vy + a.av * (pa.x - a.x));
    const vn = rvx * nx + rvy * ny;
    const f = -j.stiffness * stretch - 0.02 * vn;
    applyImpulse(a, -f * nx, -f * ny, pa.x, pa.y);
    applyImpulse(b, f * nx, f * ny, pb.x, pb.y);
    return;
  }
  if (j.type === 'rope' && dist <= j.rest) return;
  const target = j.type === 'pin' ? j.rest : j.rest;
  const err = dist - target;
  // Velocity-level impulse with Baumgarte bias.
  const rvx = (b.vx - b.av * (pb.y - b.y)) - (a.vx - a.av * (pa.y - a.y));
  const rvy = (b.vy + b.av * (pb.x - b.x)) - (a.vy + a.av * (pa.x - a.x));
  const vn = rvx * nx + rvy * ny;
  const rax = pa.x - a.x, ray = pa.y - a.y;
  const rbx = pb.x - b.x, rby = pb.y - b.y;
  const rnA = rax * ny - ray * nx, rnB = rbx * ny - rby * nx;
  const k = a.invMass + b.invMass + a.invI * rnA * rnA + b.invI * rnB * rnB;
  if (k === 0) return;
  const bias = 0.2 * err / (1 / 60);
  const lambda = -(vn + bias) / k;
  j.stress = Math.max(j.stress * 0.9, Math.abs(lambda));
  applyImpulse(a, -lambda * nx, -lambda * ny, pa.x, pa.y);
  applyImpulse(b, lambda * nx, lambda * ny, pb.x, pb.y);
  // Positional correction for pins so structures hold their shape.
  if (j.type === 'pin') {
    const totalInv = a.invMass + b.invMass;
    if (totalInv > 0) {
      const corr = err * 0.5 / totalInv;
      a.x += nx * corr * a.invMass; a.y += ny * corr * a.invMass;
      b.x -= nx * corr * b.invMass; b.y -= ny * corr * b.invMass;
    }
  }
}

// ---- particles & explosions ----

export function spawnParticles(world, x, y, count, color, speed) {
  for (let i = 0; i < count; i++) {
    const a = world.rng() * Math.PI * 2;
    const s = (0.3 + world.rng() * 0.7) * (speed || 260);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120,
      life: 0.5 + world.rng() * 0.7, max: 1.2,
      size: 2 + world.rng() * 4, color,
    });
  }
}

export function explode(world, x, y, radius, power) {
  world.shake = Math.min(26, world.shake + 18);
  spawnParticles(world, x, y, 42, '#ff9a3c', 520);
  spawnParticles(world, x, y, 26, '#5b5b66', 340);
  spawnParticles(world, x, y, 18, '#ffd23c', 420);
  for (const b of world.bodies) {
    if (b.fixed || b.removed) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d < radius && d > 1) {
      const f = power * (1 - d / radius);
      b.vx += (dx / d) * f / b.mass;
      b.vy += (dy / d) * f / b.mass - 80;
      b.av += (world.rng() - 0.5) * 6;
      wake(b);
    }
  }
  // Break nearby pins outright.
  for (const j of world.joints) {
    if (j.broken || j.type !== 'pin') continue;
    const pa = worldPoint(j.a, j.ax, j.ay);
    if (Math.hypot(pa.x - x, pa.y - y) < radius * 0.7) {
      j.broken = true; world.stats.breaks++;
      spawnParticles(world, pa.x, pa.y, 8, '#ff5b4d', 200);
    }
  }
}

export function removeBody(world, body) {
  body.removed = true;
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
  world.bodies = world.bodies.filter((b) => b !== body);
  spawnParticles(world, body.x, body.y, 10, '#9aa3b2', 160);
}

export function stepWorld(world, dt) {
  world.time += dt;
  // Integrate.
  for (const b of world.bodies) {
    if (b.fixed || b.removed || b.asleep) continue;
    b.vy += world.gravity * dt;
    b.vx *= 0.999; b.vy *= 0.999; b.av *= 0.995;
    b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.av * dt;
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 3);
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.av) * 20;
    if (speed < 9) { b.sleepTimer += dt; if (b.sleepTimer > 1.4) b.asleep = true; }
    else b.sleepTimer = 0;
  }
  // Solve joints (several passes: pins must be stiff).
  for (let iter = 0; iter < 12; iter++) {
    for (const j of world.joints) {
      if (!j.broken) solveJoint(j);
    }
  }
  // Break over-stressed pins.
  for (const j of world.joints) {
    if (!j.broken && j.type === 'pin' && j.stress > j.breakForce) {
      j.broken = true; world.stats.breaks++;
      const pa = worldPoint(j.a, j.ax, j.ay);
      spawnParticles(world, pa.x, pa.y, 12, '#ff5b4d', 240);
      world.shake = Math.min(20, world.shake + 5);
    }
  }
  world.joints = world.joints.filter((j) => !j.broken);
  // Collisions (two passes for stability).
  for (let pass = 0; pass < 2; pass++) {
    const bs = world.bodies;
    for (let i = 0; i < bs.length; i++) {
      for (let k = i + 1; k < bs.length; k++) {
        const a = bs[i], b = bs[k];
        if (a.removed || b.removed) continue;
        if (a.asleep && b.asleep) continue;
        if (a.fixed && b.fixed) continue;
        // Broad phase: bounding circles.
        const rr = (a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2)
          + (b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx * dx + dy * dy > rr * rr) continue;
        const c = findContact(a, b);
        if (c) { resolveContact(a, b, c); world.stats.collisions++; }
      }
    }
  }
  // Particles.
  for (const p of world.particles) {
    p.life -= dt;
    p.vy += 900 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.98; p.vy *= 0.98;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  world.shake = Math.max(0, world.shake - dt * 40);
}
