import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { after, describe, it } from "node:test";
import Fastify from "fastify";
import { registerPersistentUserDataApi } from "./persistent-user-data.js";

const cleanupPaths: string[] = [];

after(async () => {
  await Promise.all(cleanupPaths.map((path) => rm(path, { recursive: true, force: true })));
});

async function createTestApp(dataDirectory: string) {
  const app = Fastify({ logger: false });
  registerPersistentUserDataApi(app, dataDirectory);
  await app.ready();
  return app;
}

function drawingShape(id: string) {
  return {
    id,
    type: "shape",
    shape: "circle",
    x: 12,
    y: 24,
    width: 120,
    height: 120,
    rotation: 0,
    stroke: "#171536",
    strokeWidth: 4,
    fill: "#ffffff",
  };
}

function drawingPayload(elements = [drawingShape("shape-1")]) {
  const now = new Date().toISOString();
  return {
    schemaVersion: 2,
    id: "drawing-test",
    title: "测试画布",
    author: "",
    createdAt: now,
    updatedAt: now,
    viewport: { x: 320, y: 240, zoom: 1.25 },
    elements,
    presets: [{
      id: "preset-1",
      name: "两个圆",
      createdAt: now,
      width: 260,
      height: 120,
      elements: [drawingShape("preset-shape-1"), { ...drawingShape("preset-shape-2"), x: 140 }],
    }],
  };
}

