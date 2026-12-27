import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AMMO,
  STEP,
  changeLevel,
  collect,
  damage,
  difficulty,
  enemyCap,
  waveSize,
  drop,
  fire,
  hurt,
  interval,
  newBattle,
  nextStage,
  remaining,
  step,
  type Ammo,
  type Battle,
} from "./engine";
import { throwRate, tossBricks, landBlock, keepsRoutes } from "./engineer";
import { arc, LANES, PASSES } from "./airstrike";
import { fortressPalette } from "./fortress";
import { BASE, startPoint, groundTone, walls, GATES, HEIGHT, WIDTH, battlefield, index } from "./maps";
import { Commands, controls, keySeat } from "./controls";
import { ControllerInput, ControllerRoster } from "../../shared/controllers/input";
import { defaultGameControls } from "../../shared/controllers/registry";

function advance(g: Battle, n: number) {
  for (let i = 0; i < n; i++) step(g, []);
}
function range() {
  const g = newBattle(1);
  g.enemies = [];
  g.tiles.fill(".");
  g.freeze = 1000;
  Object.assign(g.players[0], { x: 10, y: 13, shield: 0 });
  return g;
}
test("20 distinct connected maps, accessible on foot and repeat after 20", () => {
  const maps = new Set<string>();
  for (let i = 1; i <= 20; i++) {
    const arena = battlefield(i);
    assert.deepEqual(battlefield(i + 20), arena);
    maps.add(arena.tiles.join(""));
    const tiles = arena.tiles;
    assert.equal(tiles.length, WIDTH * HEIGHT);
    assert.equal(tiles[index(BASE.x, BASE.y)], "h");
    const starts = [startPoint(0), startPoint(1)];
    for (const p of starts) assert.equal(tiles[index(p.x, p.y)], ".");
    const visited = new Set([index(starts[0].x, starts[0].y)]);
    for (const pos of visited) {
      for (const delta of [1, -1, WIDTH, -WIDTH]) {
        const next = pos + delta;
        if (Math.abs((next % WIDTH) - (pos % WIDTH)) > 1) continue;
        if ([".", "g", "i"].includes(tiles[next])) visited.add(next);
      }
    }
    for (const gate of GATES) assert.ok(visited.has(gate));
    for (const [k, t] of tiles.entries())
      if ([".", "g", "i"].includes(t)) assert.ok(visited.has(k), "unreachable " + i + " " + k);
  }
  assert.equal(maps.size, 20);
});
test("invalid settings rejected before a new round starts", () => {
  for (const x of [0, 11, -1, NaN, 2.5]) assert.throws(() => difficulty(x));
  assert.throws(() => newBattle(3 as 1));
  assert.throws(() => battlefield(0));
});
test("all ten volley sizes, speed, scatter toggle and wall thresholds", () => {
  for (const [j, n] of [1, 1, 1, 2, 3, 4, 5, 6, 7, 8].entries()) {
    const g = range(),
      p = g.players[0];
    p.tier = j + 1;
    fire(g, p);
    fire(g, p);
    assert.equal(g.shots.length, p.tier >= 6 ? 1 : n);
    assert.ok(g.shots.every((s) => s.vx === 0));
    assert.ok(Math.abs(Math.hypot(g.shots[0].vx, g.shots[0].vy) - (j ? 19 : 11)) < 1e-5);
    g.shots = [];
    step(g, [{ toggle: true }]);
    advance(g, 30);
    fire(g, p);
    assert.equal(g.shots.length, n);
    assert.equal(new Set(g.shots.map((s) => s.vx)).size, 1);
    for (const [wall, level] of [
      ["b", 1],
      ["s", 6],
      ["g", 8],
    ] as const) {
      g.shots = [];
      advance(g, 30);
      g.tiles[index(10, 12)] = wall;
      fire(g, p);
      advance(g, 10);
      assert.equal(g.tiles[index(10, 12)], p.tier >= level ? "." : wall);
    }
  }
});
test("difficulty is piecewise linear, jitter has requested mean, per-tank two-shot cap", () => {
  for (let level = 1; level <= 10; level++) {
    const expected = [0.2, 0.4, 0.6, 0.8, 1, 1.4, 1.8, 2.2, 2.6, 3][level - 1];
    const d = difficulty(level);
    assert.ok(Math.abs(d.rate - expected) < 1e-8);
    const samples = Array.from({ length: 100 }, (_, i) => interval(level, (i + 0.5) / 100));
    assert.ok(samples[99] > samples[0]);
    assert.ok(Math.abs(samples.reduce((a, b) => a + b, 0) / 100 - 1 / expected) < 1e-6);
    const g = newBattle(2, level);
    g.players[1].tier = 10;
    for (const e of g.enemies) {
      for (let n = 0; n < 4; n++) fire(g, e);
      const active = g.shots.filter((s) => s.owner === e.id);
      assert.equal(active.length, 2);
      assert.equal(active[0].vy, (e.target === 1 ? 19 : 11) * d.ratio);
    }
    const before = g.enemies[0].cool;
    changeLevel(g, 5);
    assert.ok(Math.abs(g.enemies[0].cool - before * expected) < 1e-8);
  }
  assert.deepEqual(
    [1, 3, 5, 10].map((x) => difficulty(x).ratio),
    [0.5, 0.75, 1, 1.5],
  );
});
test("opposing bullets cancel before damage", () => {
  const g = range(),
    p = g.players[0];
  fire(g, p);
  const s = g.shots[0];
  g.shots.push({ ...s, owner: -1, y: s.y - 0.2, vy: 11 });
  step(g, []);
  assert.equal(g.shots.length, 0);
  assert.equal(p.hp, 20);
});
test("a shared fleet of ten, 20 hits per tank, respawn without borrowing an extra life", () => {
  const g = newBattle(2);
  g.enemies = [];
  g.freeze = 100;
  assert.equal(g.stock, 8);
  const p = g.players[0];
  p.tier = 10;
  hurt(g, p);
  assert.equal(p.hp, 20);
  for (let i = 0; i < 9; i++) {
    p.shield = 0;
    hurt(g, p);
    assert.equal(p.tier, i === 0 ? 9 : 1);
    assert.equal(p.hp, 19);
    for (let j = 1; j < 20; j++) hurt(g, p);
    assert.equal(p.hp, 0);
    advance(g, 190);
    assert.equal(p.hp, i === 8 ? 0 : 20);
    assert.equal(g.phase, "fight");
  }
  const q = g.players[1];
  q.shield = 0;
  for (let j = 0; j < 20; j++) hurt(g, q);
  step(g, []);
  assert.equal(g.phase, "lost");
});
test("personal healing and base repair clamp; base hit at zero ends a full fleet", () => {
  const g = range(),
    p = g.players[0];
  g.health = 300;
  p.hp = 5;
  collect(g, p, "heal");
  assert.equal(p.hp, 13);
  collect(g, p, "repair");
  assert.equal(g.health, 550);
  for (let i = 0; i < 4; i++) {
    collect(g, p, "repair");
    collect(g, p, "heal");
  }
  assert.equal(g.health, 1000);
  assert.equal(p.hp, 20);
  g.health = 1;
  g.tiles[index(10, 12)] = "h";
  fire(g, p);
  advance(g, 8);
  assert.equal(g.health, 1);
  const attacker = newBattle(1).enemies[0];
  Object.assign(attacker, { x: 10, y: 11, dir: "down" });
  fire(g, attacker);
  advance(g, 8);
  assert.equal(g.phase, "lost");
});
test("only players collect drops; six treasures evict the oldest", () => {
  const g = newBattle(1);
  g.freeze = 99;
  for (let x = 0; x < 6; x++) drop(g, { x, y: 0 }, x ? "star" : "bomb");
  assert.equal(g.loot.length, 5);
  step(g, []);
  assert.equal(g.loot.length, 5);
  assert.ok(g.loot.every((item) => item.gift === "star"));
  const item = g.loot[0];
  assert.deepEqual(arc(item, 0), item.origin);
  assert.deepEqual(arc(item, 1), { x: item.x, y: item.y });
  assert.ok(arc(item, 0.5).y < (item.y + item.origin.y) / 2);
  Object.assign(g.players[0], { x: item.x, y: item.y });
  advance(g, 70);
  assert.equal(g.players[0].tier, 1);
  advance(g, 5);
  assert.equal(g.players[0].tier, 2);
  assert.equal(g.loot.length, 4);
});
test("each special lasts 30 seconds and replaces the previous mode", () => {
  const g = range(),
    p = g.players[0];
  for (const ammo of Object.keys(AMMO) as Ammo[]) {
    collect(g, p, "laser");
    collect(g, p, ammo);
    advance(g, 30 / STEP - 1);
    assert.equal(p.ammo, ammo);
    step(g, []);
    assert.equal(p.ammo, undefined);
  }
});
test("tracking turns, lightning chains, fire splashes locally, laser pierces once", () => {
  for (const ammo of Object.keys(AMMO) as Ammo[]) {
    const g = range(),
      p = g.players[0];
    collect(g, p, ammo);
    g.enemies = newBattle(1).enemies.slice(0, 4);
    [
      [10, 11],
      [11, 11],
      [13, 11],
      [10, 6],
    ].forEach(([x, y], i) => Object.assign(g.enemies[i], { x, y, hp: 9, excavator: undefined }));
    if (ammo === "seek") g.enemies[0].x = 11;
    fire(g, p);
    step(g, []);
    if (ammo === "seek") {
      assert.ok(g.shots[0].vx > 0);
      continue;
    }
    advance(g, 40);
    assert.deepEqual(
      g.enemies.map((e) => e.hp),
      ammo === "laser" ? [6, 9, 9, 6] : ammo === "bolt" ? [7, 7, 7, 9] : [7, 7, 9, 9],
    );
  }
});
test("a cleared round waits, then carries upgrades and damage across cycles", () => {
  const g = newBattle(2);
  g.health = 565;
  g.players[0].tier = 8;
  const kinds = new Set<number>();
  for (let i = 1; i <= 22; i++) {
    assert.equal(g.stage, i);
    assert.equal(remaining(g), 30 + i);
    g.enemies.forEach((e) => kinds.add(e.kind));
    g.enemies = g.enemies.filter((e) => !e.excavator);
    g.sent = 30 + i;
    g.freeze = 20;
    collect(g, g.players[0], "bomb");
    for (let t = 0; t < 800 && g.phase === "fight"; t++) step(g, []);
    assert.equal(g.phase, "clear");
    assert.equal(g.clearTicks, 3 / STEP);
    advance(g, 3 / STEP - 1);
    assert.equal(g.stage, i);
    step(g, []);
    assert.equal(g.stage, i + 1);
    assert.equal(g.clearTicks, 0);
    assert.equal(g.health, 565);
    assert.equal(g.players[0].tier, 8);
    assert.equal(g.players.length, 2);
  }
  assert.equal(kinds.size, 10);
});
test("two identical pads control distinct seats simultaneously; keyboard fallback and release", () => {
  const pads = [0, 1].map((index) => ({
    index,
    id: "test",
    mapping: "standard",
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  }));
  const config = defaultGameControls(controls);
  config.playerCount = 2;
  const input = new ControllerInput(),
    cmd = new Commands(),
    devices = new ControllerRoster().update(pads);
  input.step(controls, config, devices, pads, 0);
  pads[0].buttons[12].pressed = true;
  pads[0].buttons[0].pressed = true;
  pads[1].axes[0] = 1;
  pads[1].buttons[7].pressed = true;
  for (const e of input.step(controls, config, devices, pads, 100))
    cmd.press(e.player + e.action, e.player, e.action);
  const g = newBattle(2);
  step(g, cmd.read());
  assert.ok(g.players[0].y < startPoint(0).y);
  assert.ok(g.players[1].x > startPoint(1).x);
  assert.deepEqual(
    g.shots.map((s) => s.owner),
    [0, 1],
  );
  assert.equal(keySeat("ArrowUp", 2), 1);
  assert.equal(keySeat("KeyW", 2), 0);
  cmd.reset();
  assert.deepEqual(cmd.read(), [{ toggle: false }, { toggle: false }]);
});

