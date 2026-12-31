export type Game = "go" | "xiangqi" | "chinese-checkers";
export const titles = { go: "围棋", xiangqi: "象棋", "chinese-checkers": "跳棋" };
export const names = {
  go: ["黑方", "白方"],
  xiangqi: ["红方", "黑方"],
  "chinese-checkers": ["1 号", "2 号", "3 号"],
};

export interface Position {
  cells: number[];
  turn: number;
  // No move on the opening board. Empty path means a pass.
  move?: { path: number[]; taken: number[] };
  result?: string;
  review?: boolean;
  check?: boolean;
}

export function relocate(cells: number[], from: number, to: number) {
  const next = cells.slice();
  next[to] = cells[from];
  next[from] = 0;
  return next;
}
