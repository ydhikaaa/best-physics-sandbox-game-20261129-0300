// TUMBLEWORKS — render.js
// Drawing only: sky, textured ground, bodies with material detail, joints,
// particles, and the full HUD (toolbar, challenge card, stats, hints).
// Nothing here touches the simulation except reading it.

import { bodyVertices, worldPoint, mulberry32 } from './physics.js';
import { VIEW_W, VIEW_H, FLOOR_Y, CHALLENGES } from './world.js';

const TOOLS = [
  { id: 'grab', key: '1', name: 'Grab', glyph: '✋' },
  { id: 'beam', key: '2', name: 'Beam', glyph: '╱' },
  { id: 'plank', key: '3', name: 'Plank', glyph: '▬' },
  { id: 'wheel', key: '4', name: 'Wheel', glyph: '◉' },
  { id: 'ball', key: '5', name: 'Ball', glyph: '●' },
  { id: 'box', key: '6', name: 'Box', glyph: '▣' },
  { id: 'rope', key: '7', name: 'Rope', glyph: '∿' },
  { id: 'pin', key: '8', name: 'Pin', glyph: '⊙' },
  { id: 'bomb', key: '9', name: 'Bomb', glyph: '💣' },
  { id: 'eraser', key: '0', name: 'Erase', glyph: '⌫' },
];

