import { PHYSICS, type Level, type Platform, type Scene, type PickupKind, type EnemyKind } from './model';

export function randomSource(seed: number) {
  let a = seed >>> 0;
  return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function jumpReach(down: number) {
  const discriminant = PHYSICS.jump ** 2 + 2 * PHYSICS.gravity * down;
  return discriminant < 0 ? 0 : PHYSICS.walk * (PHYSICS.jump + Math.sqrt(discriminant)) / PHYSICS.gravity;
}
type Landing = Pick<Platform, 'y' | 'amplitude'>;
/** Both lift extremes are considered; reserve room for a full body and imperfect takeoff. */
export function safeGap(a: Landing, b: Landing) {
  return Math.max(0, jumpReach(b.y - a.y - a.amplitude - b.amplitude) - PHYSICS.width - 32);
}
// Four steps use at most 80% of a base jump. Lifts consume part of that budget.
export const STEP_HEIGHT = Math.floor(PHYSICS.jump ** 2 / (2 * PHYSICS.gravity) * .8 / 4);
function nextHeight(previous: Platform, amplitude: number, random: () => number) {
  const max = 4 - Math.ceil((amplitude + previous.amplitude) / STEP_HEIGHT);
  const choices = [-4, -3, -2, -1, 1, 2, 3, 4]
    .filter(n => Math.abs(n) <= max)
    .map(n => previous.y + n * STEP_HEIGHT)
    .filter(y => y >= 300 && y <= 490);
  return choices[Math.floor(random() * choices.length)];
}
export function generateLevel(world: number, scene: Scene, seed: number): Level {
  if (!Number.isSafeInteger(world) || world < 1 || ![0, 1, 2].includes(scene) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('关卡参数无效');
  const random = randomSource(seed), range = (lo: number, hi: number) => Math.round((lo + random() * (hi - lo)) * 10) / 10;
  const difficulty = 1 - Math.exp(-Math.max(0, world - 3) / 8);
  const level: Level = { generatorVersion: 3, seed, world, scene, length: PHYSICS.length, platforms: [], pickups: [], enemies: [], traps: [] };
  const add = (x: number, y: number, w: number, kind: Platform['kind'] = scene === 1 ? 'cloud' : 'ground'): Platform => {
    const p: Platform = { id: level.platforms.length, x, y, w, kind, amplitude: kind === 'rise' || kind === 'sink' ? 20 : 0, phase: range(0, Math.PI * 2), period: range(3.4, 5) };
    level.platforms.push(p); return p;
  };
  add(0, 438, 480, 'ground');
  const end = scene === 2 ? PHYSICS.length - PHYSICS.arena : PHYSICS.length - 420;
  let step = 0;
  while (level.platforms.at(-1)!.x + level.platforms.at(-1)!.w < end) {
    const previous = level.platforms.at(-1)!;
    const progress = previous.x + previous.w;
    let kind: Platform['kind'] = scene === 1 ? 'cloud' : (scene === 2 && world > 3 && random() < .2 ? 'ice' : 'ground');
    if (world > 8 && step % 4 === 2) kind = (['fall', 'rise', 'sink'] as const)[Math.floor(random() * 3)];
    const amplitude = kind === 'rise' || kind === 'sink' ? 20 : 0;
    const y = nextHeight(previous, amplitude, random);
    const limit = safeGap(previous, { y, amplitude });
    // The first two steps teach jumping on solid land. Space out early pits.
    const hasGap = scene === 1 || step % 5 === 2 || (world > 3 && step > 0 && random() < .15 + difficulty * .6);
    const gap = hasGap ? range(Math.min(56, limit * .8), limit * (.86 + difficulty * .13)) : 0;
    const x = progress + gap;
    // A base walker needs to reach the far edge before a crumbling floor falls.
    const w = Math.min(end - x, kind === 'fall' ? 210 : range(210 + (1 - difficulty) * 40, 265 + (1 - difficulty) * 220));
    if (w < 210) { previous.w = end - previous.x; break; }
    if (kind === 'fall' && end - x - w < 360) kind = scene === 1 ? 'cloud' : 'ground';
    add(x, y, w, kind); step++;
  }
  const prev = level.platforms.at(-1)!;
  if (scene === 2) {
    const ay = prev.y;
    if (world < 8) add(end, ay, PHYSICS.arena, 'ground');
    else {
      const floor = { y: ay, amplitude: 0 };
      const gap = Math.floor(safeGap(floor, floor) * (.8 + difficulty * .18));
      add(end, ay, 390, 'ground'); add(end + 390 + gap, ay, 360, 'ground');
      add(end + 750 + 2 * gap, ay, PHYSICS.arena - 750 - 2 * gap, 'ground');
    }
  } else add(end, prev.y, 420, 'ground');
  const pickup = (kind: PickupKind, p: Platform, x: number, height = 35) => level.pickups.push({ id: `p${level.pickups.length}`, kind, platform: p.id, x, y: p.y - height });
  pickup('hammer', level.platforms[0], 220);
  pickup('apple', level.platforms[0], 310);
  pickup('banana', level.platforms[0], 380);
  const enemyKinds: EnemyKind[] = scene === 0 ? ['frog', 'snail', 'lizard', 'hedgehog'] : scene === 1 ? ['octopus', 'bat', 'frog'] : ['bat', 'hedgehog', 'snail', 'lizard'];
  for (const p of level.platforms) {
    if (p.id === 0 || p.x >= end) continue;
    const hasTrap = p.id % (world > 8 ? 3 : 7) === 2 && !['fall', 'rise', 'sink'].includes(p.kind);
    const x = p.x + p.w * (hasTrap ? .25 : .5);
    if (p.id % 4 === 1) pickup((['potion', 'firewheel', 'scooter', 'ring'] as const)[Math.floor(p.id / 4) % 4], p, x);
    else {
      // The last fruit marks a jump over the hazard instead of sitting inside it.
      pickup('apple', p, p.x + p.w * .27);
      pickup('banana', p, p.x + p.w * .5, hasTrap ? 95 : 70);
      pickup('grapes', p, p.x + p.w * .73, hasTrap ? 130 : 35);
    }
    if (random() < .25 + difficulty * .68) {
      const n = scene === 0 && difficulty > .6 && p.w > 250 ? 2 : 1;
      for (let e = 0; e < n; e++) level.enemies.push({ id: `e${level.enemies.length}`, kind: enemyKinds[Math.floor(random() * enemyKinds.length)], platform: p.id, x: p.x + p.w * (.45 + .27 * e), y: p.y, phase: range(0, 6.28), hp: 1, shotAt: -range(0, 4) });
    }
    if (hasTrap) {
      const kinds = world > 8 ? ['flame', 'pusher', 'boulder', 'rock'] as const : ['rock', 'flame'] as const;
      level.traps.push({ kind: kinds[Math.floor(random() * kinds.length)], platform: p.id, x: p.x + p.w * .7, phase: range(0, 6), fired: -99 });
    }
  }
  if (scene === 2) { const p = level.platforms.find(p => p.x === end)!; pickup('hammer', p, end + 100); }
  return level;
}

export function platformY(p: Platform, time: number, fallen: Record<string, number>): number {
  const start = fallen[p.id];
  if (p.kind === 'fall' && start !== undefined) {
    const dt = time - start;
    if (dt > .8 && dt < 4.5) return p.y + Math.min(1200, (dt - .8) ** 2 * 460);
  }
  const direction = p.kind === 'sink' ? -1 : 1;
  return p.y + direction * p.amplitude * Math.sin(time * Math.PI * 2 / p.period + p.phase);
}
