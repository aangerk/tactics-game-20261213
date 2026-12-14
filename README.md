# Emberfall Tactics — five heroes, five fields of ash

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/aangerk/tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/aangerk/tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An original desktop-browser turn-based tactics game. Warlord Kharz burned the
valley and took its banner; you command the five who survived — Ser Branna the
Knight, Tilo the Archer, Odessa the Pyromancer, Miren the Cleric and Vex the
Rogue — across five hand-drawn battlefields: a burned ford, a cinderwood
ambush, your own captured banner fort, a glasswater crossing, and Kharz
himself on his ashen throne. Every battle is a 12×8 grid where terrain is a
weapon: cinderwood and banner forts give cover, high crags extend bow range
and sharpen every blow, basalt rock blocks sight, and impassable glasswater
forces both armies onto the bridges where it cuts the field.

See the bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and open
http://localhost:8080). No network request, no build step.

- **Click a hero** — blue tiles are movement (terrain costs apply, path
  preview follows the cursor), red-ringed foes can be struck, gold tiles are
  the hero's ability. Move and act in any order, once each per turn.
- **Forecast before you commit:** hovering a foe shows hit %, damage, crit %
  and the counterattack you would eat. Flanking (an ally opposite the foe)
  adds +20 crit; high ground adds hit and damage; cover subtracts both.
- **Abilities on cooldowns:** Shieldwall (+4 DEF to the line), Piercing Shot
  (ignores cover and armour), Ember Nova (blast + burn), Mend (heal 16),
  Shadowstep (teleport, then still strike).
- **Keys:** Tab next hero · 1 attack · 2 ability · 3 wait · E end turn ·
  T enemy danger zone · arrows/WASD + Enter to command by keyboard ·
  H help · R restart mission · M mute.
- **Seed:** `?seed=N` fixes every roll — the same seed replays the same war.

## How a campaign plays

1. **Five missions, rising pressure:** 5 raiders at the ford up to Kharz and
   his guard of brutes, hexers and crossbowmen, each map built around its
   terrain (bridges, sight-blocking rock, a healing banner tile).
2. **An enemy that thinks:** the AI scores every reachable tile × every
   action — expected damage, kills, focus fire on the wounded and on your
   cleric and mage, cover and height of the destination, counterattack risk,
   and how many of your weapons the tile stands inside. Hexers look for
   Ember Nova clusters; wounded units keep their distance.
3. **Growth between fields:** kills and hits grant XP; levels (+HP, +ATK,
   +DEF) persist across missions. Survivors mend fully between fields; the
   fallen are dragged back at 60% health.
4. **Score:** kills, the boss, clearing under par, heroes standing and HP
   left all pay. The turn-order strip up top always shows who is fastest
   and who is bleeding.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the kit's library.
- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  - `config.js` — ten classes (five heroes, five enemy kinds), terrain table,
    palette, scoring.
  - `maps.js` — the five hand-drawn missions.
  - `random.js` — the seeded RNG (mulberry32) every roll draws from.
  - `world.js` — the rules with no DOM: Dijkstra movement over terrain
    costs, line of sight, forecasts, counterattacks, abilities, burn/shield
    status, XP and levels, phase flow, and the AI evaluator that also drives
    the headless autoplay self-tests.
  - `render.js` — drawing only: procedural terrain, code-drawn unit figures,
    highlights, turn-order strip, unit card, forecast, battle log,
    title/help/end screens.
  - `audio.js` — WebAudio synth: an ember-drone chord loop and shaped
    combat sounds, generated in code (no audio files).
  - `shots.js` — the screenshot scenes (`?shot=cover|title|play|end`),
    reached by playing the real rules forward with the AI brain.
  - `main.js` — boot, mouse/keyboard input, the animation queue that replays
    logic events as motion, and campaign flow.
- `screenshots/` — four real renders of the game's own code: the Banner Fort
  mid-battle with danger zone and forecast up (cover), the title with the
  five heroes, the Burned Ford in turn 2, and the campaign victory.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a tiny static server for local play.

## Art & sound

All art is drawn in code on canvas — the heroes with their weapons, the
cinderwood pines, glasswater, banner forts, drifting embers — and every sound
is synthesized with WebAudio. No external images, fonts, or audio files; the
game says so on its title screen.

## Determinism & tests

The same seed always replays the same battle: hit, crit, damage variance and
AI tie-breaks all draw from one seeded stream. Verified locally: with the AI
brain playing the heroes too (no forecast-reading, no held-back reserves),
the full five-mission campaign is won on 9 of 24 tested seeds and mission I
12/12 standalone — a human commander should beat that rate — and `main.ts`
writes a byte-identical `dossier.json` on back-to-back runs.

## License

MIT — see `LICENSE`. Copyright (c) 2026 aangerk.
