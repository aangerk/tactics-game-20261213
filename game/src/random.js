// Seeded RNG (mulberry32). Every roll in the game — hit, crit, damage
// variance, AI tie-breaks — draws from one stream, so a seed replays a battle.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(this.next() * n); },
    range(lo, hi) { return lo + this.int(hi - lo + 1); },
    pick(arr) { return arr[this.int(arr.length)]; },
    chance(pct) { return this.next() * 100 < pct; },
    state() { return a >>> 0; },
  };
}

// Small deterministic hash for per-tile decoration (grass tufts, tree shapes):
// the same tile always grows the same way, with no stored art.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
