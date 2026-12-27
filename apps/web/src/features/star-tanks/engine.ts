import { airstrike, detonate, flyOver, type Blast, type Flight, type Loot } from "./airstrike";
import { excavatorHits, hitsPerRun, maxRuns, throwRate, landBlock, masonry, tossBricks } from "./engineer";
import {
  BASE,
  BASE_HP,
  startPoint,
  walls,
  GATES,
  HEIGHT,
  WIDTH,
  battlefield,
  index,
  type Point,
  type Tile,
} from "./maps";

export const directions = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] } as const;
export type Direction = keyof typeof directions;
const turns = Object.keys(directions) as Direction[];
export type Input = { dir?: Direction; fire?: boolean; toggle?: boolean };
export const AMMO = { seek: "追踪弹", bolt: "闪电弹", fire: "火焰弹", laser: "激光弹" };
export type Ammo = keyof typeof AMMO;
export const gifts = {
  star: "火力 +1",
  gun: "火力 +3",
  heal: "生命 +8",
  repair: "基地 +250",
  boat: "渡河艇",
  guard: "护盾",
  freeze: "冰冻",
  bomb: "空中支援",
  speed: "速度 +5%",
  wall: "加固",
  ...AMMO,
};
export type Gift = keyof typeof gifts;
export const STEP = 1 / 120;
export const waveSize = (stage: number) => 30 + stage;
export const enemyCap = (stage: number) => Math.min(20, 3 + stage);
type Tank = Point & { hp: number; dir: Direction; cool: number };
export type Pilot = Tank & {
  seat: number;
  kills: number;
  score: number;
  speedLevel: number;
  tier: number;
  scatter: boolean;
  scatterIndex: number;
  slide: number;
  shield: number;
  boat: boolean;
  ammo?: Ammo;
  time: number;
  respawn: number;
  note: string;
  notice: number;
};
export type Enemy = Tank & {
  id: number;
  kind: number;
  excavator?: { hits: number; runs: number; finisher: number; dash: number; rest: number; build: number };
  prize?: Gift;
  travel: number;
  speed: number;
  target: number;
};
export type Shell = Point & {
  owner: number;
  vx: number;
  vy: number;
  tier: number;
  ammo?: Ammo;
  age: number;
  gone: boolean;
  hit?: Set<Enemy>;
  drift?: { dir: Direction; offset: number; speed: number };
};
export type Sound =
  | Ammo
  | "speed"
  | "jet"
  | "strike"
  | "release"
  | "enemy"
  | "switch"
  | "heal"
  | "drop"
  | "block"
  | "build"
  | "throw"
  | "shield"
  | "break"
  | "fail"
  | "shoot"
  | "hit"
  | "boom"
  | "power"
  | "clear"
  | "hurt";