test("speed adds 5% per pickup, caps at 3x and only drops on an unshielded hit", () => {
  const g = range(),
    p = g.players[0];
  for (let i = 1; i <= 42; i++) {
    collect(g, p, "speed");
    assert.equal(p.speedLevel, Math.min(40, i));
  }
  const x = p.x;
  for (let i = 0; i < 40; i++) step(g, [{ dir: "right" }]);
  assert.ok(Math.abs(p.x - x - 5.2) < 0.001);
  p.shield = 1;
  hurt(g, p);
  assert.equal(p.speedLevel, 40);
  p.shield = 0;
  hurt(g, p);
  assert.equal(p.speedLevel, 39);
});
function tunnel() {
  const g = newBattle(1);
  const e = g.enemies.find((t) => t.excavator)!;
  assert.equal(g.enemies.filter((t) => t.excavator).length, 1);
  assert.equal(e.hp, 25);
  g.enemies = [e];
  g.spawn = 30;
  g.tiles.fill("s");
  for (let x = 4; x < 20; x++) g.tiles[index(x, 9)] = ".";
  Object.assign(e, { x: 4, y: 9, dir: "right" });
  return { g, e, d: e.excavator! };
}
test("five distinct hits trigger a smooth sprint across every brick grade, then rapid construction", () => {
  const { g, e, d } = tunnel();
  for (const [i, t] of (["b", "r", "R"] as const).entries()) g.tiles[index(5 + i, 9)] = t;
  for (let i = 0; i < 4; i++) damage(g, e, 3, 0, "laser");
  assert.equal(d.dash, 0);
  assert.equal(e.hp, 21);
  damage(g, e, 1, 0);
  for (let i = 0; i < 72; i++) {
    const x = e.x;
    step(g, []);
    assert.equal(e.x - x, 15 * STEP);
  }
  assert.equal(e.x, 13);
  assert.equal(d.dash, 0);
  assert.equal(g.blocks.length, 4);
  assert.deepEqual(g.tiles.slice(index(5, 9), index(8, 9)), ["b", "r", "R"]);
  advance(g, 30);
  assert.equal(e.x, 13);
  for (let i = 0; i < 5; i++) damage(g, e, 1, 0);
  assert.equal(d.dash, -1);
});
test("trapped or newly obstructed excavator stops and builds without crossing hard obstacles", () => {
  for (const wall of ["s", "w", "h", "f"] as const) {
    const { g, e, d } = tunnel();
    for (let i = 0; i < 5; i++) damage(g, e, 1, 0);
    advance(g, 10);
    g.tiles[index(7, 9)] = wall;
    advance(g, 15);
    assert.equal(d.dash, 0);
    assert.ok(e.x <= 6.11);
    assert.ok(g.blocks.length);
    const stopped = e.x;
    advance(g, 10);
    assert.equal(e.x, stopped);
  }
  const { g, e, d } = tunnel();
  Object.assign(g.players[0], { x: 5, y: 9 });
  for (let i = 0; i < 5; i++) damage(g, e, 1, 0);
  step(g, []);
  assert.equal(d.dash, 0);
  assert.equal(e.x, 4);
  assert.ok(g.blocks.length);
});
test("a visible excavator on a reinforced brick takes a projectile hit before the wall", () => {
  const { g, e, d } = tunnel();
  g.freeze = 10;
  Object.assign(g.players[0], { x: 8, y: 9, dir: "left" });
  g.tiles[index(4, 9)] = "R";
  fire(g, g.players[0]);
  advance(g, 45);
  assert.equal(e.hp, 24);
  assert.equal(d.hits, 1);
  assert.equal(g.tiles[index(4, 9)], "R");
});
test("construction preserves routes and occupants, reinforcement requires tier 4 and breaks in layers", () => {
  const { g: hall } = tunnel();
  assert.equal(keepsRoutes(hall.tiles, index(10, 9)), false);
  landBlock(hall, { x: 10, y: 9 });
  assert.equal(hall.tiles[index(10, 9)], ".");
  const g = range(),
    p = g.players[0],
    target = { x: 10, y: 10 },
    key = index(10, 10);
  p.y = 11;
  landBlock(g, p);
  assert.equal(g.tiles[index(p.x, p.y)], ".");
  for (const t of ["b", "r", "R", "R"]) {
    landBlock(g, target);
    assert.equal(g.tiles[key], t);
  }
  for (const [tier, wall] of [
    [3, "R"],
    [4, "r"],
    [4, "b"],
    [1, "."],
  ] as const) {
    p.tier = tier;
    fire(g, p);
    g.shots.length = 1;
    advance(g, 6);
    assert.equal(g.tiles[key], wall);
  }
});
test("bomber launches from off screen, sweeps 112 bombs, damages the excavator once and leaves allies intact", () => {
  const g = newBattle(2);
  g.freeze = 20;
  collect(g, g.players[0], "bomb");
  advance(g, 60);
  assert.equal(g.enemies.length, 4);
  let n = 0,
    max = 0;
  for (let i = 0; i < 650; i++) {
    g.sounds.clear();
    step(g, []);
    if (g.sounds.has("release")) n += LANES;
    max = Math.max(max, g.blasts.length);
  }
  assert.equal(n, PASSES * LANES);
  assert.equal(g.plane, undefined);
  assert.equal(g.enemies.length, 1);
  assert.equal(g.enemies[0].hp, 17.5);
  assert.equal(g.enemies[0].excavator?.hits, 7.5);
  assert.equal(g.players[0].kills, 3);
  assert.equal(g.health, 1000);
  assert.ok(g.players.every((p) => p.hp === 20));
  assert.ok(max >= 16 && max <= 64);
  assert.equal(g.blasts.length, 0);
});

