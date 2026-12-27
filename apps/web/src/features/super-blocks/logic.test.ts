import assert from "node:assert/strict";
import test from "node:test";
import { act, bestMousePlacement, cells, createGame, fits, HEIGHT, landing, SHAPES, tick, WIDTH, type Piece } from "./logic";

const manual = { initialSpeed: 0, speedIncrement: 0 };

test("29 种积木的碰撞与落点在空盘、堆叠、边缘和旋转后保持一致", () => {
  const game = createGame(manual, 42);
  for (let y = 12; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    if ((x * 7 + y * 3) % 5 < 2) game.board[y][x] = SHAPES[0].id;
  }
  const referenceFits = (piece: Piece) => piece.matrix.every((row, dy) => row.every((value, dx) => {
    if (!value) return true;
    const x = piece.x + dx; const y = piece.y + dy;
    return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && game.board[y][x] === null;
  }));
  for (const shape of SHAPES) {
    game.piece = { kind: shape.id, matrix: shape.matrix, x: 7, y: 0 };
    for (let turn = 0; turn < 4; turn++) {
      for (const x of [-5, -1, 0, 7, 16, 19, 20]) for (const y of [-1, 0, 10, 16, 19, 20]) {
        const candidate = { ...game.piece, x, y };
        assert.equal(fits(game, candidate), referenceFits(candidate), `${shape.id}: ${x},${y}`);
      }
      const target = landing(game);
      assert.ok(referenceFits(target));
      assert.equal(referenceFits({ ...target, y: target.y + 1 }), false);
      act(game, "rotate");
    }
  }
});

test("鼠标选择保留两列基线、最少镂空、深度与边缘优先规则", () => {
  const game = createGame(manual, 42);
  const single = SHAPES[0];
  game.piece = { kind: single.id, matrix: single.matrix, x: 9, y: 0 };
  assert.equal(Math.abs(bestMousePlacement(game, 0)!.x), 0);
  assert.equal(bestMousePlacement(game, 18)?.x, 19);
  game.board[18][0] = single.id;
  assert.equal(bestMousePlacement(game, 0)?.x, 1, "应避开下方镂空的列");
  assert.equal(bestMousePlacement(game, -20)?.x, 1);
  assert.equal(bestMousePlacement(game, 200)?.x, 19);
});

test("反复移动和旋转不改写棋盘、候选队列及历史次数，直落后只累计一次", () => {
  for (const shape of SHAPES) {
    const game = createGame(manual, 42);
    game.piece = { kind: shape.id, matrix: shape.matrix, x: 7, y: 0 };
    const before = structuredClone(game);
    for (const baseline of [0, 4, 10, 18, 4, 0]) {
      game.piece = bestMousePlacement(game, baseline)!;
      assert.ok(fits(game, game.piece));
      assert.equal(cells(game.piece).length, shape.size);
      act(game, "rotate");
      act(game, "left");
    }
    assert.deepEqual(game.board, before.board);
    assert.deepEqual(game.next, before.next);
    assert.deepEqual(game.appearances, before.appearances);
    const target = landing(game);
    act(game, "drop"); tick(game, 250, true);
    for (const [x, y] of cells(target)) assert.equal(game.board[y][x], shape.id);
    assert.equal(game.pieceId, before.pieceId + 1);
    assert.equal(game.cellsSpawned, before.cellsSpawned + SHAPES.find(s => s.id === before.next[0])!.size);
  }
});

test("调用者修改返回格位不会污染后续碰撞计算", () => {
  const game = createGame(manual, 42);
  const expected = cells(game.piece);
  const returned = cells(game.piece);
  returned[0][0] = -100;
  returned.push([-100, -100]);
  assert.deepEqual(cells(game.piece), expected);
  assert.ok(fits(game, game.piece));
});
