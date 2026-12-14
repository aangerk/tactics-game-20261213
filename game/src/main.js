// Emberfall Tactics — boot, input, animation queue and campaign flow.
// Rules live in world.js, drawing in render.js; this file wires them to the
// player: mouse + keyboard, animated enemy phases, mission progression.

import { CLASSES } from './config.js';
import {
  abilityTargets, attackTargets, byId, carryOver, createBattle, doAbility,
  doAttack, doMove, endPlayerPhase, living, nextEnemy, reachable,
  runActivation, startPlayerPhase, threatTiles, unitAt,
} from './world.js';
import { BOARD, buttonRects, draw, tileAtPixel, tileCenter } from './render.js';
import { audio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261213;

let state;
const ui = {
  screen: 'title', // title | battle | help
  mode: 'command', // command | attack | ability
  hover: null, cursor: { x: 1, y: 3 }, threat: false,
  highlights: {}, visual: new Map(), deadFade: new Map(),
  floaters: [], particles: [], projectiles: [],
  banner: null, shake: 0, time: 0, frozen: false, showEnd: false,
  muted: false, busy: false,
  buttonEnabled(id) {
    if (!state || state.phase !== 'player' || state.result || ui.busy) return false;
    const sel = byId(state, state.selectedId);
    if (id === 'end') return true;
    if (!sel || sel.side !== 'player' || sel.acted) return false;
    if (id === 'attack') return attackTargets(state, sel).length > 0;
    if (id === 'ability') return sel.cd <= 0 && abilityTargets(state, sel).length > 0;
    return id === 'wait';
  },
};
const campaign = { missionIdx: 0, carry: null, score: 0, carryAtStart: null, scoreAtStart: 0 };

function syncVisuals() {
  for (const u of state.units) {
    if (anim?.kind === 'move' && anim.id === u.id) continue;
    const c = tileCenter(u.x, u.y);
    const lunge = anim?.kind === 'lunge' && anim.id === u.id ? anim.offset : { x: 0, y: 0 };
    ui.visual.set(u.id, { px: c.px + lunge.x, py: c.py + lunge.y });
  }
}

function refreshHighlights() {
  const hl = { move: null, targets: [], ability: [], threat: null, path: null };
  if (ui.threat && !state.result) hl.threat = threatTiles(state);
  const sel = byId(state, state.selectedId);
  if (sel?.alive && sel.side === 'player' && state.phase === 'player' && !state.result) {
    if (ui.mode === 'ability') {
      hl.ability = abilityTargets(state, sel);
    } else {
      if (!sel.moved && ui.mode === 'command') {
        hl.move = reachable(state, sel);
        hl.fromX = sel.x; hl.fromY = sel.y;
        if (ui.hover) hl.path = hl.move.get(ui.hover.x + ',' + ui.hover.y)?.path || null;
      }
      if (!sel.acted) hl.targets = attackTargets(state, sel);
    }
  }
  ui.highlights = hl;
}

function announce(text, color = '#ffd970') {
  ui.banner = { text, color, life: 1.5 };
  if (statusEl) statusEl.textContent = text;
}

function startMission(idx, carry, score) {
  campaign.missionIdx = idx;
  campaign.carryAtStart = carry; campaign.scoreAtStart = score;
  state = createBattle(seed, idx, carry, score);
  ui.screen = 'battle'; ui.mode = 'command'; ui.showEnd = false;
  ui.deadFade.clear(); ui.floaters = []; ui.particles = []; ui.projectiles = [];
  queue.length = 0; anim = null; ui.busy = false;
  const first = living(state, 'player')[0];
  state.selectedId = first?.id ?? null;
  syncVisuals(); refreshHighlights();
  announce(state.mission.name.toUpperCase());
  if (statusEl) statusEl.textContent = `${state.mission.name}. ${state.mission.objective}.`;
}

// ---- Animation queue ---------------------------------------------------------
// Logic applies instantly in world.js; events replay here as motion, so the
// player sees every step, shot and fall of the enemy phase.

const queue = [];
let anim = null;

function enqueue(events) {
  for (const e of events) queue.push(e);
  ui.busy = queue.length > 0 || !!anim;
}

function burst(px, py, color, n = 14, speed = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.9);
    ui.particles.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      r: 1.6 + Math.random() * 2.6, color, life: 0.55 + Math.random() * 0.4 });
  }
}
function floater(x, y, text, color, size = 21) {
  const c = tileCenter(x, y);
  ui.floaters.push({ x: c.px, y: c.py - 34, text, color, size, life: 1.15 });
}