export { TOOLS };

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const speckles = [];
  const rng = mulberry32(7);
  for (let i = 0; i < 260; i++) {
    speckles.push({ x: rng() * VIEW_W, y: FLOOR_Y + 6 + rng() * 66, r: 1 + rng() * 2.4, s: rng() });
  }
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    clouds.push({ x: rng() * VIEW_W, y: 60 + rng() * 150, w: 90 + rng() * 130, s: 4 + rng() * 7 });
  }
  const grass = [];
  for (let i = 0; i < 90; i++) {
    grass.push({ x: rng() * VIEW_W, h: 4 + rng() * 7 });
  }

  function drawSky(t) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#7ec3ee');
    g.addColorStop(0.55, '#bfe3f7');
    g.addColorStop(0.75, '#ffe9b8');
    g.addColorStop(1, '#f7cf8a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Sun with glow.
    const sg = ctx.createRadialGradient(1120, 110, 8, 1120, 110, 120);
    sg.addColorStop(0, 'rgba(255,244,180,0.95)');
    sg.addColorStop(0.35, 'rgba(255,224,120,0.55)');
    sg.addColorStop(1, 'rgba(255,224,120,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(990, -10, 260, 260);
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(1120, 110, 42, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of clouds) {
      const x = ((c.x + t * c.s) % (VIEW_W + 240)) - 120;
      ctx.beginPath();
      ctx.ellipse(x, c.y, c.w / 2, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(x + c.w * 0.22, c.y - 10, c.w / 3, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(x - c.w * 0.22, c.y - 6, c.w / 4, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#9db98a';
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    for (let x = 0; x <= VIEW_W; x += 40) {
      ctx.lineTo(x, FLOOR_Y - 70 - Math.sin(x * 0.006) * 34 - Math.sin(x * 0.013 + 2) * 16);
    }
    ctx.lineTo(VIEW_W, FLOOR_Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#86a878';
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    for (let x = 0; x <= VIEW_W; x += 40) {
      ctx.lineTo(x, FLOOR_Y - 30 - Math.sin(x * 0.009 + 5) * 20);
    }
    ctx.lineTo(VIEW_W, FLOOR_Y); ctx.closePath(); ctx.fill();
  }

  function drawGround(world) {
    // Textured dirt with a grassy top edge.
    ctx.fillStyle = '#7a5a38';
    for (const b of world.bodies) {
      if (b.kind !== 'ground') continue;
      ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    }
    ctx.fillStyle = '#6b4c2e';
    for (const s of speckles) {
      ctx.globalAlpha = 0.25 + s.s * 0.4;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Grass strip along the floor top (skip the canyon gap).
    ctx.fillStyle = '#5da24a';
    for (const b of world.bodies) {
      if (b.kind !== 'ground') continue;
      ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, 10);
    }
    ctx.strokeStyle = '#4c8a3e';
    ctx.lineWidth = 2;
    for (const g of grass) {
      // Only tufts standing on real ground (not over the canyon).
      const onGround = world.bodies.some((b) => b.kind === 'ground'
        && Math.abs(g.x - b.x) <= b.w / 2);
      if (!onGround) continue;
      ctx.beginPath();
      ctx.moveTo(g.x, FLOOR_Y + 2);
      ctx.lineTo(g.x - 2, FLOOR_Y - g.h);
      ctx.moveTo(g.x + 3, FLOOR_Y + 2);
      ctx.lineTo(g.x + 5, FLOOR_Y - g.h * 0.8);
      ctx.stroke();
    }
  }

  function drawBody(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.shape === 'circle') {
      if (b.kind === 'wheel') {
        ctx.fillStyle = '#23272e';
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3d4450';
        ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a94a6';
        ctx.lineWidth = 3;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * b.r * 0.6, Math.sin(a) * b.r * 0.6);
          ctx.stroke();
        }
        ctx.fillStyle = '#c8ccd4';
        ctx.beginPath(); ctx.arc(0, 0, b.r * 0.2, 0, Math.PI * 2); ctx.fill();
      } else {
        const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.1, 0, 0, b.r);
        g.addColorStop(0, shade(b.color, 1.35));
        g.addColorStop(1, shade(b.color, 0.75));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const hw = b.w / 2, hh = b.h / 2;
      ctx.fillStyle = b.color;
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw, -hh, b.w, b.h);
      if (b.kind === 'plank') {
        // Wood grain.
        ctx.strokeStyle = 'rgba(90,55,20,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -2); ctx.lineTo(hw - 4, -2);
        ctx.moveTo(-hw + 4, 3); ctx.lineTo(hw - 4, 3);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(-hw, -hh, b.w, 3);
      } else if (b.kind === 'crate') {
        ctx.strokeStyle = 'rgba(60,35,10,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-hw, -hh); ctx.lineTo(hw, hh);
        ctx.moveTo(hw, -hh); ctx.lineTo(-hw, hh);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(60,35,10,0.4)';
        ctx.lineWidth = 2;
        ctx.strokeRect(-hw + 5, -hh + 5, b.w - 10, b.h - 10);
      } else if (b.kind === 'platform') {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(-hw, -hh, b.w, 6);
        ctx.fillStyle = '#ffd23c';
        for (let x = -hw + 12; x < hw - 8; x += 28) {
          ctx.beginPath();
          ctx.moveTo(x, -hh + 2); ctx.lineTo(x + 10, -hh + 2);
          ctx.lineTo(x + 6, -hh + 12); ctx.lineTo(x - 4, -hh + 12);
          ctx.closePath(); ctx.fill();
        }
      } else if (b.kind === 'ramp') {
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(-hw, -hh, b.w, 4);
      }
      if (b.label === 'cargo') {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CARGO', 0, 5);
      }
    }
    ctx.restore();
    if (b.flash > 0) {
      ctx.save();
      ctx.globalAlpha = b.flash * 0.5;
      ctx.fillStyle = '#fff';
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      if (b.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
  }

  function drawJoint(j) {
    if (j.broken) return;
    const pa = worldPoint(j.a, j.ax, j.ay);
    const pb = worldPoint(j.b, j.bx, j.by);
    if (j.type === 'rope') {
      const sag = Math.max(0, (j.rest - Math.hypot(pb.x - pa.x, pb.y - pa.y)) * 0.4 + 8);
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + sag, pb.x, pb.y);
      ctx.stroke();
      return;
    }
    if (j.type === 'spring') {
      ctx.strokeStyle = '#4c9be8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      const n = 6;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const off = (i % 2 ? 8 : -8);
        const px = pa.x + (pb.x - pa.x) * t;
        const py = pa.y + (pb.y - pa.y) * t;
        const dx = pb.x - pa.x, dy = pb.y - pa.y;
        const len = Math.hypot(dx, dy) || 1;
        ctx.lineTo(px + (-dy / len) * off, py + (dx / len) * off);
      }
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      return;
    }
    // Pin: steel rivet + stress glow.
    const ratio = j.breakForce === Infinity ? 0 : j.stress / j.breakForce;
    if (ratio > 0.55) {
      const g = ctx.createRadialGradient(pa.x, pa.y, 2, pa.x, pa.y, 26);
      g.addColorStop(0, `rgba(255,60,40,${0.25 + ratio * 0.5})`);
      g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 26, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#d7dde8';
    ctx.strokeStyle = '#5b6470';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pa.x, pa.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5b6470';
    ctx.beginPath(); ctx.arc(pa.x, pa.y, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  function drawFlag(world, t) {
    if (!world.flag) return;
    const fx = world.flag.x, fy = world.flag.y;
    ctx.strokeStyle = '#5b6470';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 110); ctx.stroke();
    const wave = Math.sin(t * 4) * 6;
    ctx.fillStyle = '#58c96b';
    ctx.beginPath();
    ctx.moveTo(fx, fy - 110);
    ctx.quadraticCurveTo(fx + 28, fy - 112 + wave, fx + 56, fy - 104 + wave);
    ctx.quadraticCurveTo(fx + 28, fy - 96 + wave, fx, fy - 88);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('★', fx + 8, fy - 96);
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = `rgba(20,26,38,${alpha ?? 0.82})`;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill(); ctx.stroke();
  }

  function drawToolbar(state) {
    const x0 = 16, y0 = 14, cw = 104, ch = 44, gap = 6;
    panel(x0 - 8, y0 - 6, TOOLS.length * (cw + gap) - gap + 16, ch + 12, 0.85);
    TOOLS.forEach((tool, i) => {
      const x = x0 + i * (cw + gap);
      const active = state.tool === tool.id;
      ctx.fillStyle = active ? '#ffd23c' : 'rgba(255,255,255,0.12)';
      ctx.strokeStyle = active ? '#fff' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = active ? 2.5 : 1.5;
      ctx.beginPath(); ctx.roundRect(x, y0, cw, ch, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = active ? '#1a2233' : '#fff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${tool.glyph} ${tool.name}`, x + 10, y0 + 20);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = active ? '#5b4a1a' : 'rgba(255,255,255,0.65)';
      ctx.fillText(`key ${tool.key}`, x + 10, y0 + 36);
    });
  }

  function drawChallengeCard(world, state) {
    const ch = world.challenge;
    const x = 16, y = 76, w = 300;
    const done = state.challengeDone;
    panel(x, y, w, 128, 0.82);
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CHALLENGE', x + 14, y + 22);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(ch.name, x + 14, y + 48);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '13px sans-serif';
    wrapText(ch.blurb, x + 14, y + 68, w - 28, 17);
    ctx.fillStyle = done ? '#58c96b' : '#ffd23c';
    ctx.font = 'bold 13px sans-serif';
    wrapText(done ? '★ COMPLETE — nice build!' : `Goal: ${ch.goal}`, x + 14, y + 108, w - 28, 17);
    // Challenge switcher chips.
    let cx = x;
    for (const c of CHALLENGES) {
      const active = c.id === ch.id;
      ctx.fillStyle = active ? '#ffd23c' : 'rgba(255,255,255,0.14)';
      const w2 = 62 + c.name.length * 0; // fixed chips below
      void w2;
      ctx.beginPath(); ctx.roundRect(cx, y + 138, 68, 26, 7); ctx.fill();
      ctx.fillStyle = active ? '#1a2233' : '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.id === 'sandbox' ? 'Sandbox' : c.id === 'bridge' ? 'Bridge' : c.id === 'tower' ? 'Tower' : 'Vehicle', cx + 34, y + 156);
      cx += 76;
    }
  }

  function wrapText(text, x, y, maxW, lh) {
    const words = text.split(' ');
    let line = '', yy = y;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy); line = word; yy += lh;
      } else line = test;
    }
    ctx.fillText(line, x, yy);
  }

  function drawStats(world, state) {
    const x = VIEW_W - 266, y = 76, w = 250;
    panel(x, y, w, 96, 0.82);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Parts: ${world.bodies.filter((b) => !b.fixed).length}`, x + 14, y + 24);
    ctx.fillText(`Joints: ${world.joints.length}`, x + 130, y + 24);
    ctx.fillText(`FPS: ${state.fps}`, x + 14, y + 48);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(`Gravity: ${state.gravityLabel}`, x + 130, y + 48);
    ctx.fillStyle = state.paused ? '#ff9a3c' : '#58c96b';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(state.paused ? '❚❚ PAUSED (Space)' : '▶ RUNNING (Space to pause)', x + 14, y + 76);
  }

  function drawHints() {
    ctx.fillStyle = 'rgba(20,26,38,0.75)';
    ctx.beginPath(); ctx.roundRect(16, VIEW_H - 34, 640, 24, 8); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Drag to place · R rotate · G gravity · C clear · Del delete part · 1–0 tools · Space pause', 26, VIEW_H - 17);
  }

  function drawBanner(state) {
    if (!state.banner) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#fff';
    ctx.fillText(state.banner, VIEW_W / 2, 300);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#ffd23c';
    ctx.fillText(state.bannerSub || '', VIEW_W / 2, 336);
    ctx.restore();
  }

  function drawTitle(state) {
    if (!state.showTitle) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#fff';
    ctx.fillText('TUMBLEWORKS', VIEW_W / 2, 150);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffd23c';
    ctx.fillText('build it. break it. rebuild it.', VIEW_W / 2, 186);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('A physics sandbox — beams, wheels, ropes, pins, bombs and three challenges.', VIEW_W / 2, 214);
    ctx.restore();
  }

  function drawGhost(state) {
    const g = state.ghost;
    if (!g) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#ffd23c';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (g.shape === 'circle') {
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.stroke();
    } else if (g.line) {
      ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.lineTo(g.x, g.y); ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(g.x, g.y); ctx.rotate(g.angle || 0);
      ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
      ctx.restore();
    }
    ctx.restore();
  }

  function draw(world, state, t) {
    ctx.save();
    if (world.shake > 0.5) {
      const s = world.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    drawSky(t);
    drawGround(world);
    drawFlag(world, t);
    for (const b of world.bodies) {
      if (b.kind === 'ground' || b.kind === 'wall') continue;
      drawBody(b);
    }
    for (const j of world.joints) drawJoint(j);
    drawParticles(world);
    ctx.restore();
    drawToolbar(state);
    drawChallengeCard(world, state);
    drawStats(world, state);
    drawHints();
    drawGhost(state);
    drawBanner(state);
    drawTitle(state);
    // Vertices export for debugging (unused by the game itself).
    void bodyVertices;
  }

  return { draw };
}
