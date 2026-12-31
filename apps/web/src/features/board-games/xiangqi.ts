import { names, relocate, type Position } from "./position";

// Tens digit is the side. Units are general, guard, elephant, horse, rook, cannon, soldier.
export const owner = (piece: number) => Math.floor(piece / 10);
export const label = (piece: number) => (owner(piece) === 1 ? " 帅仕相马车炮兵" : " 将士象马车炮卒")[piece % 10];
export function newChess(): Position {
  const cells = Array<number>(90).fill(0);
  for (const side of [1, 2]) {
    const put = (x: number, y: number, k: number) => {
      cells[(side === 1 ? 9 - y : y) * 9 + x] = side * 10 + k;
    };
    [5, 4, 3, 2, 1, 2, 3, 4, 5].forEach((k, x) => put(x, 0, k));
    for (const x of [1, 7]) put(x, 2, 6);
    for (const x of [0, 2, 4, 6, 8]) put(x, 3, 7);
  }
  return { cells, turn: 1 };
}
const axes = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const diagonals = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function reach(cells: number[], from: number) {
  const piece = cells[from],
    side = owner(piece),
    k = piece % 10,
    x = from % 9,
    y = Math.floor(from / 9);
  const targets: number[] = [];
  const inside = (a: number, b: number) => a >= 0 && a < 9 && b >= 0 && b < 10;
  const add = (a: number, b: number) => {
    if (inside(a, b) && owner(cells[b * 9 + a]) !== side) targets.push(b * 9 + a);
  };
  const ownHalf = (row: number) => (side === 1 ? row >= 5 : row <= 4);
  if (k === 1 || k === 2) {
    for (const [dx, dy] of k === 1 ? axes : diagonals) {
      const a = x + dx,
        b = y + dy;
      if (a >= 3 && a <= 5 && (side === 1 ? b >= 7 : b <= 2)) add(a, b);
    }
    if (k === 1) {
      const step = side === 1 ? -9 : 9;
      let p = from + step;
      while (cells[p] === 0) p += step;
      if (cells[p] === (3 - side) * 10 + 1) targets.push(p);
    }
  } else if (k === 3) {
    for (const [dx, dy] of diagonals)
      if (ownHalf(y + dy * 2) && !cells[from + dy * 9 + dx]) add(x + dx * 2, y + dy * 2);
  } else if (k === 4) {
    for (const [dx, dy] of axes)
      if (!cells[from + dy * 9 + dx]) {
        for (const sign of [-1, 1]) add(x + 2 * dx + sign * dy, y + 2 * dy + sign * dx);
      }
  } else if (k === 5 || k === 6) {
    for (const [dx, dy] of axes) {
      let screen = false;
      for (let a = x + dx, b = y + dy; inside(a, b); a += dx, b += dy) {
        const to = b * 9 + a;
        if (!cells[to]) {
          if (!screen) targets.push(to);
          continue;
        }
        if (k === 6 && !screen) {
          screen = true;
          continue;
        }
        add(a, b);
        break;
      }
    }
  } else if (k === 7) {
    add(x, y + (side === 1 ? -1 : 1));
    if (!ownHalf(y)) {
      add(x - 1, y);
      add(x + 1, y);
    }
  }
  return targets;
}

export function inCheck(cells: number[], side: number) {
  const king = cells.indexOf(side * 10 + 1);
  return king < 0 || cells.some((piece, p) => owner(piece) === 3 - side && reach(cells, p).includes(king));
}

export function chessTargets(state: Position, from: number) {
  const { cells, turn } = state;
  if (state.result || owner(cells[from]) !== turn) return [];
  return reach(cells, from).filter((to) => !inCheck(relocate(cells, from, to), turn));
}

function moves(state: Position) {
  const all: number[][] = [];
  for (let i = 0; i < 90; i++) for (const to of chessTargets(state, i)) all.push([i, to]);
  return all;
}

export function playChess(history: Position[], from: number, to: number): Position | undefined {
  const state = history.at(-1)!;
  if (!chessTargets(state, from).includes(to)) return;
  const cells = relocate(state.cells, from, to),
    turn = 3 - state.turn;
  const next: Position = {
    cells,
    turn,
    check: inCheck(cells, turn),
    move: { path: [from, to], taken: state.cells[to] ? [to] : [] },
  };
  if (!moves(next).length) {
    next.result = names.xiangqi[state.turn - 1] + "胜 · " + (next.check ? "将死" : "困毙");
    return next;
  }
  const repeats = history.flatMap((s, i) =>
    s.turn === turn && s.cells.every((c, j) => cells[j] === c) ? [i] : [],
  );
  if (repeats.length >= 2) {
    const cycle = [...history.slice(repeats.at(-2)! + 1), next];
    const checks = [1, 2].filter((side) => cycle.every((s) => s.turn === side || s.check));
    next.result = checks.length === 1 ? names.xiangqi[2 - checks[0]] + "胜 · 对方长将" : "和棋 · 局面重复";
  }
  return next;
}

const value = [0, 10000, 20, 20, 42, 90, 45, 12];
export function chessAI(history: Position[], random = Math.random) {
  const state = history.at(-1)!;
  let best: number[] | undefined,
    high = -Infinity;
  for (const [from, to] of moves(state)) {
    const cells = relocate(state.cells, from, to),
      turn = 3 - state.turn;
    const replies = moves({ cells, turn });
    const risk = Math.max(0, ...replies.map(([, p]) => value[cells[p] % 10]));
    const advance = (Math.floor(from / 9) - Math.floor(to / 9)) * (turn === 2 ? 1 : -1);
    const score =
      (!replies.length ? 10000 : 0) +
      value[state.cells[to] % 10] -
      risk * 0.82 +
      (inCheck(cells, turn) ? 4 : 0) +
      advance * 0.4 +
      random() * 6;
    if (score > high) {
      high = score;
      best = [from, to];
    }
  }
  return best && playChess(history, best[0], best[1]);
}
