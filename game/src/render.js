// Emberfall Tactics — all drawing. Canvas 2D, code-drawn art only:
// terrain, unit figures, panel, forecast, log, title/help/end screens.

import { COLS, ROWS, CLASSES, TERRAIN, PALETTE } from './config.js';
import { byId, forecast, key, living, terrainAt, turnOrder, unitAt } from './world.js';
import { tileHash } from './random.js';

export const BOARD = { x: 24, y: 100, tile: 68 };
export const PANEL = { x: 856, y: 100, w: 400, h: 612 };
export const tileCenter = (x, y) => ({
  px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});
export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

// Action buttons in the side panel; input.js hit-tests the same rects.
export function buttonRects() {
  const x = PANEL.x + 16, w = (PANEL.w - 44) / 2, y = 464, h = 38;
  return [
    { id: 'attack', label: '⚔ Attack  [1]', x, y, w, h },
    { id: 'ability', label: '✦ Ability  [2]', x: x + w + 12, y, w, h },
    { id: 'wait', label: '◷ Wait  [3]', x, y: y + h + 10, w, h },
    { id: 'end', label: '➤ End Turn  [E]', x: x + w + 12, y: y + h + 10, w, h },
  ];
}

const FONT = 'Georgia, "Times New Roman", serif';
function text(ctx, s, x, y, size, color, align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size, color, lh = size + 5) {
  ctx.font = `${size}px ${FONT}`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color); yy += lh; line = w;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy + lh;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- Terrain ---------------------------------------------------------------

const GROUND = {
  '.': ['#4a4033', '#54483a'], ',': ['#55502f', '#605a36'], F: ['#33402c', '#3b4a32'],
  H: ['#5d5142', '#6a5c4a'], '~': ['#2c4a5e', '#35607a'], R: ['#3d3a40', '#47434c'],
  T: ['#5e4a2c', '#6d5734'], B: ['#6b543a', '#7a6244'],
};

