import { HEIGHT, WIDTH, type Point } from "./maps";
import type { Battle, Gift } from "./engine";

export const palettes = ["ember", "solar", "plasma", "nova"] as const;
export type Palette = (typeof palettes)[number];
export type Blast = Point & {
  palette: Palette;
  diameter: number;
  age: number;
  duration: number;
  angle: number;
};
export type Flight = Point & { origin: Point; duration: number; age: number; lift: number };
export type Loot = Flight & { gift: Gift };
export type Bomb = Flight & { variant: number };
export const SPAN = 8;
export const LANES = 8;
export const PASSES = 14;
export function airstrike(owner: number) {
  return {
    owner,
    struck: new Set<number>(),
    x: -SPAN / 2,
    y: (HEIGHT - 1) / 2,
    column: 0,
    bombs: [] as Bomb[],
  };
}
export function arc(f: Flight, t = f.age / f.duration) {
  const k = Math.max(0, Math.min(1, t));
  return {
    x: f.origin.x + (f.x - f.origin.x) * k,
    y: f.origin.y + (f.y - f.origin.y) * k - 4 * k * (1 - k) * f.lift,
  };
}

export function detonate(g: Battle, p: Point, palette: Palette, diameter: number, duration = 0.65) {
  if (g.blasts.length >= 64) g.blasts.shift();
  g.blasts.push({ x: p.x, y: p.y, palette, diameter, duration, age: 0, angle: Math.random() * Math.PI * 2 });
}

export function flyOver(
  g: Battle,
  dt: number,
  hit: (g: Battle, e: Battle["enemies"][number], owner: number) => void,
) {
  const plane = g.plane;
  if (!plane) return;
  // Several bombs cover the same tile. A surviving excavator takes
  // damage only once, including the final sweep for moving enemies.
  const strike = (e: Battle["enemies"][number]) => {
    if (e.hp <= 0 || plane.struck.has(e.id)) return;
    plane.struck.add(e.id);
    hit(g, e, plane.owner);
  };
  plane.x += 11.5 * dt;
  const tail = plane.x - SPAN * 0.42;
  const width = WIDTH / PASSES;
  // Each pass releases a fan of bombs from the tail across eight lanes.
  if (plane.column < PASSES && tail >= plane.column * width) {
    const col = plane.column++;
    for (let i = 0; i < LANES; i++) {
      const y = ((i + 0.5) * HEIGHT) / LANES - 0.5;
      plane.bombs.push({
        origin: { x: tail, y: plane.y + (i - 3.5) * 0.18 },
        x: (col + 0.5) * width - 0.5,
        y,
        age: 0,
        lift: 0.75,
        duration: 0.44 + Math.abs(i - 3.5) * 0.055 + Math.random() * 0.07,
        variant: (col + i) % 3,
      });
    }
    g.sounds.add("release");
  }
  for (const b of plane.bombs) {
    b.age += dt;
    if (b.age < b.duration) continue;
    detonate(g, b, b.variant === 1 ? "solar" : "ember", 3.35 + 0.65 * b.variant, 0.53 + Math.random() * 0.15);
    g.sounds.add("strike");
    for (const e of g.enemies) {
      // A tank crossing behind the front is still inside the swept strip.
      if (e.x <= b.x + width / 2 && Math.abs(e.y - b.y) <= HEIGHT / LANES / 2 + 0.5) strike(e);
    }
  }
  plane.bombs = plane.bombs.filter((b) => b.age < b.duration);
  if (plane.column === PASSES && !plane.bombs.length) {
    // Close gaps between staggered impacts for moving targets.
    for (const e of g.enemies) strike(e);
    g.plane = undefined;
    g.spawn = Math.max(g.spawn, 1);
  }
}
