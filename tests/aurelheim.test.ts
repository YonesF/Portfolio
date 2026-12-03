/**
 * Regression & fairness tests for Realm II — Aurelheim.
 * Verifies asset integrity, King Aldric's crimson-eyed noble art, all 5 outdoor
 * areas & physics bounds, all 4 Corrupted Royal Order enemies, and King Aldric's
 * 3-phase scripted historical defeat mechanics.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodePNG } from '../scripts/lib/png-decode.ts';
import { FRAMES } from '../src/generated/atlas.ts';
import { AURELHEIM_FRAMES } from '../src/generated/aurelheim-atlas.ts';
import { buildAurelheim, AURELHEIM_REGIONS, AURELHEIM_BARRICADES, AURELHEIM_TIMED_GATE } from '../src/game/aurelheim/world.ts';
import { RoyalSwordsman, RoyalSentinel, DawnArcher, GildedChampion } from '../src/game/aurelheim/foes.ts';
import { KingAldric, ALDRIC_MAX_HP, ALDRIC_PHASE2_HP, ALDRIC_FINAL_HP, ALDRIC_PATIENCE } from '../src/game/aurelheim/aldric.ts';
import type { Foe } from '../src/game/combat/foes.ts';
import { Cell, moveBody, type Body, type TileMap } from '../src/game/engine/physics.ts';
import type { World } from '../src/game/combat/types.ts';

const T = 16;
const DT = 1 / 60;
const area = buildAurelheim();
const auAtlas = decodePNG(readFileSync(new URL('../public/art/aurelheim-atlas.png', import.meta.url)));

function auMap(): TileMap {
  const cell = (c: number, r: number): Cell => {
    const ch = area.tiles[r][c];
    if ('#PMRBKTG'.includes(ch)) return Cell.Solid;
    if (ch === '=') return Cell.OneWay;
    return Cell.Air;
  };
  return { cols: area.cols, rows: area.rows, size: T, cell };
}

function makeWorld(player: Body): World & {
  hits: number[];
  projectiles: Array<{ kind: string; crimson?: boolean }>;
  beams: Array<{ x: number; crimson?: boolean }>;
  runes: Array<{ x: number; crimson?: boolean }>;
  barks: string[];
} {
  const map = auMap();
  const at = (x: number, y: number): Cell => {
    const c = Math.floor(x / T);
    const r = Math.floor(y / T);
    if (c < 0 || c >= map.cols || r >= map.rows) return Cell.Solid;
    if (r < 0) return Cell.Air;
    return map.cell(c, r);
  };
  const hits: number[] = [];
  const projectiles: Array<{ kind: string; crimson?: boolean }> = [];
  const beams: Array<{ x: number; crimson?: boolean }> = [];
  const runes: Array<{ x: number; crimson?: boolean }> = [];
  const barks: string[] = [];
  return {
    time: 0,
    map,
    player,
    reduced: false,
    playerActive: true,
    solidAt: (x, y) => at(x, y) === Cell.Solid,
    groundAt: (x, y) => at(x, y) !== Cell.Air,
    hurtPlayer: (dmg) => void hits.push(dmg),
    shove: () => {},
    burst: () => {},
    shake: () => {},
    stop: () => {},
    sfx: () => {},
    drop: () => {},
    shock: () => {},
    spawnProjectile: (p) => void projectiles.push(p),
    spawnBeam: (x, _y, _d, crimson) => void beams.push({ x, crimson }),
    spawnRune: (x, _y, _d, crimson) => void runes.push({ x, crimson }),
    spawnSlash: () => {},
    bark: (_x, _y, text) => void barks.push(text),
    hits,
    projectiles,
    beams,
    runes,
    barks,
  };
}

const playerAt = (x: number, feetY = 12 * T): Body => ({ x: x - 5, y: feetY - 22, w: 10, h: 22, vx: 0, vy: 0, grounded: true });

function drawnReach(key: string): number {
  const f = AURELHEIM_FRAMES[key];
  assert.ok(f, `missing Aurelheim frame ${key}`);
  let maxX = -1;
  for (let y = 0; y < f[3]; y++)
    for (let x = 0; x < f[2]; x++) if (auAtlas.data[((f[1] + y) * auAtlas.w + f[0] + x) * 4 + 3] > 0) maxX = Math.max(maxX, x);
  return maxX + 1 - f[2] / 2;
}

test('Feilheim portal frames and Aurelheim separate lazy assets exist and decode cleanly', () => {
  for (let i = 0; i < 4; i++) assert.ok(FRAMES[`prop.portal.${i}`], `missing prop.portal.${i}`);
  assert.ok(FRAMES['glow.portal'], 'missing glow.portal');
  for (const name of ['aurelheim-sky.png', 'aurelheim-far.png', 'aurelheim-mid.png', 'aurelheim-palace.png', 'aurelheim-atlas.png']) {
    const img = decodePNG(readFileSync(new URL(`../public/art/${name}`, import.meta.url)));
    assert.ok(img.w > 100 && img.h > 100, `${name} should be valid non-empty PNG`);
  }
  // Verify King Aldric sprite contains glowing crimson eye pixels, white beard pixels, and golden crown pixels!
  const f = AURELHEIM_FRAMES['aldric.idle.0'];
  assert.ok(f, 'missing aldric.idle.0');
  let crimsonPixels = 0;
  let ivoryPixels = 0;
  let goldPixels = 0;
  for (let y = 0; y < f[3]; y++) {
    for (let x = 0; x < f[2]; x++) {
      const idx = ((f[1] + y) * auAtlas.w + f[0] + x) * 4;
      const [r, g, b, a] = [auAtlas.data[idx], auAtlas.data[idx + 1], auAtlas.data[idx + 2], auAtlas.data[idx + 3]];
      if (a < 128) continue;
      if (r > 160 && g < 100 && b < 120) crimsonPixels++;
      if (r > 235 && g > 230 && b > 215) ivoryPixels++;
      if (r > 200 && g > 165 && b < 130) goldPixels++;
    }
  }
  assert.ok(crimsonPixels >= 4, `King Aldric must have unmistakable glowing crimson eyes (found ${crimsonPixels})`);
  assert.ok(ivoryPixels >= 80, `King Aldric must have white beard & ivory robes (found ${ivoryPixels})`);
  assert.ok(goldPixels >= 40, `King Aldric must have ornate golden crown & armor (found ${goldPixels})`);
});

test('Aurelheim outdoor world has all 5 handcrafted areas, obstacles, and safe checkpoints', () => {
  assert.equal(area.outdoor, true, 'Aurelheim must be an outdoor realm');
  assert.equal(area.theme, 'aurelheim');
  assert.equal(AURELHEIM_REGIONS.length, 5);
  assert.deepEqual(
    AURELHEIM_REGIONS.map((r) => r[1]),
    ['The Sunlit Crossing', 'The Royal Gardens', 'The Silent Kingdom', "The Crown's Approach", 'The Sunlit Court'],
  );
  assert.ok(AURELHEIM_BARRICADES.length >= 2, 'must include breakable royal barricades');
  assert.equal(area.tiles[AURELHEIM_TIMED_GATE.rows[0]][AURELHEIM_TIMED_GATE.gateCol], 'T', 'timed gate must align with map');

  const map = auMap();
  const shrines = area.entities.filter((e) => e.kind === 'shrine');
  assert.ok(shrines.length >= 4, 'each outdoor approach stage should have a sunlit shrine');
  const foes = area.entities.filter((e) => e.kind === 'foe');
  for (const s of shrines) {
    const x = area.spawns[s.id!];
    assert.ok(x !== undefined, `shrine ${s.id} missing spawn`);
    const col = Math.floor(x / T);
    let floorRow = -1;
    for (let r = 1; r < area.rows; r++) {
      if (map.cell(col, r) === Cell.Solid && map.cell(col, r - 1) === Cell.Air) {
        floorRow = r;
        break;
      }
    }
    assert.ok(floorRow > 2, `shrine ${s.id} must sit on solid ground with headroom`);
    for (const f of foes) assert.ok(Math.abs(f.x - x) > 80, `shrine ${s.id} too close to foe ${f.foe}`);
  }
});

test('Aurelheim enemy and King Aldric attack hitboxes align tightly with their drawn sprites', () => {
  const SLACK = 5;
  const cases: Array<[Foe, string, string]> = [
    [new RoyalSwordsman(400, 192), 'strike', 'rsword.strike.0'],
    [new RoyalSentinel(400, 192), 'bash', 'rsent.bash.0'],
    [new GildedChampion(400, 192), 'slash1', 'rchamp.slash1.0'],
    [new GildedChampion(400, 192), 'slash2', 'rchamp.slash2.0'],
    [new KingAldric(4400, 192), 'slash', 'aldric.slash.0'],
  ];
  for (const [foe, state, frame] of cases) {
    foe.state = state;
    foe.t = 0;
    const reach = drawnReach(frame);
    foe.facing = 1;
    const rightBox = foe.attackBox();
    foe.facing = -1;
    const leftBox = foe.attackBox();
    assert.ok(rightBox && leftBox, `${foe.kind} ${state} missing attackBox`);
    const rightReach = rightBox.x + rightBox.w - foe.x;
    const leftReach = foe.x - leftBox.x;
    assert.ok(rightReach <= reach + SLACK, `${foe.kind} ${state} reaches ${rightReach}px vs drawn ${reach}px`);
    assert.equal(leftReach, rightReach, `${foe.kind} ${state} left/right attackBox must mirror`);
  }
});

test('Royal Sentinel blocks frontal hits but takes damage when flanked or during recovery', () => {
  const s = new RoyalSentinel(1472, 192);
  s.facing = -1; // facing left, shield protects left front
  const w = makeWorld(playerAt(1440));
  // Player strikes from the left (blade moving right: dir = +1 = -facing) -> BLOCKED!
  assert.equal(s.hit(1, 1, w), false, 'frontal attack must clang off the Sentinel shield');
  assert.equal(s.hp, s.maxHp, 'blocked hit must deal 0 damage');
  assert.equal(s.state, 'block');
  // Player dashes behind and strikes from the right (blade moving left: dir = -1 = facing) -> LANDS!
  assert.equal(s.hit(1, -1, w), true, 'flank attack from behind must land');
  assert.equal(s.hp, s.maxHp - 1);
  // During vulnerable recovery window, even frontal blows land!
  s.state = 'recover';
  assert.equal(s.hit(1, 1, w), true, 'frontal attack during vulnerable recovery must land');
  assert.equal(s.hp, s.maxHp - 2);
});

test('Dawn Archer telegraphs and fires visible arrows, and backsteps when approached', () => {
  const a = new DawnArcher(2088, 144);
  const w = makeWorld(playerAt(1960, 192));
  for (let i = 0; i < 120 && w.projectiles.length === 0; i++) a.update(DT, w);
  assert.equal(w.projectiles.length, 1, 'Dawn Archer must fire a telegraphed arrow');
  assert.equal(w.projectiles[0].kind, 'arrow');

  // Close approach triggers nimble reposition backstep
  const a2 = new DawnArcher(3344, 160);
  const w2 = makeWorld(playerAt(3310, 160));
  a2.update(DT, w2);
  assert.equal(a2.state, 'backstep', 'Dawn Archer should reposition when approached closely');
});

test('Gilded Champion chains its 2-hit golden combo into a fair punish window', () => {
  const c = new GildedChampion(3632, 176);
  const w = makeWorld(playerAt(3600, 176));
  const seen = new Set<string>();
  for (let i = 0; i < 240; i++) {
    c.update(DT, w);
    seen.add(c.state);
  }
  assert.ok(seen.has('windup') && seen.has('slash1') && seen.has('slash2') && seen.has('recover'), `expected full combo cycle, saw ${[...seen].join(',')}`);
});

test('King Aldric progresses cleanly through Phase I -> Phase II -> Phase III without double-trigger or softlock', () => {
  const king = new KingAldric(268 * T + 8, 12 * T);
  const w = makeWorld(playerAt(260 * T, 12 * T));
  let p2Count = 0;
  let finalCount = 0;
  let earned: boolean | null = null;
  king.onPhase2 = () => p2Count++;
  king.onFinalOverwhelm = (e) => {
    finalCount++;
    earned = e;
  };

  // Untouchable while waiting for confrontation dialogue
  assert.equal(king.hit(1, 1, w), false);
  king.beginBattle();
  assert.equal(king.phase, 1);

  // Radiant Aegis: a blow while he stands composed is turned aside, no damage
  king.state = 'idle';
  assert.equal(king.hit(1, 1, w), false, 'a blow while he stands composed must be deflected');
  king.state = 'walk';
  assert.equal(king.hit(1, 1, w), false, 'a blow while he advances must be deflected');
  assert.equal(king.hp, ALDRIC_MAX_HP);

  // Open while recovering from an attack: deal damage cleanly down to Phase II threshold
  while (king.hp > ALDRIC_PHASE2_HP) {
    king.state = 'castRecover';
    assert.equal(king.hit(1, 1, w), true);
  }
  assert.equal(king.phase, 2, 'must shift to Phase II at threshold');
  assert.equal(p2Count, 1, 'onPhase2 must fire exactly once');
  assert.equal(finalCount, 0);

  // Open while winding up too (a risky trade): push the skilled player path to the final threshold
  while (king.hp > ALDRIC_FINAL_HP) {
    king.state = king.hp % 2 ? 'slashRecover' : 'judgmentWind';
    assert.equal(king.hit(1, 1, w), true);
  }
  assert.equal(king.phase, 3, 'must shift to Phase III at final threshold');
  assert.equal(king.hp, ALDRIC_FINAL_HP);
  assert.equal(finalCount, 1, 'onFinalOverwhelm must fire exactly once');
  assert.equal(earned, true, 'forcing the threshold earns the skilled recognition');
  assert.equal(p2Count, 1, 'onPhase2 must never fire twice');

  // Repeated attacks during finalCast cannot double-trigger defeat
  assert.equal(king.hit(5, 1, w), false);
  assert.equal(finalCount, 1);

  // Calmly approaches fallen player during defeat sequence and enters standOver
  let arrived = false;
  for (let i = 0; i < 400 && !arrived; i++) arrived = king.approachPlayer(260 * T, DT, w);
  assert.equal(arrived, true, 'King Aldric must reach the fallen player during defeat sequence');
  assert.equal(king.state, 'standOver');
  assert.ok(ALDRIC_MAX_HP > ALDRIC_PHASE2_HP && ALDRIC_PHASE2_HP > ALDRIC_FINAL_HP);
});

test("King Aldric's Phase II patience ends a duel the player only evades", () => {
  const king = new KingAldric(268 * T + 8, 12 * T);
  const w = makeWorld(playerAt(256 * T, 12 * T));
  let earned: boolean | null = null;
  king.onFinalOverwhelm = (e) => (earned = e);
  king.beginBattle();
  while (king.hp > ALDRIC_PHASE2_HP) {
    king.state = 'castRecover';
    king.hit(1, 1, w);
  }
  assert.equal(king.phase, 2);
  // From here the player only evades: no blow ever lands again.
  for (let i = 0; i < 60 * (ALDRIC_PATIENCE + 5) && earned === null; i++) king.update(DT, w);
  assert.equal(earned, false, 'his patience must end the duel, without the skilled recognition');
  assert.equal(king.phase, 3);
  assert.ok(w.barks.length >= 1, 'he speaks as the final judgment begins');
});

test('Aurelheim physics never leaves a body trapped inside a wall', () => {
  const map = auMap();
  let seed = 88173;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const inside = (b: Body) => {
    for (const [x, y] of [
      [b.x + 0.5, b.y + 0.5],
      [b.x + b.w - 0.5, b.y + 0.5],
      [b.x + 0.5, b.y + b.h - 0.5],
      [b.x + b.w - 0.5, b.y + b.h - 0.5],
    ]) {
      const c = Math.floor(x / T);
      const r = Math.floor(y / T);
      if (c < 0 || c >= map.cols || (r >= 0 && r < map.rows && map.cell(c, r) === Cell.Solid)) return true;
    }
    return false;
  };
  const spawns = Object.values(area.spawns);
  for (let run = 0; run < 25; run++) {
    const x = spawns[run % spawns.length];
    let gy = 12 * T;
    for (let r = 1; r < area.rows; r++) {
      if (map.cell(Math.floor(x / T), r) === Cell.Solid && map.cell(Math.floor(x / T), r - 1) !== Cell.Solid) {
        gy = r * T;
        break;
      }
    }
    const b = playerAt(x, gy);
    for (let i = 0; i < 900; i++) {
      if (i % 9 === 0) b.vx = (rand() - 0.5) * 520;
      if (i % 23 === 0 && b.grounded) b.vy = -282 - rand() * 110;
      b.vy = Math.min(360, b.vy + 900 * DT);
      moveBody(b, DT, map);
      assert.ok(!inside(b), `run ${run} frame ${i}: body inside wall at ${b.x.toFixed(1)},${b.y.toFixed(1)}`);
    }
  }
});