test("a defeat ends an ongoing flyover and its looping jet", () => {
  const g = range();
  collect(g, g.players[0], "bomb");
  g.health = 0;
  step(g, []);
  assert.equal(g.phase, "lost");
  assert.equal(g.plane, undefined);
  assert.ok(g.sounds.has("fail"));
});

test("wave and on-screen limits scale by actual stage, with no third excavator", () => {
  for (const n of [1, 2] as const) {
    const g = newBattle(n);
    for (const stage of [1, 2, 16, 17, 18, 21, 50]) {
      if (stage > 1) {
        g.stage = stage - 1;
        g.phase = "clear";
        nextStage(g);
      }
      assert.equal(waveSize(stage), 30 + stage);
      assert.equal(remaining(g), 30 + stage);
      assert.equal(enemyCap(stage), Math.min(20, 3 + stage));
      assert.equal(g.enemies.length, enemyCap(stage));
      assert.equal(new Set(g.enemies.map((e) => e.x)).size, g.enemies.length);
      g.spawn = 0;
      step(g, []);
      assert.equal(g.sent, enemyCap(stage));
      // Keep the first two engineers alive while cycling through reinforcements.
      while (g.sent < waveSize(stage)) {
        const before = g.sent;
        g.enemies = g.enemies.filter((e) => !!e.excavator);
        g.enemies.forEach((e, i) => Object.assign(e, { x: i * 6, y: 8, travel: 0 }));
        g.spawn = 0;
        step(g, []);
        assert.equal(g.sent, before + 1);
        assert.ok(g.enemies.length <= enemyCap(stage));
        assert.ok(g.enemies.filter((e) => e.excavator).length <= 2);
      }
      assert.equal(g.enemies.filter((e) => e.excavator).length, 2);
      g.spawn = 0;
      step(g, []);
      assert.equal(g.sent, 30 + stage);
      g.enemies = [];
      step(g, []);
      assert.equal(g.phase, "clear");
    }
  }
});