function beginAnim(e) {
  const c = e.x !== undefined ? tileCenter(e.x, e.y) : null;
  switch (e.type) {
    case 'move': {
      audio.move();
      return { kind: 'move', id: e.id, path: e.path, teleport: e.teleport,
        t: 0, dur: e.teleport ? 0.34 : Math.max(0.16, (e.path.length - 1) * 0.13) };
    }
    case 'hit': {
      const from = byId(state, e.from);
      const fc = from ? tileCenter(from.x, from.y) : c;
      const ranged = Math.abs((from?.x ?? e.x) - e.x) + Math.abs((from?.y ?? e.y) - e.y) > 1;
      if (e.nova) { audio.nova(); ui.shake = 7; burst(c.px, c.py, '#ff9a4a', 26, 150); }
      else if (e.crit) { audio.crit(); ui.shake = 5; }
      else if (ranged) audio.swing(); else audio.hit();
      floater(e.x, e.y, `${e.dmg}${e.crit ? ' CRIT!' : ''}`,
        e.crit ? '#ffd970' : '#ff7a5e', e.crit ? 27 : 22);
      burst(c.px, c.py, e.burn ? '#ff9a4a' : '#e04a3a', e.crit ? 22 : 13);
      if (ranged && !e.nova && !e.burn) {
        return { kind: 'projectile', t: 0, dur: 0.3,
          x0: fc.px, y0: fc.py - 14, x1: c.px, y1: c.py - 10,
          color: from?.cls === 'mage' ? '#ff9a4a' : from?.cls === 'hexer' ? '#6ee6c8' : '#ffe9a8' };
      }
      if (from && from.id !== e.to) {
        const dx = Math.sign(e.x - from.x) * 17, dy = Math.sign(e.y - from.y) * 13;
        return { kind: 'lunge', id: from.id, t: 0, dur: 0.34, dx, dy, offset: { x: 0, y: 0 } };
      }
      return { kind: 'pause', t: 0, dur: 0.3 };
    }
    case 'miss':
      audio.miss(); floater(e.x, e.y, 'MISS', '#cfd8e4', 19);
      return { kind: 'pause', t: 0, dur: 0.34 };
    case 'heal':
      audio.heal(); floater(e.x, e.y, `+${e.dmg}`, '#7fe89a', 21);
      burst(c.px, c.py, '#7fe89a', 12, 55);
      return { kind: 'pause', t: 0, dur: 0.4 };
    case 'shield':
      audio.shield(); floater(e.x, e.y, '🛡 +4 DEF', '#bcd8ff', 16);
      return { kind: 'pause', t: 0, dur: 0.3 };
    case 'ability': {
      const u = byId(state, e.id);
      floater(u.x, u.y, `✦ ${e.name}`, '#e3d2ff', 18);
      if (e.name === 'Ember Nova') { /* sound on the hits */ }
      return { kind: 'pause', t: 0, dur: 0.42 };
    }
    case 'levelup':
      audio.levelup(); floater(e.x, e.y, 'LEVEL UP!', '#ffd970', 22);
      burst(c.px, c.py, '#ffd970', 20, 80);
      return { kind: 'pause', t: 0, dur: 0.5 };
    case 'death':
      audio.death(); ui.deadFade.set(e.id, 1);
      floater(e.x, e.y, 'FALLEN', '#f2e7d5', 18);
      burst(c.px, c.py, '#b8a888', 18, 70);
      return { kind: 'death', id: e.id, t: 0, dur: 0.55 };
    case 'end':
      if (e.result === 'lost') audio.defeat(); else audio.victory();
      return { kind: 'end', t: 0, dur: 0.9 };
    default:
      return { kind: 'pause', t: 0, dur: 0.1 };
  }
}

