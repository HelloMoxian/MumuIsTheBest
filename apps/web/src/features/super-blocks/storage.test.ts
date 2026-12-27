import assert from "node:assert/strict";
import test from "node:test";
import { act, createGame, tick } from "./logic";
import { emptyHistory, loadHistory, loadSession, saveHistory, saveSession, SESSION_KEY } from "./storage";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}

test("空记录与既有 v1 存档兼容，移动与直落中间态可往返保存", () => {
  const storage = memory();
  assert.equal(loadSession(storage), undefined);
  assert.equal(loadHistory(storage).totalCells, 0);
  const game = createGame({ initialSpeed: 0, speedIncrement: 0 }, 42);
  for (const phase of ["playing", "paused", "finished"] as const) {
    act(game, "left"); act(game, "drop");
    saveSession(storage, phase, game);
    const restored = loadSession(storage)!;
    assert.equal(restored.phase, phase);
    assert.deepEqual(restored.game, { ...game, events: [], sounds: [] });
    tick(game, 250, true);
  }
  const history = emptyHistory(); saveHistory(storage, history);
  assert.equal(loadHistory(storage).totalLines, 0);
});

test("损坏与未来版本存档拒绝读取且保留原文", () => {
  const storage = memory();
  for (const raw of ["{", "{}", JSON.stringify({ schemaVersion: 2, stableId: "super-blocks-session" })]) {
    storage.setItem(SESSION_KEY, raw);
    assert.throws(() => loadSession(storage));
    assert.equal(storage.getItem(SESSION_KEY), raw);
  }
});

test("保存失败交给调用者处理，不改变运行中的游戏", () => {
  const game = createGame({ initialSpeed: 0, speedIncrement: 0 }, 42);
  const before = structuredClone(game);
  const full = { setItem: () => { throw new Error("storage full"); } };
  assert.throws(() => saveSession(full, "playing", game), /storage full/);
  assert.throws(() => saveHistory(full, emptyHistory()), /storage full/);
  assert.deepEqual(game, before);
});