test("two by two home is friendly-safe on all cells and fortification surrounds only its perimeter", () => {
  const g = newBattle(2);
  g.freeze = 999;
  const cells = g.tiles.flatMap((t, i) => (t === "h" ? [i] : []));
  assert.deepEqual(cells, [index(13, 13), index(14, 13), index(13, 14), index(14, 14)]);
  assert.equal(walls.length, 8);
  collect(g, g.players[0], "wall");
  assert.equal(g.tiles.filter((t) => t === "f").length, 8);
  assert.ok(cells.every((i) => g.tiles[i] === "h"));
  advance(g, 2161);
  assert.ok(walls.every((p) => g.tiles[index(p.x, p.y)] === "b"));
  for (const i of cells) {
    for (const p of g.players) {
      p.ammo = p.seat ? "laser" : "fire";
      fire(g, p);
      Object.assign(g.shots[0], { x: i % WIDTH, y: Math.floor(i / WIDTH), vy: 0 });
      step(g, []);
      assert.equal(g.shots.length, 0);
      assert.equal(g.health, 1000);
    }
  }
  for (const i of cells) {
    fire(g, g.enemies[0]);
    Object.assign(g.shots[0], { x: i % WIDTH, y: Math.floor(i / WIDTH), vy: 0 });
    step(g, []);
  }
  assert.equal(g.health, 996);
  const tones = [1000, 750, 500, 250, 0].map((h) => fortressPalette(h)[2]);
  assert.ok(tones[0][2] > tones[0][0]);
  assert.ok(tones[4][0] > tones[4][1] * 3);
  for (let i = 1; i < 5; i++) assert.ok(tones[i][2] < tones[i - 1][2]);
});

