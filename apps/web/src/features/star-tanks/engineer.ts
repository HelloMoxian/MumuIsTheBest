import { WIDTH, HEIGHT, index, type Tile, type Point } from "./maps";
import type { Battle, Enemy } from "./engine";
export const hitsPerRun = 5,
  maxRuns = 5,
  excavatorHits = hitsPerRun * maxRuns;
export function throwRate(hp: number) {
  return 1 + 2 * Math.max(0, Math.min(1, (excavatorHits - hp) / (excavatorHits - 1)));
}
const walkable = (t: Tile) => t === "." || t === "i" || t === "g";
export const masonry = (t: Tile) => t === "b" || t === "r" || t === "R";

// Removing this square must leave its walkable neighbors mutually reachable.
// Run only for a brick about to land, never per render or per moving tank.
export function keepsRoutes(tiles: Tile[], block: number) {
  const pending = new Set<number>();
  const seen = new Uint8Array(tiles.length);
  seen[block] = 1;
  const neighbors = (n: number) =>
    [n - WIDTH, n + WIDTH, ...(n % WIDTH ? [n - 1] : []), ...(n % WIDTH !== WIDTH - 1 ? [n + 1] : [])].filter(
      (i) => walkable(tiles[i]),
    );
  for (const n of neighbors(block)) pending.add(n);
  if (pending.size <= 1) return true;
  const queue = [...pending].slice(0, 1);
  seen[queue[0]] = 1;
  for (let i = 0; i < queue.length && pending.size; i++) {
    const at = queue[i];
    pending.delete(at);
    for (const n of neighbors(at))
      if (!seen[n]) {
        seen[n] = 1;
        queue.push(n);
      }
  }
  return !pending.size;
}
export function tossBricks(g: Battle, e: Enemy) {
  const radius = 6;
  const candidates: Point[] = [],
    bricks: Point[] = [];
  for (let y = Math.max(1, Math.round(e.y) - radius); y <= Math.min(HEIGHT - 4, e.y + radius); y++) {
    for (let x = Math.max(0, Math.round(e.x) - radius); x <= Math.min(WIDTH - 1, e.x + radius); x++) {
      const distance = Math.hypot(x - e.x, y - e.y);
      if (distance < 1.6 || distance > radius || g.blocks.some((b) => b.x === x && b.y === y)) continue;
      const t = g.tiles[index(x, y)];
      if (t === "b" || t === "r") bricks.push({ x, y });
      if (t === ".") candidates.push({ x, y });
    }
  }
  for (let i = 0; i < 4 && g.blocks.length < 24; i++) {
    const pool = i < 2 && bricks.length ? bricks : candidates;
    if (!pool.length) continue;
    const [target] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    g.blocks.push({
      ...target,
      origin: { x: e.x, y: e.y },
      age: 0,
      duration: (0.58 + 0.06 * i) / throwRate(e.hp),
      lift: 1.6 + i * 0.32,
    });
  }
  g.sounds.add("throw");
}
export function landBlock(g: Battle, point: Point) {
  const { x, y } = point;
  const i = index(x, y),
    t = g.tiles[i];
  if (y <= 0 || y >= HEIGHT - 3 || x < 0 || x >= WIDTH) return;
  if (t === "b" || t === "r") g.tiles[i] = t === "b" ? "r" : "R";
  else if (
    t === "." &&
    ![...g.enemies, ...g.players, ...g.loot].some(
      (o) => Math.abs(o.x - x) < 0.94 && Math.abs(o.y - y) < 0.94,
    ) &&
    keepsRoutes(g.tiles, i)
  )
    g.tiles[i] = "b";
  else return;
  g.sounds.add("build");
}