function drawTerrain(ctx, state, t) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = state.grid[y][x];
    const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile, s = BOARD.tile;
    const [c1, c2] = GROUND[ch];
    const g = ctx.createLinearGradient(px, py, px + s, py + s);
    g.addColorStop(0, (x + y) % 2 ? c1 : c2); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillRect(px, py, s, s);
    const h1 = tileHash(x, y, 1), h2 = tileHash(x, y, 2), h3 = tileHash(x, y, 3);
    if (ch === '.' || ch === ',') { // ash drifts / ember grass tufts
      ctx.strokeStyle = ch === ',' ? 'rgba(190,170,90,0.55)' : 'rgba(200,180,150,0.25)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 5; i++) {
        const gx = px + 8 + tileHash(x, y, 10 + i) * (s - 16);
        const gy = py + s - 8 - tileHash(x, y, 20 + i) * 14;
        ctx.beginPath(); ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + 2, gy - 7, gx + (h1 - 0.5) * 8, gy - 12); ctx.stroke();
      }
      if (ch === ',') { // drifting embers
        ctx.fillStyle = 'rgba(255,150,70,0.8)';
        const ex = px + ((h2 * s + t * 9) % s), ey = py + s - ((h3 * s + t * 14) % s);
        ctx.beginPath(); ctx.arc(ex, ey, 1.8, 0, 7); ctx.fill();
      }
    } else if (ch === 'F') { // cinderwood pines
      for (const [ox, oy, sc] of [[18, 44, 1], [42, 38, 1.25], [30, 56, 0.8]]) {
        const tx = px + ox + (h1 - 0.5) * 6, ty = py + oy;
        ctx.fillStyle = '#2c2118'; ctx.fillRect(tx - 2, ty - 8 * sc, 4, 9 * sc);
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = ['#24382a', '#2d4634', '#38543f'][i];
          const w = (26 - i * 6) * sc, yy = ty - 6 * sc - i * 11 * sc;
          ctx.beginPath(); ctx.moveTo(tx - w / 2, yy); ctx.lineTo(tx + w / 2, yy);
          ctx.lineTo(tx, yy - 16 * sc); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,140,60,0.75)'; // ember-lit tips
        ctx.beginPath(); ctx.arc(tx, ty - 6 * sc - 2 * 11 * sc - 14 * sc, 2, 0, 7); ctx.fill();
      }
    } else if (ch === 'H') { // high crag contours + peak
      ctx.strokeStyle = 'rgba(230,210,170,0.35)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(px + s / 2, py + s / 2 + 6, 26 - i * 8, 16 - i * 5, 0, Math.PI, 0);
        ctx.stroke();
      }
      ctx.fillStyle = '#7d6c55';
      ctx.beginPath(); ctx.moveTo(px + 16, py + 52); ctx.lineTo(px + 34, py + 18);
      ctx.lineTo(px + 52, py + 52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8ddc8';
      ctx.beginPath(); ctx.moveTo(px + 28, py + 30); ctx.lineTo(px + 34, py + 18);
      ctx.lineTo(px + 40, py + 30); ctx.lineTo(px + 34, py + 26); ctx.closePath(); ctx.fill();
      text(ctx, '▲', px + s - 11, py + 11, 11, 'rgba(255,220,150,0.9)', 'center');
    } else if (ch === '~') { // glasswater waves
      ctx.strokeStyle = 'rgba(170,220,240,0.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = py + 16 + i * 18, ph = t * 1.6 + h1 * 6 + i;
        ctx.beginPath();
        for (let wx = 4; wx <= s - 4; wx += 6)
          ctx.lineTo(px + wx, wy + Math.sin(ph + wx * 0.22) * 2.6);
        ctx.stroke();
      }
    } else if (ch === 'R') { // basalt rock
      ctx.fillStyle = '#55505c';
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 58); ctx.lineTo(px + 16, py + 26); ctx.lineTo(px + 34, py + 12);
      ctx.lineTo(px + 54, py + 30); ctx.lineTo(px + 60, py + 58); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6a6474';
      ctx.beginPath(); ctx.moveTo(px + 16, py + 26); ctx.lineTo(px + 34, py + 12);
      ctx.lineTo(px + 40, py + 40); ctx.lineTo(px + 24, py + 48); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,60,0.5)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(px + 34, py + 14); ctx.lineTo(px + 38, py + 34);
      ctx.lineTo(px + 34, py + 52); ctx.stroke();
    } else if (ch === 'T') { // banner fort
      ctx.strokeStyle = 'rgba(240,210,150,0.65)'; ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 6, py + 6, s - 12, s - 12);
      ctx.fillStyle = '#3a2c1c'; ctx.fillRect(px + 31, py + 8, 4, 44);
      const wave = Math.sin(t * 3 + h1 * 5) * 3;
      ctx.fillStyle = '#c23b4e';
      ctx.beginPath(); ctx.moveTo(px + 35, py + 9);
      ctx.quadraticCurveTo(px + 50, py + 12 + wave, px + 58, py + 17 + wave);
      ctx.quadraticCurveTo(px + 48, py + 23 + wave, px + 35, py + 26);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8b34b';
      ctx.beginPath(); ctx.arc(px + 44, py + 17 + wave * 0.6, 3.4, 0, 7); ctx.fill();
    } else if (ch === 'B') { // bridge planks
      ctx.strokeStyle = 'rgba(40,26,14,0.7)'; ctx.lineWidth = 2;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(px + 3, py + i * s / 5);
        ctx.lineTo(px + s - 3, py + i * s / 5); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,220,170,0.18)'; ctx.fillRect(px, py, s, 7); ctx.fillRect(px, py + s - 7, s, 7);
    }
  }
  // grid
  ctx.strokeStyle = 'rgba(20,14,10,0.55)'; ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath(); ctx.moveTo(BOARD.x + x * BOARD.tile, BOARD.y);
    ctx.lineTo(BOARD.x + x * BOARD.tile, BOARD.y + ROWS * BOARD.tile); ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(BOARD.x, BOARD.y + y * BOARD.tile);
    ctx.lineTo(BOARD.x + COLS * BOARD.tile, BOARD.y + y * BOARD.tile); ctx.stroke();
  }
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 3;
  ctx.strokeRect(BOARD.x - 2, BOARD.y - 2, COLS * BOARD.tile + 4, ROWS * BOARD.tile + 4);
}

// ---- Units -------------------------------------------------------------------

