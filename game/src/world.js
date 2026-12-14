// Emberfall Tactics — the rules. No DOM anywhere in this file: the same code
// runs the browser game, the screenshot staging and the headless self-tests.
//
// A battle is a sequence of phases. In the player phase each hero may move
// once and act once (attack, ability, or wait), in any order. Then the enemy
// phase activates each enemy once through the AI in this file. Combat is
// forecast before it is rolled: hit %, damage and crit % are shown to the
// player, and a defender who survives and can reach the attacker counters.

import { COLS, ROWS, TERRAIN, CLASSES, PLAYER_ROSTER, SCORE } from './config.js';
import { MISSIONS } from './maps.js';
import { makeRng } from './random.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(cls, side, x, y, carry) {
  const c = CLASSES[cls];
  const level = carry?.level ?? 1;
  const bonus = level - 1;
  return {
    id: nextId++, cls, side, x, y, level,
    name: side === 'player' ? c.hero : c.name,
    maxHp: c.hp + bonus * 3, hp: carry ? Math.min(c.hp + bonus * 3, carry.hp) : c.hp,
    atk: c.atk + bonus, def: c.def + Math.floor(bonus / 2),
    xp: carry?.xp ?? 0, cd: 0, shield: 0, burn: 0,
    moved: false, acted: false, alive: true,
  };
}

// carry: { [cls]: {level, xp, hp} } from the previous mission, or null.
export function createBattle(seed, missionIdx, carry = null, score = 0) {
  const m = MISSIONS[missionIdx];
  const state = {
    seed, missionIdx, mission: m, rng: makeRng(seed * 7919 + missionIdx * 104729 + 13),
    grid: m.map.map((row) => [...row]),
    units: [], turn: 1, phase: 'player', score,
    selectedId: null, mode: 'select', log: [], kills: 0, losses: 0,
    result: null, // 'won' | 'lost' | 'campaign'
  };
  PLAYER_ROSTER.forEach((cls, i) => {
    const [x, y] = m.player[i];
    state.units.push(makeUnit(cls, 'player', x, y, carry?.[cls]));
  });
  for (const [cls, x, y] of m.enemies) state.units.push(makeUnit(cls, 'enemy', x, y));
  log(state, `${m.name} — ${m.objective}.`);
  log(state, 'Your move, banner-bearer.');
  return state;
}

export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;
export const terrainAt = (state, x, y) => TERRAIN[state.grid[y][x]];
export const living = (state, side) => state.units.filter((u) => u.alive && u.side === side);

// Turn-order strip: everyone still standing, fastest first — the order the
// AI activates in, and a hint for who threatens whom.
export function turnOrder(state) {
  return state.units.filter((u) => u.alive)
    .sort((a, b) => CLASSES[b.cls].spd - CLASSES[a.cls].spd || a.id - b.id);
}

// Line of sight for ranged attacks: basalt rock blocks, nothing else does.
export function hasSight(state, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy, guard = 0;
  while ((x !== b.x || y !== b.y) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if ((x !== b.x || y !== b.y) && terrainAt(state, x, y).blocksSight) return false;
  }
  return true;
}

// Effective attack range from a tile: bows reach one tile farther downhill.
export function rangeFrom(state, unit, x, y) {
  const [lo, hi] = CLASSES[unit.cls].range;
  const bonus = hi >= 2 && terrainAt(state, x, y).height > 0 ? 1 : 0;
  return [lo, hi + bonus];
}

