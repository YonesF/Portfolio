/**
 * Regression tests for Adventure Mode's fairness rules. They run on Node's own
 * test runner (`npm test`) against the real game modules and the committed
 * sprite atlas (regenerate it with `npm run art` after changing the art).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodePNG } from '../scripts/lib/png-decode.ts';
import { FRAMES } from '../src/generated/atlas.ts';
import { Guardian, Skeleton, type Foe } from '../src/game/combat/foes.ts';
import { crypt } from '../src/game/world/crypt.ts';
import { Cell, moveBody, type Body, type TileMap } from '../src/game/engine/physics.ts';
import type { World } from '../src/game/combat/types.ts';

const T = 16;
const DT = 1 / 60;
const area = crypt();

/** The crypt as physics sees it, with the arena's portcullises shut (as during the fight). */
function cryptMap(): TileMap {
  const cell = (c: number, r: number): Cell => {
    const ch = area.tiles[r][c];
    if ('#BFXG'.includes(ch)) return Cell.Solid;
    if ('=C'.includes(ch)) return Cell.OneWay;
    return Cell.Air;
  };
  return { cols: area.cols, rows: area.rows, size: T, cell };
}

/** A minimal world: real tiles, a still player and no-op effects. */
function makeWorld(player: Body): World & { hits: number[] } {
  const map = cryptMap();
  const at = (x: number, y: number): Cell => {
    const c = Math.floor(x / T);
    const r = Math.floor(y / T);
    if (c < 0 || c >= map.cols || r >= map.rows) return Cell.Solid;
    if (r < 0) return Cell.Air;
    return map.cell(c, r);
  };
  const hits: number[] = [];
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
    hits,
  };
}

const playerAt = (x: number, feetY = 12 * T): Body => ({ x: x - 5, y: feetY - 22, w: 10, h: 22, vx: 0, vy: 0, grounded: true });

/** How far right of its feet (centre) a frame's opaque pixels reach, as drawn by drawFeet. */
const atlas = decodePNG(readFileSync(new URL('../public/art/atlas.png', import.meta.url)));
function drawnReach(key: string): number {
  const f = FRAMES[key];
  assert.ok(f, `missing frame ${key}`);
  let maxX = -1;
  for (let y = 0; y < f[3]; y++)
    for (let x = 0; x < f[2]; x++) if (atlas.data[((f[1] + y) * atlas.w + f[0] + x) * 4 + 3] > 0) maxX = Math.max(maxX, x);
  return maxX + 1 - f[2] / 2;
}

function reachOf(foe: Foe): { right: number; left: number } {
  foe.facing = 1;
  const r = foe.attackBox();
  foe.facing = -1;
  const l = foe.attackBox();
  assert.ok(r && l, `${foe.kind} has no attack box in state ${foe.state}`);
  return { right: r.x + r.w - foe.x, left: foe.x - l.x };
}

test('attack boxes end where the drawn weapon does', () => {
  // The slam may reach a few pixels past the sword tip, where its dust bursts.
  const SLACK = 4;
  const cases: Array<[Foe, string, string]> = [
    [new Skeleton(400, 192, false), 'strike', 'skel.strike.0'],
    [new Guardian(400, 192), 'slam', 'guard.slam.0'],
    [new Guardian(400, 192), 'sweep', 'guard.charge.0'],
    [new Guardian(400, 192), 'charge', 'guard.charge.0'],
  ];
  for (const [foe, state, frame] of cases) {
    foe.state = state;
    foe.t = 0;
    const reach = drawnReach(frame);
    const box = reachOf(foe);
    assert.ok(box.right <= reach + SLACK, `${foe.kind} ${state}: box reaches ${box.right}px, sword ${reach}px`);
    assert.equal(box.left, box.right, `${foe.kind} ${state}: facing left must mirror facing right`);
  }
});

