// TUMBLEWORKS — input.js
// Mouse + keyboard tools: grab/drag bodies, place beams, planks, wheels,
// balls, boxes, ropes, pins, bombs and the eraser. Dragging a beam between
// two points pins its ends to whatever it touches, so structures hold.

import {
  makeBody, addBody, makePin, makeRope, bodyAt, pointInBody,
  explode, removeBody, worldPoint,
} from './physics.js';
import { TOOLS } from './render.js';

export function createInput(canvas, world, hooks) {
  const state = {
    tool: 'beam',
    mouse: { x: 0, y: 0, down: false },
    dragStart: null,
    dragBody: null,
    dragOffset: { x: 0, y: 0 },
    pinFirst: null,
    ghost: null,
    rotate: 0,
  };

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function toolByKey(code) {
    const map = {
      Digit1: 'grab', Digit2: 'beam', Digit3: 'plank', Digit4: 'wheel',
      Digit5: 'ball', Digit6: 'box', Digit7: 'rope', Digit8: 'pin',
      Digit9: 'bomb', Digit0: 'eraser',
    };
    return map[code] || null;
  }

  function bodiesNear(x, y, radius) {
    return world.bodies.filter((b) => !b.fixed && !b.removed
      && Math.hypot(b.x - x, b.y - y) < radius + (b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2));
  }

  function pinPlankEnds(plank, x0, y0, x1, y1) {
    // Pin each end of a fresh plank/beam to any body it overlaps.
    for (const [ex, ey] of [[x0, y0], [x1, y1]]) {
      for (const b of bodiesNear(ex, ey, 26)) {
        if (b === plank) continue;
        const toLocal = (body, wx, wy) => {
          const dx = wx - body.x, dy = wy - body.y;
          const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
          return { x: dx * c - dy * s, y: dx * s + dy * c };
        };
        const ra = toLocal(plank, ex, ey);
        const rb = toLocal(b, ex, ey);
        world.joints.push(makePin(plank, b, ra.x, ra.y, rb.x, rb.y, 9000));
      }
    }
  }

  function placeAt(tool, x, y, x1, y1) {
    switch (tool) {
      case 'wheel':
        addBody(world, makeBody({ shape: 'circle', kind: 'wheel', x, y, r: 26, color: '#2e3440', density: 1.4, friction: 0.9, restitution: 0.15 }));
        break;
      case 'ball': {
        const colors = ['#e2574c', '#4c9be8', '#58c96b', '#e8b23c'];
        const c = colors[Math.floor(Math.random() * colors.length)];
        addBody(world, makeBody({ shape: 'circle', kind: 'ball', x, y, r: 20, color: c, density: 1, restitution: 0.55 }));
        break;
      }
      case 'box':
        addBody(world, makeBody({ shape: 'box', kind: 'box', x, y, w: 48, h: 48, angle: state.rotate, color: '#c98f4e', density: 1.1 }));
        break;
      case 'plank': {
        const len = 140;
        const ang = x1 !== undefined ? Math.atan2(y1 - y, x1 - x) : state.rotate;
        const cx = x1 !== undefined ? (x + x1) / 2 : x;
        const cy = y1 !== undefined ? (y + y1) / 2 : y;
        const plank = addBody(world, makeBody({ shape: 'box', kind: 'plank', x: cx, y: cy, w: len, h: 16, angle: ang, color: '#b07a3f', density: 0.8 }));
        if (x1 !== undefined) pinPlankEnds(plank, x, y, x1, y1);
        break;
      }
      case 'beam': {
        if (x1 === undefined) return;
        const len = Math.hypot(x1 - x, y1 - y);
        if (len < 24) return;
        const ang = Math.atan2(y1 - y, x1 - x);
        const beam = addBody(world, makeBody({
          shape: 'box', kind: 'plank', x: (x + x1) / 2, y: (y + y1) / 2,
          w: Math.min(420, len), h: 16, angle: ang, color: '#b07a3f', density: 0.8,
        }));
        pinPlankEnds(beam, x, y, x1, y1);
        break;
      }
      default: break;
    }
    hooks.sound('click');
  }

  function onDown(e) {
    const p = toWorld(e);
    state.mouse.down = true;
    state.mouse.x = p.x; state.mouse.y = p.y;
    hooks.sound('unlock');
    if (p.y < 60) return; // toolbar clicks are handled by main via click zones
    if (state.tool === 'grab') {
      const b = bodyAt(world, p.x, p.y);
      if (b) {
        state.dragBody = b;
        state.dragOffset = { x: b.x - p.x, y: b.y - p.y };
        b.asleep = false;
      }
      return;
    }
    if (state.tool === 'bomb') {
      explode(world, p.x, p.y, 240, 1400);
      hooks.sound('boom');
      return;
    }
    if (state.tool === 'eraser') {
      const b = bodyAt(world, p.x, p.y);
      if (b) removeBody(world, b);
      return;
    }
    if (state.tool === 'pin') {
      const b = bodyAt(world, p.x, p.y);
      if (!b) return;
      if (!state.pinFirst) {
        state.pinFirst = { body: b, x: p.x, y: p.y };
        hooks.sound('click');
      } else {
        const a = state.pinFirst;
        const toLocal = (body, wx, wy) => {
          const dx = wx - body.x, dy = wy - body.y;
          const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
          return { x: dx * c - dy * s, y: dx * s + dy * c };
        };
        const ra = toLocal(a.body, a.x, a.y);
        const rb = toLocal(b, p.x, p.y);
        world.joints.push(makePin(a.body, b, ra.x, ra.y, rb.x, rb.y, 9000));
        state.pinFirst = null;
        hooks.sound('click');
      }
      return;
    }
    if (state.tool === 'rope') {
      const b = bodyAt(world, p.x, p.y);
      if (!b) return;
      if (!state.pinFirst) {
        state.pinFirst = { body: b, x: p.x, y: p.y };
      } else {
        const a = state.pinFirst;
        const toLocal = (body, wx, wy) => {
          const dx = wx - body.x, dy = wy - body.y;
          const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
          return { x: dx * c - dy * s, y: dx * s + dy * c };
        };
        const ra = toLocal(a.body, a.x, a.y);
        const rb = toLocal(b, p.x, p.y);
        world.joints.push(makeRope(a.body, b, ra.x, ra.y, rb.x, rb.y));
        state.pinFirst = null;
        hooks.sound('click');
      }
      return;
    }
    if (state.tool === 'beam' || state.tool === 'plank') {
      state.dragStart = p;
      return;
    }
    // Instant-place tools.
    placeAt(state.tool, p.x, p.y);
  }

  function onMove(e) {
    const p = toWorld(e);
    state.mouse.x = p.x; state.mouse.y = p.y;
    if (state.dragBody) {
      const b = state.dragBody;
      const tx = p.x + state.dragOffset.x, ty = p.y + state.dragOffset.y;
      b.vx = (tx - b.x) * 12;
      b.vy = (ty - b.y) * 12;
      b.asleep = false;
      return;
    }
    if (state.dragStart && (state.tool === 'beam' || state.tool === 'plank')) {
      state.ghost = {
        shape: 'line', x0: state.dragStart.x, y0: state.dragStart.y, x: p.x, y: p.y,
      };
      return;
    }
    // Hover ghost for place tools.
    if (state.tool === 'wheel' || state.tool === 'ball') {
      state.ghost = { shape: 'circle', x: p.x, y: p.y, r: state.tool === 'wheel' ? 26 : 20 };
    } else if (state.tool === 'box') {
      state.ghost = { shape: 'box', x: p.x, y: p.y, w: 48, h: 48, angle: state.rotate };
    } else if (state.tool === 'plank') {
      state.ghost = { shape: 'box', x: p.x, y: p.y, w: 140, h: 16, angle: state.rotate };
    } else {
      state.ghost = null;
    }
  }

  function onUp(e) {
    const p = toWorld(e);
    state.mouse.down = false;
    if (state.dragBody) { state.dragBody.vx *= 0.3; state.dragBody.vy *= 0.3; state.dragBody = null; }
    if (state.dragStart && (state.tool === 'beam' || state.tool === 'plank')) {
      placeAt(state.tool, state.dragStart.x, state.dragStart.y, p.x, p.y);
      state.dragStart = null;
      state.ghost = null;
    }
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  window.addEventListener('keydown', (e) => {
    const tool = toolByKey(e.code);
    if (tool) { state.tool = tool; state.pinFirst = null; hooks.sound('click'); return; }
    if (e.code === 'KeyR') state.rotate += Math.PI / 8;
    if (e.code === 'KeyG') hooks.action('gravity');
    if (e.code === 'KeyC') hooks.action('clear');
    if (e.code === 'Space') { e.preventDefault(); hooks.action('pause'); }
    if (e.code === 'Delete' || e.code === 'Backspace') {
      const b = bodyAt(world, state.mouse.x, state.mouse.y);
      if (b) removeBody(world, b);
    }
    if (e.code === 'Digit1' && e.shiftKey) hooks.action('challenge:0');
  });

  return {
    state,
    setTool(id) { state.tool = id; state.pinFirst = null; },
    toolRects() {
      // Toolbar chip hit boxes in canvas coords (mirrors render.js layout).
      return TOOLS.map((t, i) => ({
        id: t.id, x: 16 + i * 110, y: 14, w: 104, h: 44,
      }));
    },
    challengeRects() {
      // Challenge switcher chips (mirrors render.js layout).
      const ids = ['sandbox', 'bridge', 'tower', 'vehicle'];
      return ids.map((id, i) => ({ id, x: 16 + i * 76, y: 76 + 138, w: 68, h: 26 }));
    },
    clickAt(x, y) {
      for (const r of this.toolRects()) {
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          this.setTool(r.id); return true;
        }
      }
      for (const r of this.challengeRects()) {
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          hooks.action(`challenge:${r.id}`); return true;
        }
      }
      return false;
    },
  };
}

export { pointInBody, worldPoint };