export function canHitFrom(state, unit, x, y, target) {
  const d = Math.abs(target.x - x) + Math.abs(target.y - y);
  const [lo, hi] = rangeFrom(state, unit, x, y);
  if (d < lo || d > hi) return false;
  return d <= 1 || hasSight(state, { x, y }, target);
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed
// through but not stopped on. Returns Map key -> {x, y, cost, path:[{x,y}...]}.
export function reachable(state, unit) {
  const budget = CLASSES[unit.cls].move;
  const best = new Map([[key(unit.x, unit.y),
    { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  const queue = [...best.values()];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (!isFinite(t.cost)) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Cannot end on an occupied tile (other than the start).
  for (const [k, node] of best) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles a unit could attack from where it stands right now.
export function attackTargets(state, unit) {
  return living(state, unit.side === 'player' ? 'enemy' : 'player')
    .filter((t) => canHitFrom(state, unit, unit.x, unit.y, t));
}

// Every tile an enemy could strike next phase — the danger zone overlay.
export function threatTiles(state) {
  const out = new Set();
  for (const e of living(state, 'enemy')) {
    for (const node of reachable(state, e).values()) {
      const [lo, hi] = rangeFrom(state, e, node.x, node.y);
      for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
        const d = Math.abs(x - node.x) + Math.abs(y - node.y);
        if (d >= lo && d <= hi) out.add(key(x, y));
      }
    }
  }
  return out;
}

// ---- Combat ---------------------------------------------------------------

function flanked(state, attacker, defender) {
  // An ally of the attacker on the opposite side of the defender: +crit.
  const ox = defender.x * 2 - attacker.x, oy = defender.y * 2 - attacker.y;
  if (Math.abs(ox - defender.x) + Math.abs(oy - defender.y) !== 1) return false;
  const u = inBounds(ox, oy) ? unitAt(state, ox, oy) : null;
  return !!u && u.side === attacker.side && u.id !== attacker.id;
}

// opts: { pierce, dmgBonus, hitBonus } from abilities.
export function forecast(state, attacker, defender, opts = {}) {
  const at = terrainAt(state, attacker.x, attacker.y);
  const dt = terrainAt(state, defender.x, defender.y);
  const heightEdge = at.height - dt.height;
  let hit = CLASSES[attacker.cls].hit + heightEdge * 10 + (opts.hitBonus || 0);
  if (!opts.pierce) hit -= dt.avoid;
  hit = Math.max(5, Math.min(100, hit));
  let dmg = attacker.atk + (opts.dmgBonus || 0) + Math.max(0, heightEdge) * 2;
  if (!opts.pierce) dmg -= defender.def + dt.def + (defender.shield > 0 ? 4 : 0);
  dmg = Math.max(1, dmg);
  let crit = CLASSES[attacker.cls].crit + (flanked(state, attacker, defender) ? 20 : 0);
  const counter = defender.alive && canHitFrom(state, defender, defender.x, defender.y, attacker)
    ? forecastPlain(state, defender, attacker) : null;
  return { hit, dmg, crit, counter };
}
function forecastPlain(state, attacker, defender) {
  const at = terrainAt(state, attacker.x, attacker.y);
  const dt = terrainAt(state, defender.x, defender.y);
  const hit = Math.max(5, Math.min(100,
    CLASSES[attacker.cls].hit + (at.height - dt.height) * 10 - dt.avoid));
  const dmg = Math.max(1, Math.round((attacker.atk - defender.def - dt.def -
    (defender.shield > 0 ? 4 : 0)) * 0.7));
  return { hit, dmg, crit: CLASSES[attacker.cls].crit };
}

function gainXp(state, unit, amount, events) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100 + (unit.level - 1) * 25) {
    unit.xp -= 100 + (unit.level - 1) * 25; unit.level++;
    unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    unit.atk += 1; if (unit.level % 2 === 0) unit.def += 1;
    log(state, `${unit.name} reaches level ${unit.level}!`);
    events.push({ type: 'levelup', id: unit.id, x: unit.x, y: unit.y });
  }
}

function strike(state, attacker, defender, opts, events, isCounter = false) {
  const f = isCounter ? forecastPlain(state, attacker, defender)
    : forecast(state, attacker, defender, opts);
  const hitRoll = state.rng.next() * 100;
  if (hitRoll >= f.hit) {
    log(state, `${attacker.name} ${isCounter ? 'counters and ' : ''}misses ${defender.name}.`);
    events.push({ type: 'miss', from: attacker.id, to: defender.id, x: defender.x, y: defender.y });
    return;
  }
  const crit = state.rng.chance(f.crit);
  const variance = state.rng.range(-1, 1);
  const dmg = Math.max(1, Math.round((f.dmg + variance) * (crit ? 1.6 : 1)));
  defender.hp -= dmg;
  log(state, `${attacker.name} ${isCounter ? 'counters ' : ''}hits ${defender.name} for ${dmg}${crit ? ' — CRITICAL!' : ''}.`);
  events.push({ type: 'hit', from: attacker.id, to: defender.id, x: defender.x, y: defender.y, dmg, crit });
  gainXp(state, attacker, crit ? 8 : 5, events);
  if (defender.hp <= 0 && defender.alive) {
    defender.hp = 0; defender.alive = false;
    events.push({ type: 'death', id: defender.id, x: defender.x, y: defender.y });
    log(state, `${defender.name} falls!`);
    gainXp(state, attacker, 30, events);
    if (defender.side === 'enemy') {
      state.kills++;
      state.score += defender.cls === 'warlord' ? SCORE.bossKill : SCORE.kill;
    } else state.losses++;
  }
}

// Attack + possible counter. Marks the attacker as having acted.
export function doAttack(state, attacker, defender, opts = {}) {
  const events = [];
  strike(state, attacker, defender, opts, events);
  if (defender.alive && attacker.alive &&
      canHitFrom(state, defender, defender.x, defender.y, attacker)) {
    strike(state, defender, attacker, {}, events, true);
  }
  attacker.acted = true;
  checkEnd(state, events);
  return events;
}

export function doMove(state, unit, node) {
  const events = [{ type: 'move', id: unit.id, path: node.path.map((p) => ({ ...p })) }];
  unit.x = node.x; unit.y = node.y; unit.moved = true;
  return events;
}

// ---- Abilities --------------------------------------------------------------

export function abilityTargets(state, unit) {
  const ab = CLASSES[unit.cls].ability;
  if (unit.cd > 0 || unit.acted) return [];
  const out = [];
  if (ab.kind === 'self') return [{ x: unit.x, y: unit.y, unit }];
  if (ab.kind === 'ally') {
    for (const u of living(state, unit.side))
      if (dist(unit, u) <= ab.range && u.hp < u.maxHp) out.push({ x: u.x, y: u.y, unit: u });
    return out;
  }
  if (ab.kind === 'enemy') {
    for (const u of living(state, unit.side === 'player' ? 'enemy' : 'player'))
      if (dist(unit, u) <= ab.range && (dist(unit, u) <= 1 || hasSight(state, unit, u)))
        out.push({ x: u.x, y: u.y, unit: u });
    return out;
  }
  // tile: Ember Nova wants enemies in the blast; Shadowstep wants free ground.
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    if (Math.abs(x - unit.x) + Math.abs(y - unit.y) > ab.range) continue;
    if (unit.cls === 'rogue') {
      if (!unitAt(state, x, y) && isFinite(terrainAt(state, x, y).cost) &&
          !(x === unit.x && y === unit.y)) out.push({ x, y });
    } else if (unitAt(state, x, y)?.side !== unit.side && unitAt(state, x, y)) {
      out.push({ x, y, unit: unitAt(state, x, y) });
    }
  }
  return out;
}

export function doAbility(state, unit, target) {
  const ab = CLASSES[unit.cls].ability;
  const events = [{ type: 'ability', id: unit.id, name: ab.name, x: target.x, y: target.y }];
  unit.cd = ab.cd; unit.acted = true;
  log(state, `${unit.name} uses ${ab.name}!`);
  if (unit.cls === 'knight') {
    for (const u of living(state, unit.side))
      if (dist(unit, u) <= 1) { u.shield = 2; events.push({ type: 'shield', id: u.id, x: u.x, y: u.y }); }
  } else if (unit.cls === 'cleric') {
    const t = target.unit;
    const healed = Math.min(16, t.maxHp - t.hp);
    t.hp += healed;
    events.push({ type: 'heal', id: t.id, x: t.x, y: t.y, dmg: healed });
    log(state, `${t.name} recovers ${healed} HP.`);
    gainXp(state, unit, 12, events);
  } else if (unit.cls === 'rogue') {
    events.push({ type: 'move', id: unit.id, path: [{ x: unit.x, y: unit.y }, { x: target.x, y: target.y }], teleport: true });
    unit.x = target.x; unit.y = target.y; unit.moved = true;
    unit.acted = false; // shadowstep sets up the strike — the act remains
    unit.cd = ab.cd;
  } else if (ab.kind === 'enemy') { // piercing / reckless
    const pierce = ab.name === 'Piercing Shot';
    events.push(...doAttack(state, unit, target.unit,
      pierce ? { pierce: true, dmgBonus: 4, hitBonus: 15 } : { dmgBonus: 5, hitBonus: -15 }));
    unit.acted = true;
    return events;
  } else { // Ember Nova: blast tile + neighbours, survivors burn
    const victims = state.units.filter((u) => u.alive &&
      Math.abs(u.x - target.x) + Math.abs(u.y - target.y) <= 1);
    for (const v of victims) {
      const dmg = Math.max(1, Math.round(unit.atk * 0.75) - Math.floor(v.def / 2) + state.rng.range(-1, 2));
      v.hp -= dmg;
      events.push({ type: 'hit', from: unit.id, to: v.id, x: v.x, y: v.y, dmg, crit: false, nova: true });
      log(state, `Ember Nova scorches ${v.name} for ${dmg}.`);
      if (v.hp <= 0 && v.alive) {
        v.hp = 0; v.alive = false;
        events.push({ type: 'death', id: v.id, x: v.x, y: v.y });
        log(state, `${v.name} falls!`);
        if (v.side === 'enemy') { state.kills++; state.score += v.cls === 'warlord' ? SCORE.bossKill : SCORE.kill; }
        else state.losses++;
        gainXp(state, unit, 30, events);
      } else if (v.side !== unit.side) v.burn = 2;
    }
    gainXp(state, unit, 10, events);
  }
  checkEnd(state, events);
  return events;
}

// ---- Phase flow -------------------------------------------------------------

function checkEnd(state, events) {
  if (state.result) return;
  if (living(state, 'enemy').length === 0) {
    const last = state.missionIdx === MISSIONS.length - 1;
    state.result = last ? 'campaign' : 'won';
    state.phase = 'over';
    const underPar = Math.max(0, state.mission.par - state.turn + 1);
    const survivors = living(state, 'player');
    const bonus = SCORE.missionClear + underPar * SCORE.perTurnUnderPar +
      survivors.length * SCORE.perSurvivor +
      survivors.reduce((s, u) => s + u.hp, 0) * SCORE.perHpLeft +
      (last ? SCORE.campaignClear : 0);
    state.score += bonus;
    state.clearBonus = bonus;
    log(state, last ? 'Kharz falls. The valley breathes again.' : 'Field won! The banner advances.');
    events.push({ type: 'end', result: state.result });
  } else if (living(state, 'player').length === 0) {
    state.result = 'lost'; state.phase = 'over';
    log(state, 'The banner falls in the ash.');
    events.push({ type: 'end', result: 'lost' });
  }
}

function phaseStart(state, side, events) {
  for (const u of living(state, side)) {
    u.moved = false; u.acted = false;
    if (u.cd > 0) u.cd--;
    if (u.shield > 0) u.shield--;
    const t = terrainAt(state, u.x, u.y);
    if (t.heal && u.hp < u.maxHp) {
      const healed = Math.min(t.heal, u.maxHp - u.hp);
      u.hp += healed;
      events.push({ type: 'heal', id: u.id, x: u.x, y: u.y, dmg: healed });
      log(state, `${u.name} mends ${healed} HP on the banner fort.`);
    }
    if (u.burn > 0) {
      u.burn--; u.hp -= 3;
      events.push({ type: 'hit', from: u.id, to: u.id, x: u.x, y: u.y, dmg: 3, crit: false, burn: true });
      log(state, `${u.name} burns for 3.`);
      if (u.hp <= 0 && u.alive) {
        u.hp = 0; u.alive = false;
        events.push({ type: 'death', id: u.id, x: u.x, y: u.y });
        log(state, `${u.name} succumbs to the flames!`);
        if (u.side === 'enemy') { state.kills++; state.score += SCORE.kill; } else state.losses++;
      }
    }
  }
  checkEnd(state, events);
}

// Player ends the phase; enemy activations then run one at a time through
// nextAiActivation so the browser can animate them and tests can step them.
export function endPlayerPhase(state) {
  const events = [];
  state.phase = 'enemy'; state.selectedId = null; state.mode = 'select';
  log(state, `— Enemy phase, turn ${state.turn} —`);
  phaseStart(state, 'enemy', events);
  return events;
}

export function startPlayerPhase(state) {
  const events = [];
  state.turn++; state.phase = 'player';
  log(state, `— Your phase, turn ${state.turn} —`);
  phaseStart(state, 'player', events);
  return events;
}

export function carryOver(state) {
  const carry = {};
  for (const u of state.units) {
    if (u.side !== 'player') continue;
    // Survivors mend fully between fields; the fallen are dragged back and
    // return at 60% health.
    carry[u.cls] = { level: u.level, xp: u.xp,
      hp: u.alive ? u.maxHp : Math.ceil(u.maxHp * 0.6) };
  }
  return carry;
}

// ---- AI ---------------------------------------------------------------------
// One evaluator drives the enemy phase and the headless autoplay (which plays
// the heroes with the same brain). It scores every reachable tile × every
// action from it: expected damage, kill bonus, focus on the wounded, cover
// and height of the destination, counterattack risk, and closing distance.

function evaluatePlan(state, unit, node, action) {
  let score = 0;
  const t = terrainAt(state, node.x, node.y);
  score += t.def * 3 + t.avoid * 0.12 + t.height * 6;
  const foes = living(state, unit.side === 'player' ? 'enemy' : 'player');
  const nearest = Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
  if (action?.kind === 'attack' || action?.kind === 'ability-enemy') {
    const ghost = { ...unit, x: node.x, y: node.y };
    const opts = action.opts || {};
    const f = forecast(state, ghost, action.target, opts);
    const expected = f.dmg * (f.hit / 100) * (1 + f.crit / 100 * 0.6);
    score += expected * 4;
    if (f.dmg >= action.target.hp) score += 90 + (action.target.cls === 'warlord' ? 200 : 0);
    score += (1 - action.target.hp / action.target.maxHp) * 25; // focus fire
    if (action.target.cls === 'cleric' || action.target.cls === 'mage') score += 6;
    if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 2.2;
    if (unit.hp <= 8 && f.counter && f.counter.dmg >= unit.hp) score -= 70;
  } else if (action?.kind === 'heal') {
    score += Math.min(14, action.target.maxHp - action.target.hp) * 4.5;
  } else if (action?.kind === 'nova') {
    score += action.value;
  } else if (action?.kind === 'shield') {
    score += action.value;
  } else {
    // No action from here: value closing on the enemy (or, for a wounded
    // cleric, keeping a respectful distance).
    score -= nearest * 7;
    if (unit.hp < unit.maxHp * 0.35) score += nearest * 4;
  }
  // Standing in everyone's sights is bad; a little danger-awareness.
  let danger = 0;
  for (const f of foes) {
    const d = Math.abs(f.x - node.x) + Math.abs(f.y - node.y);
    if (d <= CLASSES[f.cls].move + CLASSES[f.cls].range[1]) danger++;
  }
  score -= danger * (unit.hp < unit.maxHp * 0.4 ? 9 : 3.5);
  return score + state.rng.next() * 2; // seeded tie-break jitter
}

export function planActivation(state, unit) {
  const nodes = [...reachable(state, unit).values()];
  let best = null;
  const consider = (node, action) => {
    const s = evaluatePlan(state, unit, node, action);
    if (!best || s > best.score) best = { node, action, score: s };
  };
  const foes = living(state, unit.side === 'player' ? 'enemy' : 'player');
  for (const node of nodes) {
    consider(node, null);
    for (const foe of foes)
      if (canHitFrom(state, unit, node.x, node.y, foe))
        consider(node, { kind: 'attack', target: foe });
    if (unit.cd <= 0) {
      const ab = CLASSES[unit.cls].ability;
      if (ab.kind === 'enemy') {
        const opts = ab.name === 'Piercing Shot'
          ? { pierce: true, dmgBonus: 4, hitBonus: 15 } : { dmgBonus: 5, hitBonus: -15 };
        for (const foe of foes)
          if (Math.abs(foe.x - node.x) + Math.abs(foe.y - node.y) <= ab.range &&
              (Math.abs(foe.x - node.x) + Math.abs(foe.y - node.y) <= 1 ||
               hasSight(state, node, foe)))
            consider(node, { kind: 'ability-enemy', target: foe, opts });
      } else if (ab.kind === 'ally') {
        for (const ally of living(state, unit.side))
          if (ally.hp < ally.maxHp - 4 &&
              Math.abs(ally.x - node.x) + Math.abs(ally.y - node.y) <= ab.range)
            consider(node, { kind: 'heal', target: ally });
      } else if (ab.kind === 'self') {
        const near = living(state, unit.side)
          .filter((u) => Math.abs(u.x - node.x) + Math.abs(u.y - node.y) <= 1).length;
        const threatened = foes.some((f) => dist(f, node) <= 4);
        if (threatened) consider(node, { kind: 'shield', value: 18 + near * 14 });
      } else if (unit.cls !== 'rogue') { // Ember Nova tiles
        for (const foe of foes) {
          if (Math.abs(foe.x - node.x) + Math.abs(foe.y - node.y) > ab.range) continue;
          let value = 0;
          for (const u of state.units) {
            if (!u.alive || Math.abs(u.x - foe.x) + Math.abs(u.y - foe.y) > 1) continue;
            const dmg = Math.max(1, Math.round(unit.atk * 0.75) - Math.floor(u.def / 2));
            value += (u.side !== unit.side ? 1 : -1.4) *
              (Math.min(dmg, u.hp) * 4 + (dmg >= u.hp ? 80 : 0));
          }
          if (value > 30) consider(node, { kind: 'nova', target: foe, value });
        }
      }
    }
  }
  return best;
}

// Execute one AI activation (move + action). Returns animation events.
export function runActivation(state, unit) {
  const events = [];
  if (!unit.alive || state.result) return events;
  const plan = planActivation(state, unit);
  if (!plan) { unit.moved = unit.acted = true; return events; }
  if (plan.node.x !== unit.x || plan.node.y !== unit.y)
    events.push(...doMove(state, unit, plan.node));
  else unit.moved = true;
  const a = plan.action;
  if (!a) { unit.acted = true; return events; }
  if (a.kind === 'attack') events.push(...doAttack(state, unit, a.target));
  else if (a.kind === 'ability-enemy' || a.kind === 'heal' || a.kind === 'shield')
    events.push(...doAbility(state, unit, { x: a.target?.x ?? unit.x, y: a.target?.y ?? unit.y, unit: a.target ?? unit }));
  else if (a.kind === 'nova')
    events.push(...doAbility(state, unit, { x: a.target.x, y: a.target.y, unit: a.target }));
  unit.acted = true;
  return events;
}

// Next enemy still to act this phase, fastest first; null when phase is done.
export function nextEnemy(state) {
  return turnOrder(state).find((u) => u.side === 'enemy' && !u.acted) || null;
}

// Headless autoplay: heroes and enemies both run the AI brain until the
// battle ends. Used by the self-tests and the victory screenshot.
export function autoplayBattle(state, maxTurns = 60) {
  let guard = 0;
  while (!state.result && state.turn <= maxTurns && guard++ < 4000) {
    for (const u of turnOrder(state).filter((u) => u.side === 'player' && u.alive))
      if (!state.result) runActivation(state, u);
    if (state.result) break;
    endPlayerPhase(state);
    let e;
    while (!state.result && (e = nextEnemy(state))) runActivation(state, e);
    if (!state.result) startPlayerPhase(state);
  }
  return state;
}
