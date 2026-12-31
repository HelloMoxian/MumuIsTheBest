import { relocate, type Position } from "./position";

// Cube coordinates on the triangular lattice. One large coordinate is an arm.
export const holes: { x: number; y: number; home: number; target: number; cube: number[] }[] = [];
const index = new Map<string, number>();
for (let r = -8; r <= 8; r++)
  for (let q = -8; q <= 8; q++) {
    const cube = [r, q, -r - q];
    if (cube.filter((c) => Math.abs(c) > 4).length > 1) continue;
    index.set(q + "," + r, holes.length);
    holes.push({
      x: q + r / 2,
      y: (r * Math.sqrt(3)) / 2,
      home: cube.findIndex((c) => c > 4) + 1,
      target: cube.findIndex((c) => c < -4) + 1,
      cube,
    });
  }
const directions = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];
export const ways = holes.map(({ cube: [r, q] }) =>
  directions.map(([x, y]) => [
    index.get([q + x, r + y].join(",")) ?? -1,
    index.get([q + 2 * x, r + 2 * y].join(",")) ?? -1,
  ]),
);

export const newJumps = (): Position => ({ cells: holes.map((h) => h.home), turn: 1 });
export function arrived(cells: number[], side: number) {
  return cells.filter((c, i) => c === side && holes[i].target === side).length;
}

// Breadth first search supplies a shortest animation path for each destination.
// The original hole is empty once a jump starts. No other piece moves.
export function jumpPaths(state: Position, from: number) {
  const paths = new Map<number, number[]>();
  const { turn, cells } = state;
  if (state.result || cells[from] !== turn) return paths;
  const queue = [[from]],
    seen = new Set([from]);
  for (const path of queue) {
    for (const [over, to] of ways[path.at(-1)!]) {
      if (over === from || !cells[over] || cells[to] !== 0 || seen.has(to)) continue;
      const route = [...path, to];
      seen.add(to);
      queue.push(route);
      paths.set(to, route);
    }
  }
  for (const [to] of ways[from]) if (cells[to] === 0) paths.set(to, [from, to]);
  return paths;
}

function canMove(cells: number[], turn: number) {
  return cells.some((c, i) => c === turn && jumpPaths({ cells, turn }, i).size > 0);
}

export function playJump(state: Position, from: number, to: number): Position | undefined {
  const path = jumpPaths(state, from).get(to);
  if (!path) return;
  const cells = relocate(state.cells, from, to);
  const next: Position = { cells, turn: (state.turn % 3) + 1, move: { path, taken: [] } };
  if (arrived(cells, state.turn) === 10) next.result = state.turn + " 号获胜";
  else {
    for (let skip = 0; skip < 3; skip++) {
      if (canMove(cells, next.turn)) return next;
      next.turn = (next.turn % 3) + 1;
    }
    next.result = "和棋 · 无路可走";
  }
  return next;
}

export function jumpAI(history: Position[], random = Math.random) {
  const state = history.at(-1)!,
    { cells, turn } = state;
  const axis = turn - 1;
  const last = history
    .slice()
    .reverse()
    .find((s) => s.move?.path.length && s.cells[s.move.path.at(-1)!] === turn);
  const vacancies = holes.filter((h, i) => h.target === turn && !cells[i]);
  function cost(p: number) {
    const { cube, target } = holes[p];
    const distance = Math.min(
      16,
      ...vacancies.map((v) => Math.max(...cube.map((c, i) => Math.abs(c - v.cube[i])))),
    );
    const lateral = Math.abs(cube[(axis + 1) % 3] - cube[(axis + 2) % 3]);
    return cube[axis] * 2 + lateral * 0.35 + distance + (target === turn ? -5 : 0);
  }
  let high = -Infinity,
    best: number[] | undefined;
  for (let i = 0; i < cells.length; i++)
    for (const to of jumpPaths(state, i).keys()) {
      const score =
        cost(i) - cost(to) + holes[i].cube[axis] * 0.23 + random() * 2 - (last?.move?.path[0] === to ? 4 : 0);
      if (score > high) {
        high = score;
        best = [i, to];
      }
    }
  return best && playJump(state, best[0], best[1]);
}
