import type { Position } from "./position";

export const KOMI = 7.5;
export const newGo = (size: number): Position => ({ cells: Array(size * size).fill(0), turn: 1 });

const neighborTables = new Map<number, number[][]>();
function neighbors(cells: number[]) {
  const n = Math.sqrt(cells.length);
  let table = neighborTables.get(n);
  if (!table) {
    table = cells.map((_, i) =>
      [i - n, i + n, i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1].filter((p) => p >= 0 && p < cells.length),
    );
    neighborTables.set(n, table);
  }
  return table;
}

// Flood either a string of stones or a connected empty region.
function group(cells: number[], start: number) {
  const points = new Set([start]),
    border = new Set<number>(),
    adjacent = neighbors(cells);
  for (const p of points)
    for (const q of adjacent[p]) {
      if (cells[q] === cells[start]) points.add(q);
      else border.add(q);
    }
  const liberties = [...border].filter((p) => !cells[p]);
  return { points, border, liberties };
}

export function markGroup(cells: number[], at: number, dead: Set<number>) {
  if (!cells[at]) return dead;
  const next = new Set(dead);
  for (const p of group(cells, at).points) {
    if (dead.has(at)) next.delete(p);
    else next.add(p);
  }
  return next;
}

export function pass(state: Position): Position {
  return {
    cells: state.cells,
    turn: 3 - state.turn,
    move: { path: [], taken: [] },
    review: state.move?.path.length === 0,
  };
}

function tryStone(state: Position, at: number, seen: Set<string>) {
  const { turn } = state;
  if (state.cells[at] !== 0) return "这里有棋子了，换个交叉点吧";
  const cells = state.cells.slice(),
    taken: number[] = [];
  cells[at] = turn;
  for (const p of neighbors(cells)[at]) {
    if (cells[p] !== 3 - turn) continue;
    const enemy = group(cells, p);
    if (!enemy.liberties.length)
      for (const q of enemy.points) {
        cells[q] = 0;
        taken.push(q);
      }
  }
  const own = group(cells, at);
  if (!own.liberties.length) return "这里没有气，也提不到子，换一处吧";
  if (seen.has(cells.join(""))) return "不能让棋盘回到之前的样子，先下别处吧";
  return { next: { cells, turn: 3 - turn, move: { path: [at], taken } }, own };
}

export function playGo(history: Position[], at: number): Position | string {
  const state = history.at(-1)!;
  if (state.review || state.result) return "这盘棋已停下";
  const outcome = tryStone(state, at, new Set(history.map((s) => s.cells.join(""))));
  return typeof outcome === "string" ? outcome : outcome.next;
}

// During play limit influence to nearby stones. At review count whole surrounded
// regions, splitting neutral points evenly under Chinese area scoring.
export function countGo(board: number[], dead: Set<number>, final: boolean) {
  const cells = board.map((c, i) => (dead.has(i) ? 0 : c)),
    adjacent = neighbors(cells);
  const owners = cells.slice(),
    visited = new Set<number>();
  const n = Math.sqrt(cells.length);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] || visited.has(i)) continue;
    const { points, border } = group(cells, i);
    const colors = new Set([...border].map((p) => cells[p]));
    const surrounded = colors.size === 1 ? [...colors][0] : 0;
    for (const p of points) {
      visited.add(p);
      if (final || (surrounded && points.size <= n)) {
        owners[p] = surrounded;
        continue;
      }
      let influence = 0;
      const x = p % n,
        y = Math.floor(p / n);
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (!d || d > 3 || x + dx < 0 || x + dx >= n || y + dy < 0 || y + dy >= n) continue;
          const c = cells[(y + dy) * n + x + dx];
          if (c) influence += (c === 1 ? 1 : -1) * [0, 4, 2, 1][d];
        }
      if (Math.abs(influence) >= 5 && !adjacent[p].some((q) => cells[q] === (influence > 0 ? 2 : 1)))
        owners[p] = influence > 0 ? 1 : 2;
    }
  }
  const totals = [0, 0, 0];
  for (const owner of owners) totals[owner]++;
  const half = final ? totals[0] / 2 : 0;
  const black = totals[1] + half,
    white = totals[2] + half + KOMI;
  const margin = black - white;
  return { owners, black, white, neutral: totals[0], margin, leader: margin > 0 ? "黑方" : "白方" };
}

export function goAI(history: Position[], random = Math.random): Position {
  const state = history.at(-1)!,
    { cells, turn } = state,
    n = Math.sqrt(cells.length);
  const adjacent = neighbors(cells),
    seen = new Set(history.map((s) => s.cells.join("")));
  const rescue = new Set<number>(),
    attack = new Set<number>(),
    visited = new Set<number>();
  for (let i = 0; i < cells.length; i++)
    if (cells[i] && !visited.has(i)) {
      const g = group(cells, i);
      for (const p of g.points) visited.add(p);
      if (g.liberties.length === 1 && cells[i] === turn) rescue.add(g.liberties[0]);
      if (g.liberties.length === 2 && cells[i] !== turn) g.liberties.forEach((p) => attack.add(p));
    }
  let best: Position | undefined,
    high = -Infinity;
  const estimate = countGo(cells, new Set(), false);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i]) continue;
    const play = tryStone(state, i, seen);
    if (typeof play === "string") continue;
    const taken = play.next.move.taken.length;
    const liberties = play.own.liberties.length;
    const save = rescue.has(i) && liberties >= 2;
    if (!taken && !save) {
      if (state.move?.path.length === 0 || liberties < 2 || adjacent[i].every((p) => cells[p] === turn)) continue;
      if (estimate.owners[i] === turn && !attack.has(i)) continue;
      if (history.length > cells.length * 1.35) continue;
    }
    const x = i % n,
      y = Math.floor(i / n),
      edge = Math.min(x, y, n - 1 - x, n - 1 - y);
    const score =
      taken * 80 +
      Number(save) * 35 +
      Number(attack.has(i)) * 8 +
      Math.min(edge, 2) * 2 +
      Math.min(liberties, 4) +
      adjacent[i].filter((q) => cells[q]).length +
      random() * 5;
    if (score > high) {
      high = score;
      best = play.next;
    }
  }
  return best ?? pass(state);
}