test("only the finishing player earns the kill, including splash, chains and airstrikes, across lives and stages", () => {
  for (const ammo of ["bolt", "fire"] as const) {
    const g = newBattle(2);
    g.tiles.fill(".");
    g.freeze = 500;
    const [a, b] = g.players;
    Object.assign(b, { x: 8, y: 12, ammo, time: 30 });
    const [target, neighbor] = g.enemies;
    Object.assign(target, { x: 8, y: 10, hp: 3, kind: 3, prize: undefined });
    Object.assign(neighbor, { x: 9, y: 10, hp: 2, kind: 2, prize: undefined });
    damage(g, target, 1, a.seat);
    step(g, [{}, { fire: true }]);
    advance(g, 30);
    assert.deepEqual([a.score, a.kills, b.score, b.kills], [0, 0, 500, 2]);
    damage(g, target, 1, a.seat);
    assert.equal(a.kills, 0);
    collect(g, a, "bomb");
    advance(g, 740);
    assert.equal(a.kills, 1);
    assert.equal(a.score, 200);
    assert.equal(g.enemies.length, 1);
    const survivor = g.enemies[0];
    for (let i = 0; i < 18; i++) damage(g, survivor, 1, a.seat);
    g.freeze = 0;
    g.spawn = 30;
    advance(g, 400);
    assert.equal(a.kills, 2);
    assert.equal(a.score, 2200);
    assert.equal(g.score, a.score + b.score);
    b.shield = 0;
    b.hp = 1;
    hurt(g, b);
    advance(g, 190);
    assert.deepEqual([b.hp, b.kills, b.score], [20, 2, 500]);
    g.sent = waveSize(g.stage);
    step(g, []);
    nextStage(g);
    assert.equal(g.stage, 2);
    assert.deepEqual([a.kills, a.score, b.kills, b.score], [2, 2200, 2, 500]);
  }
});