function updateAnims(dt) {
  // particles & floaters always drift
  for (const p of ui.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; p.life -= dt * 1.5;
  }
  ui.particles = ui.particles.filter((p) => p.life > 0);
  for (const f of ui.floaters) { f.y -= 34 * dt; f.life -= dt; }
  ui.floaters = ui.floaters.filter((f) => f.life > 0);
  if (ui.banner) ui.banner.life -= dt;
  ui.shake = Math.max(0, ui.shake - dt * 22);

  if (!anim && queue.length) anim = beginAnim(queue.shift());
  if (anim) {
    anim.t += dt;
    const k = Math.min(1, anim.t / anim.dur);
    if (anim.kind === 'move') {
      const pts = anim.path.map((p) => tileCenter(p.x, p.y));
      if (anim.teleport) {
        const a = pts[0], b = pts[pts.length - 1];
        if (k < 0.5) burst(a.px, a.py, '#cbb8ff', 3, 40);
        ui.visual.set(anim.id, { px: k < 0.5 ? a.px : b.px, py: k < 0.5 ? a.py : b.py });
        if (k >= 0.5) burst(b.px, b.py, '#cbb8ff', 3, 40);
      } else {
        const seg = Math.min(pts.length - 2, Math.floor(k * (pts.length - 1)));
        const local = k * (pts.length - 1) - seg;
        const a = pts[Math.max(0, seg)], b = pts[Math.min(pts.length - 1, seg + 1)];
        ui.visual.set(anim.id, {
          px: a.px + (b.px - a.px) * local,
          py: a.py + (b.py - a.py) * local - Math.sin(local * Math.PI) * 5,
        });
      }
    } else if (anim.kind === 'projectile') {
      const x = anim.x0 + (anim.x1 - anim.x0) * k;
      const y = anim.y0 + (anim.y1 - anim.y0) * k - Math.sin(k * Math.PI) * 26;
      ui.projectiles = [{ x, y, vx: (anim.x1 - anim.x0) / anim.dur,
        vy: (anim.y1 - anim.y0) / anim.dur, color: anim.color }];
    } else if (anim.kind === 'lunge') {
      const s = Math.sin(k * Math.PI);
      anim.offset = { x: anim.dx * s, y: anim.dy * s };
    } else if (anim.kind === 'death') {
      ui.deadFade.set(anim.id, 1 - k);
    }
    if (k >= 1) {
      if (anim.kind === 'projectile') ui.projectiles = [];
      if (anim.kind === 'end') ui.showEnd = true;
      anim = null;
      syncVisuals(); refreshHighlights();
    }
  }
  ui.busy = !!anim || queue.length > 0;

  // Phase machinery runs whenever the stage is clear.
  if (!ui.busy && ui.screen === 'battle' && !state.result) {
    if (state.phase === 'enemy') {
      const next = nextEnemy(state);
      if (next) enqueue(runActivation(state, next));
      else {
        enqueue(startPlayerPhase(state));
        announce(`TURN ${state.turn} — YOUR PHASE`, '#9fd48a');
        audio.turn();
        const first = living(state, 'player').find((u) => !u.acted);
        state.selectedId = first?.id ?? null;
        ui.mode = 'command'; refreshHighlights();
      }
    } else if (living(state, 'player').every((u) => u.acted)) {
      endTurn();
    }
  }
}

// ---- Player actions ------------------------------------------------------------

function select(unit) {
  state.selectedId = unit?.id ?? null;
  ui.mode = 'command';
  if (unit) { audio.select(); ui.cursor = { x: unit.x, y: unit.y }; }
  refreshHighlights();
}

function afterPlayerAction() {
  ui.mode = 'command';
  const sel = byId(state, state.selectedId);
  if (sel?.acted) {
    const next = living(state, 'player').find((u) => !u.acted);
    if (next) state.selectedId = next.id;
  }
  refreshHighlights();
}

function endTurn() {
  if (state.phase !== 'player' || state.result) return;
  announce(`ENEMY PHASE`, '#ff9a8a');
  enqueue(endPlayerPhase(state));
  refreshHighlights();
}

function pressButton(id) {
  if (!ui.buttonEnabled(id)) return;
  audio.unlock();
  const sel = byId(state, state.selectedId);
  if (id === 'end') { endTurn(); return; }
  if (id === 'wait') {
    sel.acted = true; sel.moved = true;
    afterPlayerAction(); return;
  }
  ui.mode = ui.mode === id ? 'command' : id;
  audio.select(); refreshHighlights();
}

