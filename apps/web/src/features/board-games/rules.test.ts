import test from "node:test";
import assert from "node:assert/strict";
import { countGo, goAI, markGroup, newGo, pass, playGo } from "./go";
import { chessAI, chessTargets, inCheck, newChess, playChess } from "./xiangqi";
import { arrived, holes, jumpAI, jumpPaths, newJumps, playJump, ways } from "./jumps";
import type { Position } from "./position";

function stone(history: Position[], at: number) {
  const next = playGo(history, at);
  assert.ok(typeof next !== "string", String(next));
  return next;
}
test("Go captures before testing liberties, forbids ko and suicide, keeps history intact", () => {
  const g = newGo(9);
  for (const i of [1, 9, 19]) g.cells[i] = 1;
  for (const i of [10, 2, 12, 20]) g.cells[i] = 2;
  const next = stone([g], 11);
  assert.deepEqual(next.move?.taken, [10]);
  assert.equal(g.cells[10], 2);
  assert.match(String(playGo([g, next], 10)), /之前/);
  assert.equal(stone([next], 10).cells.join(""), g.cells.join(""));
  assert.match(String(playGo([g], 1)), /棋子/);
  assert.equal(typeof playGo([g], -1), "string");
  const corner = newGo(9);
  corner.cells[1] = corner.cells[9] = 2;
  assert.match(String(playGo([corner], 0)), /气/);
});
test("Go takes multiple stones together and the AI finds a capture", () => {
  const g = newGo(9);
  g.cells[0] = g.cells[1] = 2;
  g.cells[9] = g.cells[10] = 1;
  assert.deepEqual(stone([g], 2).move?.taken.sort(), [0, 1]);
  assert.equal(goAI([g], () => 0).move?.taken.length, 2);
});
test("Go counts, marks groups reversibly and distinguishes an opening from a closed board", () => {
  const g = newGo(19);
  const empty = countGo(g.cells, new Set(), false);
  assert.equal(empty.neutral, 361);
  assert.equal(empty.white, 7.5);
  g.cells[0] = g.cells[1] = 1;
  g.cells[360] = 2;
  assert.ok(countGo(g.cells, new Set(), false).black < 10);
  const marked = markGroup(g.cells, 0, new Set());
  assert.deepEqual([...marked], [0, 1]);
  assert.equal(markGroup(g.cells, 1, marked).size, 0);
  assert.equal(countGo(g.cells, marked, true).white, 368.5);
  assert.equal(countGo(g.cells, new Set(), true).margin, -6.5);
  const once = pass(g);
  assert.equal(once.review, false);
  assert.equal(pass(once).review, true);
  assert.equal(pass(stone([g, once], 31)).review, false);
});
test("Two simple Go players can finish a game without repeating a board", () => {
  const h = [newGo(9)];
  for (let i = 0; i < 220 && !h.at(-1)!.review; i++) {
    const next = goAI(h, () => 0.4);
    if (next.move?.path.length) assert.ok(!h.some((s) => s.cells.join("") === next.cells.join("")));
    h.push(next);
  }
  assert.ok(h.at(-1)!.review);
});
test("Xiangqi opening, horse leg, elephant eye, cannon screen and soldiers", () => {
  const s = newChess();
  assert.equal(s.cells.filter(Boolean).length, 32);
  assert.equal(
    s.cells.reduce((sum, _, i) => sum + chessTargets(s, i).length, 0),
    44,
  );
  assert.deepEqual(chessTargets(s, 54), [45]);
  assert.ok(chessTargets(s, 64).includes(1));
  assert.ok(!chessTargets(s, 64).includes(19));
  assert.ok(chessTargets(s, 82).includes(63));
  s.cells[73] = 17;
  assert.ok(!chessTargets(s, 82).includes(63));
  assert.ok(!chessTargets(s, 83).includes(63));
  assert.equal(playChess([s], 0, 9), undefined);
  s.cells[38] = 17;
  assert.deepEqual(chessTargets(s, 38).sort(), [29, 37, 39]);
});
function kings() {
  const s = newChess();
  s.cells.fill(0);
  s.cells[4] = 21;
  s.cells[85] = 11;
  return s;
}
test("Facing generals and exposing one's general are illegal; guards stay in palace", () => {
  const s = kings();
  assert.ok(inCheck(s.cells, 1));
  s.cells[49] = 15;
  assert.ok(!inCheck(s.cells, 1));
  assert.ok(!chessTargets(s, 49).includes(50));
  s.cells[84] = 12;
  assert.deepEqual(chessTargets(s, 84), [76]);
  s.cells[47] = 13;
  assert.ok(chessTargets(s, 47).every((p) => p >= 45));
});
test("Mate and stalemate both win, AI answers a legal turn", () => {
  const s = kings();
  s.cells[49] = 17;
  s.cells[12] = s.cells[14] = 17;
  s.cells[45] = 15;
  assert.match(playChess([s], 45, 0)?.result ?? "", /将死/);
  s.cells[45] = 0;
  s.cells[12] = 0;
  s.cells[21] = 17;
  assert.match(playChess([s], 21, 12)?.result ?? "", /困毙/);
  const start = newChess(),
    reply = chessAI([start], () => 0.5)!;
  assert.equal(reply.turn, 2);
  assert.equal(inCheck(reply.cells, 1), false);
});
test("Three alternating camps, ten pieces each, adjacent move and multi-hop without capture", () => {
  const s = newJumps();
  assert.equal(holes.length, 121);
  for (const side of [1, 2, 3]) {
    assert.equal(s.cells.filter((p) => p === side).length, 10);
    assert.equal(holes.filter((p) => p.target === side).length, 10);
    assert.equal(arrived(s.cells, side), 0);
  }
  s.cells.fill(0);
  const a = holes.findIndex((h) => h.x === 0 && h.y === 0),
    b = ways[a][0][1],
    c = ways[b][1][1];
  s.cells[a] = 1;
  s.cells[ways[a][0][0]] = 2;
  s.cells[ways[b][1][0]] = 3;
  const paths = jumpPaths(s, a);
  assert.deepEqual(paths.get(c), [a, b, c]);
  assert.ok(paths.has(ways[a][3][0]));
  assert.ok(!paths.has(a));
  assert.equal(playJump(s, a, ways[a][0][0]), undefined);
  const after = playJump(s, a, c)!;
  assert.equal(after.cells.filter(Boolean).length, 3);
  assert.equal(after.turn, 2);
});
test("Three AI players take turns and reach an opposite camp", () => {
  let seed = 199;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const history = [newJumps()];
  for (let i = 0; i < 260 && !history.at(-1)!.result; i++) {
    assert.equal(history.at(-1)!.turn, (i % 3) + 1);
    history.push(jumpAI(history, random)!);
  }
  const last = history.at(-1)!;
  assert.ok(last.result);
  assert.ok([1, 2, 3].some((side) => arrived(last.cells, side) === 10));
});