test("the Guardian's charge always ends against a wall, earning the stagger", () => {
  const arena = area.arena!;
  const left = (arena.gates[0] + 1) * T;
  const right = arena.gates[1] * T;
  for (let x = left + 24; x <= right - 24; x += 8)
    for (const dir of [-1, 1]) {
      const g = new Guardian(x, 12 * T);
      const w = makeWorld(playerAt(dir > 0 ? left + 8 : right - 8));
      g.state = 'charge';
      g.t = 0;
      g.facing = dir;
      let frames = 0;
      while (g.state === 'charge' && frames++ < 600) g.update(DT, w);
      assert.equal(g.state, 'stagger', `charge from x=${x} dir=${dir} ended in ${g.state}`);
      const wall = dir > 0 ? right : left;
      assert.ok(Math.abs(g.x - wall) <= 16, `charge from x=${x} dir=${dir} stopped ${Math.abs(g.x - wall)}px from the wall`);
    }
});

test('a rising skeleton can be struck once its bones gather, and keeps rising', () => {
  const sk = new Skeleton(400, 192);
  const w = makeWorld(playerAt(360));
  sk.update(DT, w);
  assert.equal(sk.state, 'rise');
  assert.equal(sk.hit(1, 1, w), false, 'a pile of bones on the floor is not yet a target');
  while (sk.t < 0.4) sk.update(DT, w);
  assert.equal(sk.hit(1, 1, w), true, 'the assembling skeleton must take the blow');
  assert.equal(sk.hp, sk.maxHp - 1);
  assert.equal(sk.state, 'rise', 'a blow does not knock it out of its rise');
});

test('a skeleton still punishes standing in reach of its lunge', () => {
  const sk = new Skeleton(400, 192, false);
  const player = playerAt(372);
  const w = makeWorld(player);
  for (let i = 0; i < 240 && w.hits.length === 0; i++) {
    sk.update(DT, w);
    const box = sk.attackBox();
    const p = { x: player.x + 1, y: player.y + 3, w: player.w - 2, h: player.h - 3 };
    if (box && box.x < p.x + p.w && box.x + box.w > p.x && box.y < p.y + p.h && box.y + box.h > p.y) w.hurtPlayer(1, sk.x);
  }
  assert.equal(w.hits.length, 1, 'a player who never moves gets hit');
});

test('every crypt checkpoint is a spawn point on solid ground, clear of waking foes', () => {
  const map = cryptMap();
  const shrines = area.entities.filter((e) => e.kind === 'shrine');
  assert.ok(shrines.length >= 3, 'the crypt keeps a shrine before the corridor, after the trial and before the boss');
  const crows = area.entities.filter((e) => e.kind === 'foe' && e.foe === 'crow');
  for (const s of shrines) {
    const x = area.spawns[s.id!];
    assert.ok(x !== undefined, `shrine ${s.id} has no spawn point`);
    const col = Math.floor(x / T);
    assert.equal(map.cell(col, 12), Cell.Solid, `shrine ${s.id} spawn has no floor`);
    for (const r of [10, 11]) assert.equal(map.cell(col, r), Cell.Air, `shrine ${s.id} spawn is boxed in`);
    // A crow perched nearby must not take wing the moment you respawn (it wakes within 92px).
    for (const c of crows) assert.ok(Math.abs(c.x - x) > 92, `shrine ${s.id} respawns within reach of the crow at ${c.x}`);
  }
});

test('the physics never leaves a body inside a wall', () => {
  const map = cryptMap();
  let seed = 20251;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const inside = (b: Body) => {
    for (const [x, y] of [[b.x + 0.5, b.y + 0.5], [b.x + b.w - 0.5, b.y + 0.5], [b.x + 0.5, b.y + b.h - 0.5], [b.x + b.w - 0.5, b.y + b.h - 0.5]]) {
      const c = Math.floor(x / T);
      const r = Math.floor(y / T);
      if (c < 0 || c >= map.cols || (r >= 0 && r < map.rows && map.cell(c, r) === Cell.Solid)) return true;
    }
    return false;
  };
  const spawns = Object.values(area.spawns);
  for (let run = 0; run < 40; run++) {
    const b = playerAt(spawns[run % spawns.length]);
    for (let i = 0; i < 1200; i++) {
      if (i % 9 === 0) b.vx = (rand() - 0.5) * 560;
      if (i % 23 === 0 && b.grounded) b.vy = -282 - rand() * 120;
      b.vy = Math.min(360, b.vy + 900 * DT);
      moveBody(b, DT, map);
      assert.ok(!inside(b), `run ${run} frame ${i}: body inside a wall at ${b.x.toFixed(2)},${b.y.toFixed(2)}`);
    }
  }
});
