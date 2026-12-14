// Screenshot scenes (?shot=cover|title|play|end). Every scene is a real
// battle state reached by playing the actual rules with the AI brain —
// nothing is mocked up for the camera. A small seed search picks a staging
// where the composition reads well (heroes standing, foes in reach).

import {
  attackTargets, carryOver, createBattle, endPlayerPhase, living,
  nextEnemy, runActivation, startPlayerPhase, autoplayBattle,
} from './world.js';
import { MISSIONS } from './maps.js';

function playRounds(state, rounds) {
  for (let r = 0; r < rounds && !state.result; r++) {
    for (const u of living(state, 'player')) if (!state.result) runActivation(state, u);
    if (state.result) break;
    endPlayerPhase(state);
    let e;
    while (!state.result && (e = nextEnemy(state))) runActivation(state, e);
    if (!state.result) startPlayerPhase(state);
  }
  return state;
}

// Find a mid-battle state: several heroes and foes standing, and a hero with
// a foe already in weapon range so move + attack highlights both show.
function midBattle(seed, missionIdx, rounds, preferred) {
  for (let s = seed; s < seed + 40; s++) {
    const state = playRounds(createBattle(s, missionIdx), rounds);
    if (state.result || state.phase !== 'player') continue;
    if (living(state, 'player').length < 4 || living(state, 'enemy').length < 3) continue;
    const hero = preferred
      .map((cls) => living(state, 'player').find((u) => u.cls === cls))
      .find((u) => u && u.hp > u.maxHp * 0.45 && attackTargets(state, u).length > 0);
    if (!hero) continue;
    const target = attackTargets(state, hero)[0];
    state.selectedId = hero.id;
    return { state, hero, target };
  }
  const state = playRounds(createBattle(seed, missionIdx), rounds);
  const hero = living(state, 'player')[0];
  state.selectedId = hero?.id ?? null;
  return { state, hero, target: hero ? attackTargets(state, hero)[0] : null };
}

export function stageShot(name, seed) {
  if (name === 'title') {
    return { state: createBattle(seed, 0), ui: { screen: 'title', mode: 'command' } };
  }
  if (name === 'end') {
    // A full campaign, carried mission to mission, until the banner rises.
    for (let s = seed; s < seed + 60; s++) {
      let carry = null, score = 0, state = null;
      for (let m = 0; m < MISSIONS.length; m++) {
        state = autoplayBattle(createBattle(s, m, carry, score));
        score = state.score; carry = carryOver(state);
        if (state.result === 'lost') break;
      }
      if (state.result === 'campaign' && living(state, 'player').length >= 3)
        return { state, ui: { screen: 'battle', mode: 'command', showEnd: true } };
    }
    const state = autoplayBattle(createBattle(seed, 0));
    return { state, ui: { screen: 'battle', mode: 'command', showEnd: true } };
  }
  if (name === 'play') {
    const { state, hero, target } = midBattle(seed, 0, 1, ['knight', 'rogue', 'archer']);
    return { state, ui: { screen: 'battle', mode: 'command', threat: false,
      hover: target ? { x: target.x, y: target.y } : { x: hero.x, y: hero.y },
      cursor: { x: hero.x, y: hero.y } } };
  }
  // cover: the Banner Fort, two rounds in, danger zone on, forecast up.
  const { state, hero, target } = midBattle(seed, 2, 2, ['archer', 'mage', 'knight', 'rogue']);
  return { state, ui: { screen: 'battle', mode: 'command', threat: true,
    hover: target ? { x: target.x, y: target.y } : { x: hero.x, y: hero.y },
    cursor: { x: hero.x, y: hero.y } } };
}