function clickTile(tile) {
  if (state.phase !== 'player' || state.result || ui.busy) return;
  const sel = byId(state, state.selectedId);
  const clicked = unitAt(state, tile.x, tile.y);
  if (sel && ui.mode === 'ability') {
    const target = (ui.highlights.ability || []).find((t) => t.x === tile.x && t.y === tile.y);
    if (target) {
      enqueue(doAbility(state, sel, target));
      afterPlayerAction();
      return;
    }
  }
  if (sel && !sel.acted && clicked?.side === 'enemy' &&
      (ui.highlights.targets || []).some((t) => t.id === clicked.id)) {
    enqueue(doAttack(state, sel, clicked));
    afterPlayerAction();
    return;
  }
  if (clicked?.side === 'player') { select(clicked); return; }
  if (sel && !sel.moved && ui.mode === 'command') {
    const node = ui.highlights.move?.get(tile.x + ',' + tile.y);
    if (node && (node.x !== sel.x || node.y !== sel.y)) {
      enqueue(doMove(state, sel, node));
      ui.mode = 'command'; refreshHighlights();
      return;
    }
  }
  if (clicked?.side === 'enemy') { // inspect the foe
    state.selectedId = clicked.id; ui.mode = 'command'; refreshHighlights();
    return;
  }
  select(null);
}

function advanceFromEnd() {
  if (state.result === 'campaign') {
    campaign.carry = null; campaign.score = 0;
    startMission(0, null, 0);
  } else if (state.result === 'won') {
    startMission(campaign.missionIdx + 1, carryOver(state), state.score);
  } else if (state.result === 'lost') {
    startMission(campaign.missionIdx, campaign.carryAtStart, campaign.scoreAtStart);
  }
}

// ---- Input ---------------------------------------------------------------------

function toLogical(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height };
}

canvas.addEventListener('pointermove', (ev) => {
  const p = toLogical(ev);
  const tile = tileAtPixel(p.x, p.y);
  const changed = JSON.stringify(tile) !== JSON.stringify(ui.hover);
  ui.hover = tile;
  if (tile) ui.cursor = tile;
  if (changed) refreshHighlights();
});
canvas.addEventListener('pointerdown', (ev) => {
  audio.unlock();
  const p = toLogical(ev);
  if (ui.screen === 'title') { startMission(0, null, 0); return; }
  if (ui.screen === 'help') { ui.screen = 'battle'; return; }
  if (state.result && ui.showEnd && !ui.busy) { advanceFromEnd(); return; }
  for (const b of buttonRects())
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      pressButton(b.id); return;
    }
  const tile = tileAtPixel(p.x, p.y);
  if (tile) clickTile(tile);
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  audio.unlock();
  if (ui.screen === 'title') {
    if (k === 'enter' || k === ' ') startMission(0, null, 0);
    return;
  }
  if (k === 'h') { ui.screen = ui.screen === 'help' ? 'battle' : 'help'; return; }
  if (ui.screen === 'help') { if (k === 'escape') ui.screen = 'battle'; return; }
  if (state.result && ui.showEnd && !ui.busy) {
    if (k === 'enter' || k === ' ') advanceFromEnd();
    return;
  }
  if (k === 'm') { ui.muted = audio.toggleMute(); return; }
  if (k === 't') { ui.threat = !ui.threat; refreshHighlights(); return; }
  if (k === 'r') { startMission(campaign.missionIdx, campaign.carryAtStart, campaign.scoreAtStart); return; }
  if (state.phase !== 'player' || ui.busy) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ui.cursor = {
      x: Math.max(0, Math.min(11, ui.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(7, ui.cursor.y + moves[k][1])),
    };
    ui.hover = ui.cursor; refreshHighlights(); return;
  }
  if (k === 'enter' || k === ' ') { clickTile(ui.cursor); return; }
  if (k === 'escape') {
    if (ui.mode !== 'command') { ui.mode = 'command'; refreshHighlights(); }
    else select(null);
    return;
  }
  if (k === 'tab') {
    ev.preventDefault();
    const heroes = living(state, 'player').filter((u) => !u.acted);
    if (heroes.length) {
      const i = heroes.findIndex((u) => u.id === state.selectedId);
      select(heroes[(i + 1) % heroes.length]);
    }
    return;
  }
  if (k === '1') pressButton('attack');
  else if (k === '2') pressButton('ability');
  else if (k === '3') pressButton('wait');
  else if (k === 'e') pressButton('end');
});

// ---- Boot & loop -----------------------------------------------------------------

function resize() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.width = W; canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

const shot = params.get('shot');
if (shot) {
  const staged = stageShot(shot, seed);
  state = staged.state;
  Object.assign(ui, staged.ui);
  campaign.missionIdx = state.missionIdx;
  ui.frozen = true; ui.time = 2.35; ui.banner = null;
  syncVisuals(); refreshHighlights();
} else {
  state = createBattle(seed, 0);
  syncVisuals(); refreshHighlights();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!ui.frozen) {
    ui.time += dt;
    updateAnims(dt);
    syncVisuals();
  }
  draw(ctx, W, H, state, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
