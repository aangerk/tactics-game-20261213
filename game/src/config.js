// Emberfall Tactics — classes, terrain, palette and tuning. Pure data, no DOM.

export const COLS = 12;
export const ROWS = 8;

// Terrain legend for the hand-drawn maps in maps.js.
// cost: movement points to enter (Infinity = impassable). def: damage soaked.
// avoid: hit-chance penalty for an attacker shooting into the tile.
// height: high ground (+hit, +damage, +1 range for bows). blocksSight: stops
// ranged line of sight. heal: HP restored at the start of the owner's phase.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, def: 0, avoid: 0, height: 0 },
  ',': { name: 'Ember Grass', cost: 1, def: 0, avoid: 5, height: 0 },
  'F': { name: 'Cinderwood', cost: 2, def: 2, avoid: 20, height: 0 },
  'H': { name: 'High Crag', cost: 2, def: 1, avoid: 10, height: 1 },
  '~': { name: 'Glasswater', cost: Infinity, def: 0, avoid: 0, height: 0 },
  'R': { name: 'Basalt Rock', cost: Infinity, def: 0, avoid: 0, height: 0, blocksSight: true },
  'T': { name: 'Banner Fort', cost: 1, def: 3, avoid: 15, height: 0, heal: 4 },
  'B': { name: 'Stone Bridge', cost: 1, def: 0, avoid: 0, height: 0 },
};

// Five player heroes, five enemy kinds. range is [min, max] in Manhattan tiles.
// ability: { name, cd (cooldown in own turns), kind: self|ally|enemy|tile,
//            range, blurb } — the effect itself lives in world.js.
export const CLASSES = {
  knight: {
    name: 'Knight', hero: 'Ser Branna', glyph: 'K', hp: 36, atk: 11, def: 5,
    move: 4, range: [1, 1], hit: 90, crit: 5, spd: 5, color: '#e8b34b', dark: '#8a5a1d',
    weapon: 'Oathblade', blurb: 'Armoured anchor. Holds the line, soaks blows.',
    ability: { name: 'Shieldwall', cd: 3, kind: 'self', range: 0,
      blurb: '+4 DEF to self and adjacent allies until your next turn.' },
  },
  archer: {
    name: 'Archer', hero: 'Tilo', glyph: 'A', hp: 26, atk: 10, def: 2,
    move: 5, range: [2, 3], hit: 88, crit: 15, spd: 8, color: '#7fc46a', dark: '#3d6b2f',
    weapon: 'Yew Longbow', blurb: 'Strikes from afar; high ground extends her reach.',
    ability: { name: 'Piercing Shot', cd: 3, kind: 'enemy', range: 3,
      blurb: 'Ignores cover and armour; +15 hit, +4 damage.' },
  },
  mage: {
    name: 'Pyromancer', hero: 'Odessa', glyph: 'M', hp: 24, atk: 12, def: 1,
    move: 4, range: [1, 2], hit: 85, crit: 10, spd: 6, color: '#e0653a', dark: '#7e2f16',
    weapon: 'Ember Staff', blurb: 'Fragile artillery. Sets the field alight.',
    ability: { name: 'Ember Nova', cd: 4, kind: 'tile', range: 3,
      blurb: 'Blasts a tile and its neighbours; survivors burn.' },
  },
  cleric: {
    name: 'Cleric', hero: 'Miren', glyph: 'C', hp: 28, atk: 7, def: 3,
    move: 5, range: [1, 2], hit: 85, crit: 5, spd: 7, color: '#e9e2cf', dark: '#9a8c66',
    weapon: 'Dawn Mace', blurb: 'Keeps the banner standing. Mend, then smite.',
    ability: { name: 'Mend', cd: 2, kind: 'ally', range: 3,
      blurb: 'Restore 16 HP to an ally within 3 tiles.' },
  },
  rogue: {
    name: 'Rogue', hero: 'Vex', glyph: 'V', hp: 27, atk: 10, def: 2,
    move: 6, range: [1, 1], hit: 92, crit: 25, spd: 10, color: '#9a7fd4', dark: '#4c3a78',
    weapon: 'Twin Fangs', blurb: 'Fastest feet on the field; crits from the flank.',
    ability: { name: 'Shadowstep', cd: 3, kind: 'tile', range: 4,
      blurb: 'Vanish and reappear on any free tile within 4.' },
  },
  raider: {
    name: 'Ash Raider', glyph: 'r', hp: 22, atk: 8, def: 2, move: 5,
    range: [1, 1], hit: 85, crit: 8, spd: 6, color: '#b0524a', dark: '#5e2723',
    weapon: 'Notched Axe', blurb: 'Hungry for plunder.',
    ability: { name: 'Reckless Swing', cd: 3, kind: 'enemy', range: 1,
      blurb: '+5 damage, -15 hit.' },
  },
  crossbow: {
    name: 'Crossbowman', glyph: 'x', hp: 19, atk: 8, def: 1, move: 4,
    range: [2, 3], hit: 86, crit: 10, spd: 5, color: '#a8763e', dark: '#5c3d1c',
    weapon: 'Iron Crossbow', blurb: 'Picks at your back line.',
    ability: { name: 'Piercing Shot', cd: 3, kind: 'enemy', range: 3,
      blurb: 'Ignores cover and armour; +15 hit, +4 damage.' },
  },
  hexer: {
    name: 'Hexer', glyph: 'h', hp: 18, atk: 10, def: 1, move: 4,
    range: [1, 2], hit: 84, crit: 8, spd: 6, color: '#5f8f8a', dark: '#2c4a47',
    weapon: 'Bone Charm', blurb: 'Curses that smoulder.',
    ability: { name: 'Ember Nova', cd: 4, kind: 'tile', range: 3,
      blurb: 'Blasts a tile and its neighbours; survivors burn.' },
  },
  brute: {
    name: 'Cinder Brute', glyph: 'b', hp: 36, atk: 11, def: 4, move: 4,
    range: [1, 1], hit: 82, crit: 10, spd: 3, color: '#8a4a3a', dark: '#47231a',
    weapon: 'Slag Maul', blurb: 'A wall that hits back.',
    ability: { name: 'Reckless Swing', cd: 3, kind: 'enemy', range: 1,
      blurb: '+5 damage, -15 hit.' },
  },
  warlord: {
    name: 'Warlord Kharz', glyph: 'W', hp: 48, atk: 12, def: 5, move: 5,
    range: [1, 1], hit: 88, crit: 15, spd: 7, color: '#c23b4e', dark: '#5e1420',
    weapon: 'Bannerbreaker', blurb: 'The hand that burned the valley.',
    ability: { name: 'Reckless Swing', cd: 2, kind: 'enemy', range: 1,
      blurb: '+5 damage, -15 hit.' },
  },
};

export const PLAYER_ROSTER = ['knight', 'archer', 'mage', 'cleric', 'rogue'];

export const SCORE = {
  kill: 150, bossKill: 600, missionClear: 500, perTurnUnderPar: 60,
  perSurvivor: 120, perHpLeft: 4, campaignClear: 1500,
};

export const PALETTE = {
  ink: '#f2e7d5', dim: '#b8a888', faint: '#7d715c',
  panel: 'rgba(24,18,14,0.92)', panelEdge: '#5a4632',
  gold: '#e8b34b', ember: '#e0653a', blood: '#c23b4e',
  moveBlue: 'rgba(84,150,255,0.30)', atkRed: 'rgba(255,84,84,0.40)',
  abilityGold: 'rgba(255,196,64,0.45)', healGreen: 'rgba(96,220,140,0.45)',
};