export type Battle = ReturnType<typeof battlefield> & {
  difficulty: number;
  stage: number;
  stock: number;
  health: number;
  players: Pilot[];
  enemies: Enemy[];
  shots: Shell[];
  loot: Loot[];
  plane?: ReturnType<typeof airstrike>;
  blasts: Blast[];
  blocks: Flight[];
  spawn: number;
  sent: number;
  score: number;
  freeze: number;
  fort: number;
  clearTicks: number;
  phase: "fight" | "clear" | "lost";
  clock: number;
  effects: (Point & { age: number; color: string; end?: Point; size: number })[];
  sounds: Set<Sound>;
};
export const count = (tier: number) => (tier <= 3 ? tier : tier - 2);
export const sequentialFire = (tier: number) => tier === 2 || tier === 3;
export const remaining = (g: Battle) => waveSize(g.stage) - g.sent + g.enemies.length;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const tile = (g: Battle, p: Point) => g.tiles[index(p.x, p.y)];
const inside = ({ x, y }: Point) => x >= -0.5 && x < WIDTH - 0.5 && y >= -0.5 && y < HEIGHT - 0.5;
const shift = (p: Point, d: Direction, n = 1) => ({
  x: p.x + directions[d][0] * n,
  y: p.y + directions[d][1] * n,
});
const passable = (t: Tile, boat = false) => t === "." || t === "g" || t === "i" || (boat && t === "w");
function pilot(seat: number): Pilot {
  return {
    ...startPoint(seat),
    seat,
    kills: 0,
    score: 0,
    speedLevel: 0,
    dir: "up",
    hp: 20,
    cool: 0,
    tier: 1,
    scatter: true,
    scatterIndex: 0,
    slide: 0,
    shield: 3,
    boat: false,
    time: 0,
    respawn: 0,
    note: "",
    notice: 0,
  };
}
export function difficulty(level: number) {
  if (!Number.isInteger(level) || level < 1 || level > 10) throw new RangeError("难度为 1 到 10 档");
  return {
    rate: level <= 5 ? level / 5 : 1 + (level - 5) * 0.4,
    ratio: level <= 5 ? 0.5 + (level - 1) / 8 : 1 + (level - 5) * 0.1,
  };
}
export const interval = (level: number, random = Math.random()) => (0.5 + random) / difficulty(level).rate;
export function changeLevel(g: Battle, level: number) {
  const scale = difficulty(g.difficulty).rate / difficulty(level).rate;
  for (const e of g.enemies) e.cool *= scale;
  g.difficulty = level;
}
export function newBattle(n: 1 | 2, level = 3): Battle {
  difficulty(level);
  if (n !== 1 && n !== 2) throw new RangeError("请选择单人或双人");
  const g: Battle = {
    ...battlefield(1),
    difficulty: level,
    stage: 1,
    stock: 10 - n,
    health: BASE_HP,
    players: Array.from({ length: n }, (_, i) => pilot(i)),
    enemies: [],
    shots: [],
    loot: [],
    blasts: [],
    blocks: [],
    plane: undefined,
    effects: [],
    sounds: new Set(),
    spawn: 1.4,
    sent: 0,
    score: 0,
    freeze: 0,
    fort: 0,
    clearTicks: 0,
    phase: "fight",
    clock: 0,
  };
  openingWave(g);
  return g;
}
export function nextStage(g: Battle) {
  if (g.phase !== "clear") return;
  g.stage++;
  Object.assign(g, battlefield(g.stage), {
    enemies: [],
    shots: [],
    loot: [],
    blasts: [],
    blocks: [],
    plane: undefined,
    effects: [],
    spawn: 1.4,
    sent: 0,
    freeze: 0,
    fort: 0,
    clearTicks: 0,
    phase: "fight",
  });
  for (const p of g.players)
    Object.assign(p, startPoint(p.seat), { shield: Math.max(p.shield, 2), cool: 0, slide: 0, dir: "up" });
  openingWave(g);
}
function clearAt(g: Battle, p: Point, skip?: Tank) {
  return ![...g.players, ...g.enemies].some(
    (t) => t !== skip && t.hp > 0 && Math.abs(t.x - p.x) < 0.82 && Math.abs(t.y - p.y) < 0.82,
  );
}
function drivable(t: Tank, terrain: Tile, boat = false) {
  return passable(terrain, boat) || ("excavator" in t && !!t.excavator && masonry(terrain));
}
function valid(g: Battle, p: Point, t: Tank, boat = false) {
  for (const x of [p.x - 0.39, p.x + 0.39])
    for (const y of [p.y - 0.39, p.y + 0.39]) {
      if (!inside({ x, y }) || !drivable(t, tile(g, { x, y }), boat)) return false;
    }
  return clearAt(g, p, t);
}
const specials = Object.keys(AMMO) as Ammo[];
const utility: Gift[] = ["guard", "boat", "freeze", "wall"];
// A guaranteed progression mixed with rotating special shots and repairs.
function reward(g: Battle): Gift | undefined {
  const i = g.sent % 20,
    offset = g.stage - 1 + Math.floor(g.sent / 20);
  if (i === 0 || i === 5 || i === 11 || i === 16) return "star";
  if (i === 3 || i === 13) return "gun";
  if (i === 1 || i === 8 || i === 15) return specials[(offset + Math.floor(i / 7)) % 4];
  if (i === 7) return "heal";
  if (i === 10) return "repair";
  if (i === 4) return "bomb";
  if (i === 2 || i === 9 || i === 14) return "speed";
  if (i === 12 || i === 18) return utility[(offset * 3 + Math.floor(i / 7)) % utility.length];
}
function openingWave(g: Battle) {
  const n = enemyCap(g.stage);
  for (let i = 0; i < n; i++) deploy(g, 1 + Math.round((i * (WIDTH - 3)) / (n - 1)));
}
function deploy(g: Battle, openingX?: number) {
  if (g.sent >= waveSize(g.stage) || g.enemies.length >= enemyCap(g.stage)) return;
  const gate =
    openingX ??
    GATES.map((_, i) => GATES[(i + g.sent * 2) % GATES.length]).find((x) => clearAt(g, { x, y: 0 }));
  if (gate === undefined) return;
  const types = Math.min(10, 3 + Math.floor(g.stage / 2));
  const engineer = g.sent % 15 === 2 && g.enemies.filter((e) => e.excavator && e.hp > 0).length < 2;
  const kind = 1 + ((g.sent * 7 + Math.floor(g.sent / 3) + g.stage - 1) % types);
  g.enemies.push({
    id: -1 - g.sent,
    x: gate,
    y: 0,
    hp: engineer ? excavatorHits : kind,
    kind,
    excavator: engineer ? { build: 1.6, hits: 0, runs: 0, finisher: 0, dash: 0, rest: 0 } : undefined,
    dir: "down",
    speed:
      (engineer ? 0.3 : 1) *
      (1.55 * [1.35, 2.1, 1.55, 1.85, 1.3, 1.5, 2, 1.25, 1.1, 1.05][kind - 1] +
        Math.min(0.7, (g.stage - 1) * 0.025)),
    prize: reward(g),
    travel: 0,
    cool: interval(g.difficulty),
    target: g.sent % (g.players.length + 1),
  });
  g.sent++;
}
function spark(g: Battle, p: Point, color: string, size = 0.45, end?: Point) {
  g.effects.push({ x: p.x, y: p.y, color, size, age: 0, end: end ? { x: end.x, y: end.y } : undefined });
}
export function drop(g: Battle, p: Point, gift: Gift) {
  const free: Point[] = [];
  for (let i = 0; i < g.tiles.length; i++) {
    const pos = { x: i % WIDTH, y: Math.floor(i / WIDTH) };
    if (passable(g.tiles[i]) && !g.loot.some((item) => distance(item, pos) < 0.9)) free.push(pos);
  }
  const near = free.filter((q) => distance(q, p) >= 1.7 && distance(q, p) < 3.8);
  const spot =
    near[Math.floor(Math.random() * near.length)] ??
    free.reduce<Point | undefined>(
      (best, cur) => (!best || distance(cur, p) < distance(best, p) ? cur : best),
      undefined,
    );
  if (!spot) return;
  if (g.loot.length >= 5) g.loot.shift();
  g.loot.push({
    ...spot,
    gift,
    origin: { x: p.x, y: p.y },
    age: 0,
    duration: 0.62,
    lift: Math.min(2.35, Math.min(p.y, spot.y) + 0.2),
  });
}
function destroy(g: Battle, e: Enemy, owner: number, ammo?: Ammo) {
  if (e.hp <= 0) return;
  e.hp = 0;
  detonate(
    g,
    e,
    ammo === "bolt" ? "plasma" : ammo === "laser" ? "nova" : e.prize ? "solar" : "ember",
    2.6 + 0.1 * e.kind,
  );
  g.sounds.add("boom");
  const player = g.players[owner];
  const points = 100 * (e.excavator ? 20 : e.kind);
  player.kills++;
  player.score += points;
  g.score += points;
  if (e.prize) drop(g, e, e.prize);
}
function triggerDash(g: Battle, digger: NonNullable<Enemy["excavator"]>) {
  // Excess hits count toward the next trip, never restart one in progress.
  if (!digger.dash && digger.hits >= (digger.runs + 1) * hitsPerRun) {
    digger.dash = -1;
    digger.rest = 0;
    g.sounds.add("speed");
  }
}
function hitExcavator(g: Battle, e: Enemy, owner: number, airRaid: boolean) {
  const digger = e.excavator!;
  const cap = airRaid ? excavatorHits - 1 : excavatorHits;
  if (digger.hits >= cap) return;
  digger.hits = Math.min(cap, digger.hits + (airRaid ? excavatorHits * 0.3 : 1));
  if (digger.hits === excavatorHits) digger.finisher = owner;
  // Preserve fractional damage and wait for the last run before removing it.
  e.hp = Math.max(1, excavatorHits - digger.hits);
  triggerDash(g, digger);
  spark(g, e, "#ffd489", airRaid ? 0.75 : 0.3);
  g.sounds.add("hit");
}
function bombImpact(g: Battle, e: Enemy, owner: number) {
  if (e.excavator) hitExcavator(g, e, owner, true);
  else destroy(g, e, owner);
}
export function damage(g: Battle, e: Enemy, n: number, owner: number, ammo?: Ammo) {
  if (e.hp <= 0) return;
  if (e.excavator) return hitExcavator(g, e, owner, false);
  if (e.hp <= n) {
    destroy(g, e, owner, ammo);
    return;
  } else e.hp -= n;
  spark(g, e, "#ffd489", 0.3);
  g.sounds.add("hit");
}
export function collect(g: Battle, p: Pilot, item: Gift) {
  p.note = gifts[item];
  p.notice = 1.3;
  g.sounds.add(item === "speed" ? "speed" : item === "heal" || item === "repair" ? "heal" : "power");
  switch (item) {
    case "speed":
      p.speedLevel = Math.min(40, p.speedLevel + 1);
      break;
    case "star":
    case "gun":
      p.tier = Math.min(10, p.tier + (item === "gun" ? 3 : 1));
      break;
    case "heal":
      p.hp = Math.min(20, p.hp + 8);
      break;
    case "repair":
      g.health = Math.min(BASE_HP, g.health + 250);
      break;
    case "guard":
      p.shield = 12;
      break;
    case "freeze":
      g.freeze = 9;
      break;
    case "boat":
      p.boat = true;
      break;
    case "bomb":
      g.plane = airstrike(p.seat);
      g.sounds.add("jet");
      break;
    case "wall":
      g.fort = 18;
      for (const { x, y } of walls) {
        if (clearAt(g, { x, y }) && !g.loot.some((b) => b.x === x && b.y === y)) g.tiles[index(x, y)] = "f";
      }
      break;
    default:
      p.ammo = item;
      p.time = 30;
  }
}
export function hurt(g: Battle, p: Pilot) {
  if (p.hp <= 0 || p.shield > 0) return;
  p.hp--;
  p.speedLevel = Math.max(0, p.speedLevel - 1);
  p.tier = Math.max(1, p.tier - 1);
  p.notice = 0.75;
  p.note = "生命 −1";
  spark(g, p, "#ff8caf", 0.6);
  g.sounds.add("hurt");
  if (p.hp === 0) {
    detonate(g, p, "nova", 3.8);
    g.sounds.add("boom");
    p.time = 0;
    p.ammo = undefined;
    p.boat = false;
    if (g.stock > 0) {
      g.stock--;
      p.respawn = 1.5;
    }
  }
}
function revive(g: Battle, p: Pilot) {
  if (p.respawn <= 0) return;
  p.respawn -= STEP;
  if (p.respawn > 0) return;
  const start = startPoint(p.seat);
  const spots = Array.from({ length: WIDTH * HEIGHT }, (_, i) => ({ x: i % WIDTH, y: Math.floor(i / WIDTH) }));
  const point = spots.sort((a, b) => distance(a, start) - distance(b, start)).find((q) => valid(g, q, p));
  if (point) Object.assign(p, pilot(p.seat), point, { score: p.score, kills: p.kills });
  else p.respawn = 0.2;
}
const scatterLanes = [0, -1, 1, 0, -2, 2];
// Ease into the adjacent lanes over 18 cells, then stay parallel.
function spread(distance: number) {
  const t = Math.min(distance / 18, 1);
  return t * t * (3 - 2 * t);
}
export function fire(g: Battle, t: Pilot | Enemy) {
  const player = "seat" in t;
  const owner = player ? t.seat : t.id;
  const tier = player ? t.tier : 1;
  const ammo = player ? t.ammo : undefined;
  const scatter = player && tier >= 6 && t.scatter;
  const single = scatter || sequentialFire(tier);
  const limit = player ? (single ? count(tier) : 1) : 2;
  if ((single && t.cool > 1e-8) || g.shots.filter((s) => s.owner === owner && !s.gone).length >= limit) return;
  const n = single ? 1 : count(tier);
  const offsetLane = scatter ? scatterLanes[t.scatterIndex++ % scatterLanes.length] : 0;
  const [dx, dy] = directions[t.dir];
  const target = player ? t : g.players[t.target]?.hp ? g.players[t.target] : g.players.find((p) => p.hp > 0);
  const normal = target && target.tier >= 2 ? 19 : 11;
  const speed = player ? (ammo === "laser" ? 32 : normal) : normal * difficulty(g.difficulty).ratio;
  for (let i = 0; i < n; i++) {
    const offset = i - (n - 1) / 2;
    const lane = offset * Math.min(0.23, 0.6 / Math.max(1, n - 1));
    // Stagger dense parallel salvos so adjacent projectiles stay legible.
    const muzzle = n > 3 ? 0.34 - 0.14 * (i % 3) : 0.33;
    g.shots.push({
      x: t.x + dx * muzzle - dy * lane,
      y: t.y + dy * muzzle + dx * lane,
      vx: dx * speed,
      vy: dy * speed,
      drift: offsetLane && ammo !== "seek" ? { dir: t.dir, offset: offsetLane, speed } : undefined,
      tier,
      owner,
      ammo,
      age: 0,
      gone: false,
      hit: ammo === "laser" ? new Set() : undefined,
    });
  }
  if (player) {
    t.cool = single ? 0.15 : 0.23;
    g.sounds.add(ammo ?? "shoot");
  } else g.sounds.add("enemy");
}
function drive(g: Battle, p: Pilot, input: Input) {
  if (p.hp <= 0) {
    revive(g, p);
    return;
  }
  p.shield = Math.max(0, p.shield - STEP);
  p.notice = Math.max(0, p.notice - STEP);
  p.cool -= STEP;
  if (p.ammo && (p.time -= STEP) <= 1e-8) {
    p.ammo = undefined;
    p.time = 0;
  }
  if (input.toggle && p.tier >= 6) {
    p.scatter = !p.scatter;
    p.scatterIndex = 0;
    g.sounds.add("switch");
  }
  if (input.dir) {
    p.dir = input.dir;
    p.slide = tile(g, p) === "i" ? 0.24 : 0;
  }
  if (input.dir || p.slide > 0) {
    p.slide -= STEP;
    const stride = 5.2 * (1 + p.speedLevel * 0.05) * STEP;
    const next = shift(p, p.dir, stride);
    // Ease into narrow lanes while turning instead of snagging on a corner.
    const axis = directions[p.dir][0] ? "y" : "x";
    const diff = Math.round(next[axis]) - next[axis];
    if (Math.abs(diff) < 0.28) next[axis] += Math.sign(diff) * Math.min(Math.abs(diff), stride);
    if (valid(g, next, p, p.boat)) Object.assign(p, next);
    else if (Math.abs(diff) < 0.28) {
      const align = { ...p, [axis]: next[axis] };
      if (valid(g, align, p, p.boat)) p[axis] = align[axis];
    }
  }
  if (input.fire && p.cool <= 1e-8) fire(g, p);
  const item = g.loot.find((b) => b.age >= b.duration && distance(p, b) < 0.7);
  if (item) {
    g.loot.splice(g.loot.indexOf(item), 1);
    collect(g, p, item.gift);
  }
}
function stopDash(g: Battle, e: Enemy) {
  const digger = e.excavator!;
  digger.dash = 0;
  if (++digger.runs === maxRuns) {
    destroy(g, e, digger.finisher);
    return;
  }
  digger.rest = 0.45;
  tossBricks(g, e);
  digger.build = 0.75;
  triggerDash(g, digger);
}
function escapeRoute(g: Battle, e: Enemy) {
  let best = -Infinity,
    length = 0;
  for (const d of turns) {
    let n = 0;
    while (n < 9 && valid(g, shift(e, d, n + 1), e)) n++;
    if (!n) continue;
    const end = shift(e, d, n);
    const separation = Math.min(...g.players.filter((p) => p.hp > 0).map((p) => distance(p, end)), 12);
    const score = n + separation * 0.45;
    if (score > best) {
      best = score;
      e.dir = d;
      length = n;
    }
  }
  return length;
}
function incoming(g: Battle, e: Enemy) {
  if (e.hp <= 0) return;
  const pilot = g.players[e.target],
    goal = pilot?.hp
      ? pilot
      : {
          x: Math.round(BASE.x + Math.sign(e.x - BASE.x) * 0.5),
          y: Math.round(BASE.y + Math.sign(e.y - BASE.y) * 0.5),
        };
  const digger = e.excavator;
  if (digger) {
    if (digger.dash === -1 && e.travel <= 0) {
      digger.dash = escapeRoute(g, e);
      if (!digger.dash) {
        stopDash(g, e);
        return;
      }
    }
    if (!digger.dash) {
      if ((digger.build -= STEP * throwRate(e.hp)) <= 1e-8) {
        tossBricks(g, e);
        digger.build += 3.8;
      }
      if (digger.rest > 0) {
        digger.rest -= STEP;
        return;
      }
    }
  } else e.cool -= STEP;
  if (!digger && e.cool <= 0) {
    const aim = turns.find((d) => {
      const [dx, dy] = directions[d];
      return dx
        ? Math.abs(goal.y - e.y) < 0.43 && (goal.x - e.x) * dx > 0
        : Math.abs(goal.x - e.x) < 0.43 && (goal.y - e.y) * dy > 0;
    });
    const heading = e.dir;
    if (aim) e.dir = aim;
    fire(g, e);
    e.dir = heading;
    e.cool += interval(g.difficulty);
  }
  if (e.travel <= 0 && digger?.dash) e.travel = 1;
  if (e.travel <= 0) {
    const options = turns.filter((d) => {
      const q = shift(e, d);
      return inside(q) && drivable(e, tile(g, q)) && clearAt(g, q, e);
    });
    const forward = options.filter((d) => turns.indexOf(d) !== (turns.indexOf(e.dir) + 2) % 4);
    const choices = forward.length ? forward : options;
    if (!choices.length) return;
    if (Math.random() < 0.68) choices.sort((a, b) => distance(shift(e, a), goal) - distance(shift(e, b), goal));
    else if (Math.random() < 0.65 && choices.includes(e.dir)) choices.unshift(e.dir);
    else choices.unshift(choices[Math.floor(Math.random() * choices.length)]);
    e.dir = choices[0];
    e.travel = 1;
  }
  const delta = Math.min(e.travel, (digger?.dash ? 15 : e.speed) * STEP),
    next = shift(e, e.dir, delta);
  if (valid(g, next, e)) {
    Object.assign(e, next);
    e.travel -= delta;
    if (e.travel <= 0) {
      e.x = Math.round(e.x);
      e.y = Math.round(e.y);
      if (digger && digger.dash > 0 && --digger.dash === 0) stopDash(g, e);
    }
  } else {
    if (digger?.dash) stopDash(g, e);
    e.dir = turns[(turns.indexOf(e.dir) + 2) % 4];
    e.travel = 1 - e.travel;
  }
}
function steer(g: Battle, s: Shell) {
  const target = g.enemies.filter((e) => e.hp > 0).sort((a, b) => distance(a, s) - distance(b, s))[0];
  if (!target) return;
  const speed = Math.hypot(s.vx, s.vy),
    a = Math.atan2(s.vy, s.vx);
  const turn = Math.atan2(target.y - s.y, target.x - s.x) - a;
  const heading = a + Math.max(-0.12, Math.min(0.12, Math.atan2(Math.sin(turn), Math.cos(turn))));
  s.vx = speed * Math.cos(heading);
  s.vy = speed * Math.sin(heading);
}
function impact(g: Battle, s: Shell) {
  const pos = index(s.x, s.y),
    wall = g.tiles[pos];
  if (wall === "h") {
    if (s.owner < 0) {
      g.health = Math.max(0, g.health - 1);
      spark(g, s, "#ff7090");
      g.sounds.add("hurt");
    }
    s.gone = true;
    return;
  }
  if (wall === "g" && s.tier >= 8) g.tiles[pos] = ".";
  // The exposed excavator above a brick is still a valid target.
  const exposed =
    s.owner >= 0 && masonry(wall) && g.enemies.find((e) => e.excavator && e.hp > 0 && distance(s, e) <= 0.72);
  if (!exposed && (masonry(wall) || wall === "s" || wall === "f")) {
    if (wall === "b" || (wall === "s" && s.tier >= 6)) g.tiles[pos] = ".";
    else if (wall === "r" && s.tier >= 4) g.tiles[pos] = "b";
    else if (wall === "R" && s.tier >= 4) g.tiles[pos] = "r";
    if (g.tiles[pos] !== wall) {
      g.sounds.add("break");
      detonate(g, { x: Math.round(s.x), y: Math.round(s.y) }, "ember", 1.3, 0.28);
    } else g.sounds.add("block");
    spark(g, s, "#ffc37e", 0.25);
    s.gone = true;
    return;
  }
  if (s.owner < 0) {
    const p = g.players.find((p) => p.hp > 0 && distance(s, p) < 0.48);
    if (p) {
      if (p.shield > 0) g.sounds.add("shield");
      hurt(g, p);
      s.gone = true;
    }
    return;
  }
  for (const e of g.enemies) {
    if (e.hp <= 0 || s.hit?.has(e) || (e !== exposed && distance(s, e) > (e.excavator ? 0.62 : 0.5))) continue;
    damage(g, e, s.ammo === "laser" ? 3 : s.ammo ? 2 : 1, s.owner, s.ammo);
    if (s.ammo === "laser") {
      s.hit!.add(e);
      continue;
    }
    if (s.ammo === "bolt") {
      const others = g.enemies
        .filter((o) => o !== e && o.hp > 0 && distance(e, o) < 4)
        .sort((a, b) => distance(a, e) - distance(b, e));
      for (const o of others.slice(0, 3)) {
        spark(g, e, "#95f8ff", 1, o);
        damage(g, o, 2, s.owner, s.ammo);
      }
    }
    if (s.ammo === "fire") {
      detonate(g, s, "ember", 4, 0.55);
      for (const o of g.enemies) if (o !== e && distance(o, s) < 1.65) damage(g, o, 2, s.owner, s.ammo);
    }
    s.gone = true;
    break;
  }
}
// Test the relative segment, not only its end. A laser and a fast enemy
// round can move more than one collision diameter in a single tick.
function meets(a: Shell, b: Shell) {
  const x = a.x - b.x,
    y = a.y - b.y;
  const vx = (a.vx - b.vx) * STEP,
    vy = (a.vy - b.vy) * STEP;
  const t = Math.max(0, Math.min(1, (x * vx + y * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(x - vx * t, y - vy * t) < 0.21;
}
function advanceShots(g: Battle) {
  for (const s of g.shots) {
    if (s.ammo === "seek") steer(g, s);
    else if (s.drift) {
      const { dir, offset, speed } = s.drift;
      const [dx, dy] = directions[dir];
      const lateral = (offset * (spread((s.age + STEP) * speed) - spread(s.age * speed))) / STEP;
      s.vx = dx * speed - dy * lateral;
      s.vy = dy * speed + dx * lateral;
    }
    s.age += STEP;
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;
    if (!inside(s) || s.age > 9) s.gone = true;
  }
  for (const s of g.shots) {
    if (s.gone || s.owner < 0) continue;
    const opposite = g.shots.find((o) => !o.gone && o.owner < 0 && meets(o, s));
    if (opposite) {
      opposite.gone = true;
      s.gone = s.ammo !== "laser";
      spark(g, s, "#a1f4ff", 0.24);
    }
  }
  for (const s of g.shots) if (!s.gone) impact(g, s);
  g.shots = g.shots.filter((s) => !s.gone);
}
export function step(g: Battle, inputs: Input[]) {
  if (g.phase === "lost") return;
  g.clock += STEP;
  for (const b of g.blasts) b.age += STEP;
  g.blasts = g.blasts.filter((b) => b.age < b.duration);
  for (const item of g.loot)
    if (item.age < item.duration) {
      item.age += STEP;
      if (item.age >= item.duration) g.sounds.add("drop");
    }
  for (const effect of g.effects) effect.age += STEP;
  g.effects = g.effects.filter((e) => e.age < 0.26);
  if (g.phase === "clear") {
    if (--g.clearTicks <= 0) nextStage(g);
    return;
  }
  for (const b of g.blocks) {
    b.age += STEP;
    if (b.age >= b.duration) landBlock(g, b);
  }
  g.blocks = g.blocks.filter((b) => b.age < b.duration);
  flyOver(g, STEP, bombImpact);

  if (g.fort > 0 && (g.fort -= STEP) <= 0) g.tiles = g.tiles.map((t) => (t === "f" ? "b" : t));
  for (const p of g.players) drive(g, p, inputs[p.seat] ?? {});
  if (g.freeze > 0) g.freeze -= STEP;
  else {
    for (const e of g.enemies) incoming(g, e);
    if (
      !g.plane &&
      g.sent < waveSize(g.stage) &&
      (g.spawn -= STEP) <= 0 &&
      g.enemies.length < enemyCap(g.stage)
    ) {
      deploy(g);
      g.spawn = Math.max(0.7, 1.75 - 0.04 * g.stage);
    }
  }
  advanceShots(g);
  g.enemies = g.enemies.filter((e) => e.hp > 0);
  if (!g.health || g.players.every((p) => !p.hp && !p.respawn)) {
    g.plane = undefined;
    g.phase = "lost";
    g.sounds.add("fail");
  } else if (!g.plane && remaining(g) === 0) {
    g.phase = "clear";
    g.clearTicks = 3 / STEP;
    g.shots = [];
    g.blocks = [];
    g.sounds.add("clear");
  }
}