test("one tap sends just one shot, holding uses the tier cap without any simultaneous burst", () => {
  for (let tier = 6; tier <= 10; tier++) {
    const g = range(),
      p = g.players[0];
    Object.assign(p, { tier, dir: "right", x: 0 });
    const commands = new Commands();
    commands.press("a", 0, "fire");
    commands.release("a");
    step(g, commands.read());
    for (let i = 0; i < 40; i++) step(g, commands.read());
    assert.equal(g.shots.length, 1);
    for (let i = 0; i < 128; i++) {
      const before = g.shots.length;
      step(g, [{ fire: true }]);
      assert.ok(g.shots.length <= before + 1);
    }
    assert.equal(g.shots.length, tier - 2);
    assert.equal(new Set(g.shots.map((s) => s.age)).size, tier - 2);
  }
});
test("scatter stays tight at close range and hits the two lanes on either side in every direction", () => {
  for (const [dir, dx, dy] of [
    ["up", 0, -1],
    ["down", 0, 1],
    ["left", -1, 0],
    ["right", 1, 0],
  ] as const) {
    const g = range(),
      p = g.players[0];
    Object.assign(p, {
      tier: 10,
      dir,
      x: dx < 0 ? WIDTH - 1 : dx > 0 ? 0 : 16,
      y: dy < 0 ? HEIGHT - 1 : dy > 0 ? 0 : 10,
    });
    const far = dx ? WIDTH - 3 : HEIGHT - 1;
    for (const offset of [0, -1, 1, 0, -2, 2]) {
      const key = index(p.x + dx * far - dy * offset, p.y + dy * far + dx * offset);
      g.tiles[key] = "b";
      fire(g, p);
      assert.equal(g.shots.length, 1);
      const shot = g.shots[0];
      for (let i = 0; i < 260 && g.shots.length; i++) {
        step(g, []);
        const lateral = Math.abs((shot.x - p.x) * dy - (shot.y - p.y) * dx);
        assert.ok(lateral <= 2.000001);
        if (i < 22) assert.ok(lateral < 0.25);
      }
      assert.equal(g.tiles[key], ".");
      assert.equal(g.shots.length, 0);
    }
  }
});
test("excavator finishes five runs before exploding, preserves queued hits and credits the 25th hit", () => {
  const { g, e, d } = tunnel();
  g.players.push(newBattle(2).players[1]);
  for (let i = 0; i < 24; i++) damage(g, e, 3, 0, "laser");
  damage(g, e, 1, 1);
  damage(g, e, 1, 0);
  assert.equal(e.hp, 1);
  assert.equal(g.score, 0);
  for (let n = 1; n <= 5; n++) {
    advance(g, 71);
    assert.equal(d.runs, n - 1);
    assert.equal(e.hp, 1);
    step(g, []);
    assert.equal(d.runs, n);
  }
  assert.equal(g.enemies.length, 0);
  assert.equal(g.players[1].kills, 1);
  assert.equal(g.players[1].score, 2000);
  assert.equal(g.loot.length, 1);
  assert.equal(g.blasts.length, 1);
});
test("a blocked escape counts once, even when there is nowhere to move", () => {
  const { g, e, d } = tunnel();
  g.tiles[index(5, 9)] = "s";
  for (let n = 1; n <= 5; n++) {
    for (let i = 0; i < 5; i++) damage(g, e, 1, 0);
    step(g, []);
    assert.equal(d.runs, n);
  }
  assert.equal(e.hp, 0);
  assert.equal(g.players[0].kills, 1);
});
test("throw frequency and flight speed rise linearly to 3x at one health", () => {
  for (let hp = 25; hp >= 1; hp--) assert.ok(Math.abs(throwRate(hp) - (1 + (25 - hp) / 12)) < 1e-9);
  for (const [hp, scale] of [
    [25, 1],
    [13, 2],
    [1, 3],
  ]) {
    const { g, e, d } = tunnel();
    e.hp = hp;
    e.speed = 0;
    tossBricks(g, e);
    assert.ok(Math.abs(g.blocks[0].duration * scale - 0.58) < 1e-9);
    g.blocks = [];
    d.build = 3.8;
    const ticks = Math.round(3.8 / STEP / scale);
    advance(g, ticks - 1);
    assert.equal(g.blocks.length, 0);
    step(g, []);
    assert.equal(g.blocks.length, 4);
  }
});