describe("persistent user data API", () => {
  it("accepts a full expanded factory collection and rejects duplicate or excessive IDs", async () => {
    const dataDirectory = await mkdtemp(resolve(tmpdir(), "mumu-factory-"));
    cleanupPaths.push(dataDirectory);
    const app = await createTestApp(dataDirectory);
    const url = "/api/persistent-data/chemistry-molecule-factory";
    const save = (discoveryIds: string[]) => app.inject({ method: "PUT", url, payload: { payload: {
      pool: {}, discoveryIds, selectedSymbol: "H", assemblingId: null,
      excludeOrganic: false, autoAssemble: true, formedIonIds: [],
    } } });
    try {
      const ids = Array.from({ length: 765 }, (_, index) => "test-" + index);
      assert.equal((await save(ids)).statusCode, 200);
      assert.equal((await save([...ids.slice(0, -1), ids[0]!])).statusCode, 400);
      assert.equal((await save(Array.from({ length: 766 }, (_, i) => "test-" + i))).statusCode, 400);
      assert.deepEqual((await app.inject({ method: "GET", url })).json().state.payload.discoveryIds, ids);
    } finally {
      await app.close();
    }
  });

  it("stores chemistry state in a private, versioned file", async () => {
    const dataDirectory = await mkdtemp(resolve(tmpdir(), "mumu-persistent-data-"));
    cleanupPaths.push(dataDirectory);
    const app = await createTestApp(dataDirectory);
    try {
      const empty = await app.inject({
        method: "GET",
        url: "/api/persistent-data/chemistry-molecule-factory",
      });
      assert.equal(empty.statusCode, 200);
      assert.deepEqual(empty.json(), { state: null });

      const payload = {
        pool: { H: 5, O: 3 },
        discoveryIds: ["compound:water"],
        selectedSymbol: "O",
        assemblingId: null,
        excludeOrganic: false,
        autoAssemble: true,
        formedIonIds: ["hydroxide"],
      };
      const saved = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/chemistry-molecule-factory",
        payload: { payload },
      });
      assert.equal(saved.statusCode, 200);
      const state = saved.json().state as {
        schemaVersion: number;
        id: string;
        stableId: string;
        payload: unknown;
      };
      assert.equal(state.schemaVersion, 1);
      assert.match(state.id, /^[0-9a-f-]{36}$/);
      assert.equal(state.stableId, "chemistry-molecule-factory");
      assert.deepEqual(state.payload, payload);

      const path = resolve(
        dataDirectory,
        "learning",
        "chemistry",
        "molecule-factory-state.json",
      );
      assert.equal((await stat(path)).mode & 0o777, 0o600);
      const stored = JSON.parse(await readFile(path, "utf8")) as { payload: unknown };
      assert.deepEqual(stored.payload, payload);

      await writeFile(path, '{"schemaVersion":999}\n', { mode: 0o600 });
      const corrupt = await app.inject({
        method: "GET",
        url: "/api/persistent-data/chemistry-molecule-factory",
      });
      assert.equal(corrupt.statusCode, 500);
    } finally {
      await app.close();
    }
  });

  it("rejects unknown records and invalid payloads", async () => {
    const dataDirectory = await mkdtemp(resolve(tmpdir(), "mumu-persistent-invalid-"));
    cleanupPaths.push(dataDirectory);
    const app = await createTestApp(dataDirectory);
    try {
      const unknown = await app.inject({
        method: "GET",
        url: "/api/persistent-data/not-registered",
      });
      assert.equal(unknown.statusCode, 404);

      const invalid = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/experience-preferences",
        payload: { payload: { interfaceMode: "invalid", readAloudMode: "none" } },
      });
      assert.equal(invalid.statusCode, 400);

      const duplicateChemistryIds = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/chemistry-molecule-factory",
        payload: {
          payload: {
            pool: { H: 1 },
            discoveryIds: ["water", "water"],
            selectedSymbol: "H",
            assemblingId: null,
            excludeOrganic: false,
            autoAssemble: true,
            formedIonIds: [],
          },
        },
      });
      assert.equal(duplicateChemistryIds.statusCode, 400);
    } finally {
      await app.close();
    }
  });

  it("stores a validated 5 × 6 rock-mineral layer outside the repository", async () => {
    const dataDirectory = await mkdtemp(resolve(tmpdir(), "mumu-rock-minerals-"));
    cleanupPaths.push(dataDirectory);
    const app = await createTestApp(dataDirectory);
    try {
      const cells = Array.from({ length: 30 }, (_, index) => ({
        id: `cell-${index}`,
        depth: Math.floor(index / 5) + 1,
        column: index % 5,
        soilVariant: ["clay", "sand", "gravel", "deep"][index % 4],
        mineralId: index === 0 ? "quartz" : null,
        status: "covered",
        hitsRemaining: index === 0 ? 1 : 0,
        totalHits: index === 0 ? 1 : 0,
      }));
      const payload = {
        schemaVersion: 1,
        board: { baseDepth: 1, cells },
        currentDepth: 0,
        currentHammerDurability: 30,
        spareHammers: 0,
        inventory: { quartz: 1 },
        discoveredIds: ["quartz"],
        unlockedAttributes: { quartz: ["name"] },
        pendingResearch: null,
        pendingHammerPurchase: null,
        soundEnabled: false,
      };
      const saved = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/nature-rock-minerals",
        payload: { payload },
      });
      assert.equal(saved.statusCode, 200);
      const destination = resolve(
        dataDirectory,
        "learning",
        "nature",
        "rock-minerals-state.json",
      );
      assert.equal((await stat(destination)).mode & 0o777, 0o600);
      const stored = JSON.parse(await readFile(destination, "utf8")) as {
        stableId: string;
        payload: unknown;
      };
      assert.equal(stored.stableId, "nature-rock-minerals");
      assert.deepEqual(stored.payload, payload);

      const duplicate = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/nature-rock-minerals",
        payload: {
          payload: {
            ...payload,
            board: {
              ...payload.board,
              cells: payload.board.cells.map((cell, index) => (
                index === 1 ? { ...cell, id: "cell-0" } : cell
              )),
            },
          },
        },
      });
      assert.equal(duplicate.statusCode, 400);
    } finally {
      await app.close();
    }
  });

  it("restores a validated drawing canvas and permanent preset library", async () => {
    const dataDirectory = await mkdtemp(resolve(tmpdir(), "mumu-drawing-studio-"));
    cleanupPaths.push(dataDirectory);
    const app = await createTestApp(dataDirectory);
    try {
      const empty = await app.inject({
        method: "GET",
        url: "/api/persistent-data/drawing-studio",
      });
      assert.equal(empty.statusCode, 200);
      assert.deepEqual(empty.json(), { state: null });

      const payload = { ...drawingPayload(), portfolioReferenceId: "pc-301" };
      const saved = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/drawing-studio",
        payload: { payload },
      });
      assert.equal(saved.statusCode, 200);

      const destination = resolve(dataDirectory, "creative", "drawing-studio-state.json");
      assert.equal((await stat(destination)).mode & 0o777, 0o600);
      const stored = JSON.parse(await readFile(destination, "utf8")) as {
        stableId: string;
        payload: unknown;
      };
      assert.equal(stored.stableId, "drawing-studio");
      assert.deepEqual(stored.payload, payload);
      const invalidReference = await app.inject({ method: "PUT", url: "/api/persistent-data/drawing-studio",
        payload: { payload: { ...payload, portfolioReferenceId: "https://example.com/image.jpg" } } });
      assert.equal(invalidReference.statusCode, 400);
      const restoredReference = await app.inject({ method: "GET", url: "/api/persistent-data/drawing-studio" });
      assert.equal(restoredReference.json().state.payload.portfolioReferenceId, "pc-301");

      const duplicate = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/drawing-studio",
        payload: { payload: drawingPayload([drawingShape("same"), drawingShape("same")]) },
      });
      assert.equal(duplicate.statusCode, 400);

      const tooMany = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/drawing-studio",
        payload: {
          payload: drawingPayload(Array.from({ length: 1_001 }, (_, index) => drawingShape(`shape-${index}`))),
        },
      });
      assert.equal(tooMany.statusCode, 400);
    } finally {
      await app.close();
    }
  });

  it("reports a write failure without claiming success", async () => {
    const parent = await mkdtemp(resolve(tmpdir(), "mumu-persistent-write-failure-"));
    cleanupPaths.push(parent);
    const unusableDataPath = resolve(parent, "occupied");
    await writeFile(unusableDataPath, "not a directory");
    const app = await createTestApp(unusableDataPath);
    try {
      const response = await app.inject({
        method: "PUT",
        url: "/api/persistent-data/experience-preferences",
        payload: { payload: { interfaceMode: "zh", readAloudMode: "bilingual" } },
      });
      assert.equal(response.statusCode, 500);
    } finally {
      await app.close();
    }
  });
});