function drawFigure(ctx, unit, px, py, t, scale = 1) {
  const c = CLASSES[unit.cls];
  const bob = Math.sin(t * 2.4 + unit.id * 1.7) * 1.6;
  const big = unit.cls === 'brute' || unit.cls === 'warlord' ? 1.18 : 1;
  const s = scale * big;
  ctx.save(); ctx.translate(px, py + bob); ctx.scale(s, s);
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 22, 17, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#ffd970' : '#ff6a5e';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 22, 19, 7.5, 0, 0, 7); ctx.stroke();
  // cloak / body
  const grad = ctx.createLinearGradient(0, -18, 0, 22);
  grad.addColorStop(0, c.color); grad.addColorStop(1, c.dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-13, 22); ctx.quadraticCurveTo(-15, -6, -7, -14);
  ctx.lineTo(7, -14); ctx.quadraticCurveTo(15, -6, 13, 22);
  ctx.quadraticCurveTo(0, 17, -13, 22); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  // belt + chest emblem
  ctx.fillStyle = 'rgba(30,20,12,0.85)'; ctx.fillRect(-10, 7, 20, 4);
  ctx.fillStyle = unit.side === 'player' ? '#ffe9a8' : '#ffb3a0';
  ctx.beginPath(); ctx.arc(0, -3, 3.6, 0, 7); ctx.fill();
  // head + hair/helm
  ctx.fillStyle = '#eec39a';
  ctx.beginPath(); ctx.arc(0, -21, 8.4, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#241a12';
  ctx.beginPath(); ctx.arc(-3, -21, 1.3, 0, 7); ctx.arc(3, -21, 1.3, 0, 7); ctx.fill();
  const hair = { knight: '#c8ccd4', archer: '#5a3d22', mage: '#e0653a', cleric: '#e9e2cf',
    rogue: '#3a2c52', raider: '#4a2c1c', crossbow: '#6b4a2a', hexer: '#2c4a47',
    brute: '#33241c', warlord: '#1c1410' }[unit.cls];
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(0, -23.5, 8.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  if (unit.cls === 'knight') { // helm plume
    ctx.fillStyle = '#c23b4e';
    ctx.beginPath(); ctx.moveTo(-2, -31); ctx.quadraticCurveTo(8, -36, 13, -29);
    ctx.quadraticCurveTo(6, -29, -2, -28); ctx.closePath(); ctx.fill();
  }
  if (unit.cls === 'mage' || unit.cls === 'hexer') { // pointed hat
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.moveTo(-10, -26); ctx.lineTo(2, -46); ctx.lineTo(11, -26);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(-12, -28, 24, 3.4);
  }
  if (unit.cls === 'warlord') { // crown of slag
    ctx.fillStyle = '#e8b34b';
    ctx.beginPath();
    ctx.moveTo(-8, -27); ctx.lineTo(-8, -36); ctx.lineTo(-3, -30); ctx.lineTo(0, -38);
    ctx.lineTo(3, -30); ctx.lineTo(8, -36); ctx.lineTo(8, -27); ctx.closePath(); ctx.fill();
  }
  if (unit.cls === 'brute') { // horns
    ctx.strokeStyle = '#d8cbb2'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-7, -26); ctx.quadraticCurveTo(-16, -30, -15, -38); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -26); ctx.quadraticCurveTo(16, -30, 15, -38); ctx.stroke();
  }
  // weapons, drawn to the right hand
  ctx.lineCap = 'round';
  const steel = '#dfe6ee', wood = '#7a5636';
  if (unit.cls === 'knight' || unit.cls === 'warlord') {
    ctx.strokeStyle = steel; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(13, 4); ctx.lineTo(25, -16); ctx.stroke();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(17, 7); ctx.stroke();
    // shield on the left
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.moveTo(-20, -8); ctx.lineTo(-9, -8); ctx.lineTo(-9, 8);
    ctx.quadraticCurveTo(-14.5, 15, -20, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (unit.cls === 'archer' || unit.cls === 'crossbow') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(17, -4, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,210,0.85)'; ctx.lineWidth = 1.2;
    const bx = 17 + Math.cos(1.25) * 15, by = Math.sin(1.25) * 15;
    ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(12, -4); ctx.lineTo(bx, -4 + by); ctx.stroke();
    ctx.strokeStyle = steel; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(30, -4); ctx.stroke();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(19, -24); ctx.stroke();
    const glow = 0.65 + Math.sin(t * 4 + unit.id) * 0.35;
    ctx.fillStyle = unit.cls === 'mage' ? `rgba(255,140,60,${glow})` : `rgba(110,230,200,${glow})`;
    ctx.beginPath(); ctx.arc(19, -28, 5.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath(); ctx.arc(19, -28, 2.2, 0, 7); ctx.fill();
  } else if (unit.cls === 'cleric') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(13, 10); ctx.lineTo(21, -12); ctx.stroke();
    ctx.fillStyle = '#e8b34b';
    ctx.beginPath(); ctx.arc(22, -16, 6.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3d8'; ctx.fillRect(20.6, -21, 2.8, 10); ctx.fillRect(17, -17.4, 10, 2.8);
  } else if (unit.cls === 'rogue') {
    ctx.strokeStyle = steel; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(24, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(-23, -6); ctx.stroke();
  } else { // raider axe / brute maul
    ctx.strokeStyle = wood; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(13, 12); ctx.lineTo(22, -14); ctx.stroke();
    ctx.fillStyle = unit.cls === 'brute' ? '#5a4632' : steel;
    if (unit.cls === 'brute') { ctx.fillRect(15, -24, 16, 13); }
    else {
      ctx.beginPath(); ctx.moveTo(22, -20); ctx.quadraticCurveTo(34, -14, 31, -2);
      ctx.quadraticCurveTo(25, -8, 21, -8); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, ui, t) {
  const vis = ui.visual.get(unit.id) || { px: tileCenter(unit.x, unit.y).px, py: tileCenter(unit.x, unit.y).py };
  const alpha = ui.deadFade.get(unit.id);
  if (alpha !== undefined && alpha <= 0) return;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  if (unit.side === 'player' && unit.acted && state.phase === 'player' && !state.result)
    ctx.globalAlpha *= 0.55;
  drawFigure(ctx, unit, vis.px, vis.py, t);
  ctx.restore();
  if (!unit.alive) return;
  const { px, py } = vis;
  // HP bar
  const w = 46, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,8,6,0.78)'; ctx.fillRect(px - w / 2 - 1, py + 27, w + 2, 8);
  ctx.fillStyle = frac > 0.5 ? '#7fc46a' : frac > 0.25 ? '#e8b34b' : '#e04a3a';
  ctx.fillRect(px - w / 2, py + 28, w * frac, 6);
  text(ctx, `${unit.hp}`, px, py + 31.5, 9.5, '#fff8ea', 'center', true);
  // class glyph badge
  ctx.fillStyle = CLASSES[unit.cls].dark;
  ctx.beginPath(); ctx.arc(px - 24, py - 24, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#ffd970' : '#ff6a5e'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, CLASSES[unit.cls].glyph, px - 24, py - 23.5, 11, '#fff8ea', 'center', true);
  if (unit.side === 'player' && unit.level > 1)
    text(ctx, `Lv${unit.level}`, px + 25, py - 24, 10, '#ffd970', 'center', true);
  if (unit.shield > 0) text(ctx, '🛡', px + 25, py + 8, 13, '#bcd8ff', 'center');
  if (unit.burn > 0) text(ctx, '🔥', px - 25, py + 8, 12, '#ffb060', 'center');
  if (unit.cd > 0 && unit.side === 'player')
    text(ctx, `✦${unit.cd}`, px + 25, py - 10, 10, '#cbb8ff', 'center', true);
}

// ---- Panel -------------------------------------------------------------------

function statLine(ctx, label, value, x, y, w) {
  text(ctx, label, x, y, 13, PALETTE.dim);
  text(ctx, value, x + w, y, 13.5, PALETTE.ink, 'right', true);
}

function drawPanel(ctx, state, ui, t) {
  const { x, y, w, h } = PANEL;
  ctx.fillStyle = PALETTE.panel; roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  const ix = x + 16, iw = w - 32;
  text(ctx, state.mission.name, ix, y + 22, 20, PALETTE.gold, 'left', true);
  wrap(ctx, state.mission.objective, ix, y + 44, iw, 13.5, PALETTE.ink);
  const phaseLabel = state.result ? 'Battle over'
    : state.phase === 'player' ? `Turn ${state.turn} · YOUR PHASE` : `Turn ${state.turn} · ENEMY PHASE`;
  text(ctx, phaseLabel, ix, y + 70, 15, state.phase === 'player' ? '#9fd48a' : '#ff9a8a', 'left', true);
  text(ctx, `Score ${state.score}`, x + w - 16, y + 70, 15, PALETTE.ink, 'right', true);
  text(ctx, `Foes left ${living(state, 'enemy').length} · Heroes ${living(state, 'player').length}/5 · Par ${state.mission.par}`,
    ix, y + 90, 12.5, PALETTE.dim);

  // Selected / hovered unit card
  const focus = byId(state, state.selectedId) ||
    (ui.hover ? unitAt(state, ui.hover.x, ui.hover.y) : null);
  const cardY = y + 106;
  ctx.fillStyle = 'rgba(255,240,210,0.06)'; roundRect(ctx, ix, cardY, iw, 192, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(200,170,120,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  if (focus) {
    const c = CLASSES[focus.cls];
    drawFigure(ctx, focus, ix + 42, cardY + 52, t, 1.15);
    text(ctx, focus.name, ix + 84, cardY + 26, 19, PALETTE.ink, 'left', true);
    text(ctx, `${c.name} · Lv ${focus.level}${focus.side === 'enemy' ? ' · ENEMY' : ''}`,
      ix + 84, cardY + 48, 13, focus.side === 'enemy' ? '#ff9a8a' : '#9fd48a');
    // hp bar
    const bw = iw - 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(ix + 84, cardY + 60, bw, 13);
    ctx.fillStyle = focus.hp / focus.maxHp > 0.35 ? '#7fc46a' : '#e04a3a';
    ctx.fillRect(ix + 84, cardY + 60, bw * Math.max(0, focus.hp / focus.maxHp), 13);
    text(ctx, `HP ${focus.hp}/${focus.maxHp}`, ix + 84 + bw / 2, cardY + 66.5, 11.5, '#fff8ea', 'center', true);
    const colW = (iw - 24) / 2;
    statLine(ctx, 'ATK', `${focus.atk}`, ix + 12, cardY + 96, colW);
    statLine(ctx, 'DEF', `${focus.def}${focus.shield > 0 ? ' +4🛡' : ''}`, ix + 12 + colW + 24, cardY + 96, colW - 24);
    statLine(ctx, 'Move', `${c.move}`, ix + 12, cardY + 118, colW);
    statLine(ctx, 'Range', c.range[0] === c.range[1] ? `${c.range[0]}` : `${c.range[0]}–${c.range[1]}`,
      ix + 12 + colW + 24, cardY + 118, colW - 24);
    statLine(ctx, 'Hit / Crit', `${c.hit}% / ${c.crit}%`, ix + 12, cardY + 140, colW);
    statLine(ctx, 'Weapon', c.weapon, ix + 12 + colW + 24, cardY + 140, colW - 24);
    const ab = c.ability;
    text(ctx, `✦ ${ab.name}${focus.cd > 0 ? ` (ready in ${focus.cd})` : ''}`,
      ix + 12, cardY + 163, 13.5, focus.cd > 0 ? PALETTE.faint : '#cbb8ff', 'left', true);
    wrap(ctx, ab.blurb, ix + 12, cardY + 181, iw - 24, 12, PALETTE.dim);
  } else {
    text(ctx, 'Select a hero', ix + iw / 2, cardY + 60, 18, PALETTE.dim, 'center', true);
    wrap(ctx, 'Click a gold-ringed hero to see movement (blue), attacks (red) and ability (gold). Hover a foe for the combat forecast. Tab cycles heroes, T shows the enemy danger zone.',
      ix + 18, cardY + 96, iw - 36, 13, PALETTE.dim, 19);
  }

  // Forecast / terrain readout
  const fy = cardY + 206;
  const sel = byId(state, state.selectedId);
  const hoverUnit = ui.hover ? unitAt(state, ui.hover.x, ui.hover.y) : null;
  if (sel && hoverUnit && hoverUnit.side === 'enemy' && ui.mode !== 'select') {
    const opts = ui.mode === 'ability' && CLASSES[sel.cls].ability.name === 'Piercing Shot'
      ? { pierce: true, dmgBonus: 4, hitBonus: 15 }
      : ui.mode === 'ability' && CLASSES[sel.cls].ability.name === 'Reckless Swing'
        ? { dmgBonus: 5, hitBonus: -15 } : {};
    const f = forecast(state, sel, hoverUnit, opts);
    ctx.fillStyle = 'rgba(160,50,40,0.22)'; roundRect(ctx, ix, fy - 14, iw, 58, 8); ctx.fill();
    text(ctx, `⚔ ${sel.name} → ${hoverUnit.name}`, ix + 12, fy + 2, 14.5, '#ffb3a0', 'left', true);
    text(ctx, `Hit ${f.hit}% · DMG ${f.dmg} · Crit ${f.crit}%${f.dmg >= hoverUnit.hp ? ' · LETHAL' : ''}`,
      ix + 12, fy + 24, 14, PALETTE.ink, 'left', true);
    if (f.counter)
      text(ctx, `Counter: ${f.counter.hit}% for ${f.counter.dmg}`, ix + iw - 12, fy + 24, 13, '#ff9a8a', 'right');
  } else if (ui.hover) {
    const terr = terrainAt(state, ui.hover.x, ui.hover.y);
    const bits = [`${terr.name}`];
    if (isFinite(terr.cost)) bits.push(`move ${terr.cost}`); else bits.push('impassable');
    if (terr.def) bits.push(`+${terr.def} DEF`);
    if (terr.avoid) bits.push(`+${terr.avoid} avoid`);
    if (terr.height) bits.push('high ground: +hit/+dmg, bows +1 range');
    if (terr.heal) bits.push(`mends ${terr.heal} HP/turn`);
    if (terr.blocksSight) bits.push('blocks sight');
    text(ctx, bits.join(' · '), ix, fy + 6, 12.5, PALETTE.dim);
  }

  // Buttons
  for (const b of buttonRects()) {
    const enabled = ui.buttonEnabled(b.id);
    const active = (b.id === 'attack' && ui.mode === 'attack') ||
      (b.id === 'ability' && ui.mode === 'ability');
    ctx.fillStyle = active ? 'rgba(232,179,75,0.85)' : enabled ? 'rgba(255,240,210,0.13)' : 'rgba(255,240,210,0.04)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
    ctx.strokeStyle = active ? '#ffe9a8' : 'rgba(200,170,120,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 14.5,
      active ? '#2c1e0e' : enabled ? PALETTE.ink : PALETTE.faint, 'center', true);
  }

  // Battle log
  const ly = 568;
  text(ctx, 'Battle log', ix, ly, 13, PALETTE.gold, 'left', true);
  const lines = state.log.slice(-6);
  lines.forEach((line, i) => {
    const alpha = 0.45 + 0.55 * ((i + 1) / lines.length);
    ctx.globalAlpha = alpha;
    text(ctx, line.length > 52 ? line.slice(0, 51) + '…' : line, ix, ly + 20 + i * 19, 12.5, PALETTE.ink);
    ctx.globalAlpha = 1;
  });
}

// ---- Top bar: title + turn order --------------------------------------------

function drawTopBar(ctx, state, ui, t) {
  ctx.fillStyle = 'rgba(16,11,8,0.92)'; ctx.fillRect(0, 0, 1280, 88);
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 88); ctx.lineTo(1280, 88); ctx.stroke();
  text(ctx, 'EMBERFALL', 24, 30, 27, PALETTE.gold, 'left', true);
  text(ctx, 'T A C T I C S', 26, 60, 14, PALETTE.dim);
  // turn-order strip
  text(ctx, 'TURN ORDER →', 212, 22, 11, PALETTE.faint, 'left', true);
  const order = turnOrder(state);
  order.forEach((u, i) => {
    const cx = 232 + i * 52, cy = 56;
    ctx.fillStyle = CLASSES[u.cls].dark;
    ctx.beginPath(); ctx.arc(cx, cy, 19, 0, 7); ctx.fill();
    ctx.strokeStyle = u.side === 'player' ? '#ffd970' : '#ff6a5e';
    ctx.lineWidth = state.selectedId === u.id ? 3.4 : 1.8; ctx.stroke();
    if (u.side === 'player' && u.acted && state.phase === 'player') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(cx, cy, 19, 0, 7); ctx.fill();
    }
    if (state.selectedId === u.id) text(ctx, '▼', cx, cy - 27, 12, '#ffd970', 'center', true);
    text(ctx, CLASSES[u.cls].glyph, cx, cy - 4, 16, '#fff8ea', 'center', true);
    text(ctx, `${u.hp}`, cx, cy + 11, 10, '#ffe9a8', 'center', true);
    if (i < order.length - 1) text(ctx, '›', cx + 26, cy, 15, PALETTE.faint, 'center');
  });
  text(ctx, `Mission ${state.missionIdx + 1}/5`, 1256, 26, 15, PALETTE.ink, 'right', true);
  text(ctx, ui.muted ? 'M sound off' : 'M sound · H help', 1256, 52, 12.5, PALETTE.dim, 'right');
  text(ctx, `seed ${state.seed}`, 1256, 72, 11, PALETTE.faint, 'right');
}

// ---- Screens -------------------------------------------------------------------

function backdrop(ctx, W, H, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#191008'); g.addColorStop(0.55, '#2b1a10'); g.addColorStop(1, '#120b07');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // ember motes
  for (let i = 0; i < 70; i++) {
    const x = (tileHash(i, 3, 7) * W + t * (6 + tileHash(i, 4, 7) * 14)) % W;
    const y = H - ((tileHash(i, 5, 7) * H + t * (12 + tileHash(i, 6, 7) * 22)) % H);
    ctx.fillStyle = `rgba(255,${130 + Math.floor(tileHash(i, 7, 7) * 80)},60,${0.25 + tileHash(i, 8, 7) * 0.5})`;
    ctx.beginPath(); ctx.arc(x, y, 1 + tileHash(i, 9, 7) * 2.2, 0, 7); ctx.fill();
  }
  // distant ridge
  ctx.fillStyle = 'rgba(10,6,4,0.85)';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 80)
    ctx.lineTo(x, H - 90 - tileHash(x, 1, 11) * 130);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}

function drawTitle(ctx, W, H, state, ui, t) {
  backdrop(ctx, W, H, t);
  text(ctx, 'EMBERFALL', W / 2, 128, 84, PALETTE.gold, 'center', true);
  text(ctx, 'T A C T I C S', W / 2, 186, 30, PALETTE.ink, 'center', true);
  text(ctx, 'Five heroes. Five fields of ash. One banner to raise again.',
    W / 2, 228, 19, PALETTE.dim, 'center');
  // hero line-up on a ridge
  const heroes = state.units.filter((u) => u.side === 'player');
  heroes.forEach((u, i) => {
    const px = W / 2 + (i - 2) * 150, py = 352;
    drawFigure(ctx, u, px, py, t, 1.7);
    text(ctx, u.name, px, py + 62, 17, PALETTE.ink, 'center', true);
    text(ctx, CLASSES[u.cls].name, px, py + 84, 13.5, PALETTE.dim, 'center');
  });
  const lines = [
    'Click a hero — blue tiles move, red foes can be struck, gold is the ability.',
    'Forests and forts give cover, high crags extend bow range, rock blocks sight.',
    'Forecasts show hit / damage / crit and the counterattack before you commit.',
    'Keys: Tab next hero · 1 attack · 2 ability · 3 wait · E end turn · T danger zone · H help',
  ];
  lines.forEach((s, i) => text(ctx, s, W / 2, 500 + i * 27, 16, PALETTE.ink, 'center'));
  const pulse = 0.75 + Math.sin(t * 3) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Click or press Enter to take the field', W / 2, 634, 22, '#ffd970', 'center', true);
  ctx.globalAlpha = 1;
  text(ctx, 'An original game — all art drawn in code, all sound synthesized. No external assets.',
    W / 2, 684, 13, PALETTE.faint, 'center');
}

function drawHelp(ctx, W, H, t) {
  ctx.fillStyle = 'rgba(8,5,3,0.82)'; ctx.fillRect(0, 0, W, H);
  const x = 190, y = 56, w = 900, h = 608;
  ctx.fillStyle = PALETTE.panel; roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'How to command the banner', W / 2, y + 38, 28, PALETTE.gold, 'center', true);
  const colL = x + 36, colR = x + w / 2 + 18;
  text(ctx, 'THE FIVE HEROES', colL, y + 84, 15, PALETTE.gold, 'left', true);
  ['knight', 'archer', 'mage', 'cleric', 'rogue'].forEach((cls, i) => {
    const c = CLASSES[cls], yy = y + 116 + i * 62;
    text(ctx, `${c.glyph}  ${c.hero} the ${c.name}`, colL, yy, 16, PALETTE.ink, 'left', true);
    wrap(ctx, `${c.blurb} ✦ ${c.ability.name}: ${c.ability.blurb}`,
      colL + 22, yy + 22, w / 2 - 70, 12.5, PALETTE.dim, 16);
  });
  text(ctx, 'TERRAIN & RULES', colR, y + 84, 15, PALETTE.gold, 'left', true);
  const rules = [
    'Cinderwood (F): move 2, +2 DEF, +20 avoid.',
    'High Crag (▲): +1 DEF, high ground +10 hit, +2 DMG, bows +1 range.',
    'Banner Fort: +3 DEF, +15 avoid, mends 4 HP each turn.',
    'Glasswater & Basalt Rock: impassable; rock blocks sight.',
    'Each hero moves once and acts once per turn, any order.',
    'Defenders counter if they survive and can reach you.',
    'Flank a foe (ally opposite) for +20 crit. Kills grant XP;',
    'levels persist across missions, the fallen return at half HP.',
    'Abilities cool down over turns — the ✦ pip counts them.',
  ];
  rules.forEach((s, i) => text(ctx, '· ' + s, colR, y + 116 + i * 26, 13.5, PALETTE.ink));
  text(ctx, 'CONTROLS', colR, y + 372, 15, PALETTE.gold, 'left', true);
  const keys = [
    'Mouse: click hero → click blue tile / red foe / gold ability tile.',
    'Arrows/WASD move the cursor, Enter confirms, Esc cancels.',
    'Tab next hero · 1/2/3 attack/ability/wait · E end turn.',
    'T danger zone · R restart mission · M mute · H this help.',
  ];
  keys.forEach((s, i) => wrap(ctx, s, colR, y + 400 + i * 34, w / 2 - 54, 13.5, PALETTE.ink, 17));
  text(ctx, 'Press H or Esc to return to the field', W / 2, y + h - 30, 15, '#ffd970', 'center', true);
}

function drawEnd(ctx, W, H, state, ui, t) {
  const won = state.result !== 'lost';
  ctx.fillStyle = won ? 'rgba(30,20,4,0.66)' : 'rgba(20,4,4,0.72)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 330, y = 150, w = 660, h = 420;
  ctx.fillStyle = PALETTE.panel; roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = won ? PALETTE.gold : PALETTE.blood; ctx.lineWidth = 2.6; ctx.stroke();
  const title = state.result === 'campaign' ? 'THE BANNER RISES'
    : won ? 'FIELD WON' : 'THE BANNER FALLS';
  text(ctx, title, W / 2, y + 62, 44, won ? PALETTE.gold : '#ff8a7a', 'center', true);
  const sub = state.result === 'campaign'
    ? 'Kharz is ash on the wind. The valley is yours again.'
    : won ? `${state.mission.name} is yours. The heroes mend and march on.`
      : 'The ash takes another banner. Rally and try the field again.';
  wrap(ctx, sub, x + 60, y + 108, w - 120, 16.5, PALETTE.ink, 22);
  const rows = [
    ['Turns taken', `${state.turn} (par ${state.mission.par})`],
    ['Foes felled', `${state.kills}`],
    ['Heroes standing', `${living(state, 'player').length}/5`],
    ...(won ? [['Clear bonus', `+${state.clearBonus || 0}`]] : []),
    ['Score', `${state.score}`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 90, y + 176 + i * 36, 17, PALETTE.dim);
    text(ctx, v, x + w - 90, y + 176 + i * 36, 17, PALETTE.ink, 'right', true);
  });
  // survivors, named
  const standing = living(state, 'player');
  const fallen = state.units.filter((u) => u.side === 'player' && !u.alive);
  if (standing.length)
    text(ctx, standing.map((u) => u.name).join(' · ') +
      (fallen.length ? `   —   fell: ${fallen.map((u) => u.name).join(', ')}` : ''),
      W / 2, y + h - 138, 14.5, PALETTE.dim, 'center');
  standing.forEach((u, i, arr) => {
    drawFigure(ctx, u, W / 2 + (i - (arr.length - 1) / 2) * 92, y + h - 96, t, 0.92);
  });
  const prompt = state.result === 'campaign' ? 'Press Enter for a new campaign'
    : won ? 'Press Enter / click for the next mission' : 'Press Enter / click to retry the mission';
  const pulse = 0.75 + Math.sin(t * 3) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  ' + prompt, W / 2, y + h - 38, 19, '#ffd970', 'center', true);
  ctx.globalAlpha = 1;
}

// ---- Main draw -----------------------------------------------------------------

export function draw(ctx, W, H, state, ui) {
  const t = ui.time;
  if (ui.screen === 'title') { drawTitle(ctx, W, H, state, ui, t); return; }
  backdrop(ctx, W, H, t * 0.4);
  ctx.save();
  if (ui.shake > 0) ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  drawTerrain(ctx, state, t);

  // highlights
  const hl = ui.highlights;
  const fillTile = (x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(BOARD.x + x * BOARD.tile + 2, BOARD.y + y * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
  };
  if (hl.threat) for (const k of hl.threat) {
    const [x, y] = k.split(',').map(Number);
    fillTile(x, y, 'rgba(255,60,50,0.15)');
  }
  if (hl.move) for (const node of hl.move.values()) {
    if (node.x === hl.fromX && node.y === hl.fromY) continue;
    fillTile(node.x, node.y, PALETTE.moveBlue);
    const { px, py } = tileCenter(node.x, node.y);
    ctx.fillStyle = 'rgba(220,238,255,0.9)';
    ctx.beginPath(); ctx.arc(px, py, 3.4, 0, 7); ctx.fill();
  }
  for (const target of hl.targets || []) {
    fillTile(target.x, target.y, PALETTE.atkRed);
    const { px, py } = tileCenter(target.x, target.y);
    ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(px, py, 26 + Math.sin(t * 5) * 2.4, 0, 7); ctx.stroke();
  }
  for (const target of hl.ability || []) {
    const heal = CLASSES[byId(state, state.selectedId)?.cls]?.ability.kind === 'ally';
    fillTile(target.x, target.y, heal ? PALETTE.healGreen : PALETTE.abilityGold);
    const { px, py } = tileCenter(target.x, target.y);
    ctx.strokeStyle = heal ? '#5ad98a' : '#ffc440'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(px, py, 24 + Math.sin(t * 5) * 2.4, 0, 7); ctx.stroke();
  }
  // path preview
  if (hl.path && hl.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.setLineDash([7, 6]); ctx.beginPath();
    hl.path.forEach((p, i) => {
      const { px, py } = tileCenter(p.x, p.y);
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // cursor + hover
  const cursor = ui.hover || ui.cursor;
  if (cursor && state.phase === 'player' && !state.result) {
    ctx.strokeStyle = '#fff3d8'; ctx.lineWidth = 2.6;
    ctx.strokeRect(BOARD.x + cursor.x * BOARD.tile + 2, BOARD.y + cursor.y * BOARD.tile + 2,
      BOARD.tile - 4, BOARD.tile - 4);
  }
  const sel = byId(state, state.selectedId);
  if (sel?.alive) {
    const vis = ui.visual.get(sel.id) || tileCenter(sel.x, sel.y);
    ctx.strokeStyle = '#ffd970'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(vis.px, vis.py + 22, 24 + Math.sin(t * 4) * 2.5, 10, 0, 0, 7);
    ctx.stroke();
  }

  // units, back row first
  const sorted = [...state.units].sort((a, b) => a.y - b.y);
  for (const u of sorted) if (u.alive || ui.deadFade.has(u.id)) drawUnit(ctx, state, u, ui, t);

  // projectiles
  for (const p of ui.projectiles) {
    ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
    ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, 7); ctx.fill();
  }
  // particles
  for (const p of ui.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat text
  for (const f of ui.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `bold ${f.size}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(10,6,3,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawTopBar(ctx, state, ui, t);
  drawPanel(ctx, state, ui, t);

  // bottom hint strip
  ctx.fillStyle = 'rgba(16,11,8,0.88)';
  ctx.fillRect(BOARD.x, 656, COLS * BOARD.tile, 52);
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.6;
  ctx.strokeRect(BOARD.x, 656, COLS * BOARD.tile, 52);
  const hint = state.result ? 'Battle over — see the banner panel.'
    : state.phase === 'enemy' ? 'Enemy phase — hold the line…'
    : ui.mode === 'attack' ? 'Choose a red-ringed foe to strike. Esc to cancel.'
    : ui.mode === 'ability' ? 'Choose a gold-ringed target for the ability. Esc to cancel.'
    : sel ? `${sel.name}: click a blue tile to move, a red foe to attack, or use the panel buttons.`
    : 'Click a hero to command. Tab cycles · T danger zone · E end turn · H help.';
  text(ctx, hint, BOARD.x + 16, 682, 15, PALETTE.ink);

  // phase banner
  if (ui.banner && ui.banner.life > 0) {
    const a = Math.min(1, ui.banner.life * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(12,8,5,0.72)';
    ctx.fillRect(0, 300, 840, 92);
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 300); ctx.lineTo(840, 300);
    ctx.moveTo(0, 392); ctx.lineTo(840, 392); ctx.stroke();
    text(ctx, ui.banner.text, 420, 346, 40, ui.banner.color, 'center', true);
    ctx.globalAlpha = 1;
  }
  if (ui.screen === 'help') drawHelp(ctx, W, H, t);
  if (state.result && ui.showEnd) drawEnd(ctx, W, H, state, ui, t);
}