test("28 columns retain full map visibility and the muted ground changes even after a map cycle", () => {
  assert.equal(WIDTH, 28);
  assert.equal(HEIGHT, 15);
  const colors = new Set<string>();
  for (let i = 1; i <= 40; i++) {
    const tone = groundTone(i);
    assert.match(tone, /^hsl\([\d.]+ 21% 21%\)$/);
    colors.add(tone);
    for (const gate of GATES) assert.ok(gate >= 0 && gate < WIDTH);
  }
  assert.equal(colors.size, 40);
});

test("tiers 2 and 3 fire single straight rounds and refill just the free slot", () => {
  const g = newBattle(2);
  g.enemies = [];
  g.freeze = 20;
  g.tiles.fill(".");
  g.players.forEach((p, i) => Object.assign(p, { x: 1, y: 3 + i * 2, tier: i + 2, dir: "right" }));
  const held = [{ fire: true }, { fire: true }];
  const active = () => g.players.map((p) => g.shots.filter((s) => s.owner === p.seat).length);
  step(g, held);
  assert.deepEqual(active(), [1, 1]);
  advance(g, 16);
  step(g, held);
  assert.deepEqual(active(), [1, 1]);
  step(g, held);
  assert.deepEqual(active(), [2, 2]);
  for (let n = 0; n < 36; n++) step(g, held);
  assert.deepEqual(active(), [2, 3]);
  assert.ok(g.shots.every((s) => s.vx === 19 && s.vy === 0));
  for (const p of g.players) {
    const bullets = g.shots.filter((s) => s.owner === p.seat);
    assert.equal(new Set(bullets.map((s) => s.age)).size, p.tier);
    bullets[0].gone = true;
  }
  step(g, held);
  assert.deepEqual(active(), [2, 3]);
  assert.equal(g.shots.filter((s) => s.age === STEP).length, 2);
});
test("cruising excavator moves at 30 percent of its previous speed, sprint remains 15 cells per second", () => {
  const { g, e } = tunnel();
  const oldSpeed = 1.55 * 1.55;
  assert.equal(e.kind, 3);
  const x = e.x;
  advance(g, 60);
  assert.ok(Math.abs(e.x - x - oldSpeed * 0.3 * 0.5) < 1e-8);
  for (let i = 0; i < 5; i++) damage(g, e, 1, 0);
  const from = e.x;
  step(g, []);
  assert.equal(e.x - from, 15 * STEP);
});
test("air raids preserve both engineers, apply 30% of maximum once, and never give the last hit", () => {
  const g = newBattle(2);
  g.phase = "clear";
  g.stage = 16;
  nextStage(g);
  g.freeze = 100;
  g.enemies = g.enemies.filter((e) => e.excavator);
  assert.equal(g.enemies.length, 2);
  g.sent = waveSize(g.stage);
  for (const hp of [17.5, 10, 2.5, 1, 1]) {
    collect(g, g.players[0], "bomb");
    advance(g, 570);
    assert.equal(g.plane, undefined);
    assert.deepEqual(
      g.enemies.map((e) => e.hp),
      [hp, hp],
    );
    assert.equal(remaining(g), 2);
    assert.equal(g.score, 0);
    assert.equal(g.loot.length, 0);
  }
  g.freeze = 0;
  advance(g, 360);
  assert.ok(g.enemies.every((e) => e.excavator?.runs === 4));
  for (const e of g.enemies) damage(g, e, 1, 1);
  advance(g, 95);
  assert.equal(g.players[1].kills, 2);
  assert.equal(g.players[0].kills, 0);
  assert.equal(g.phase, "clear");
});
