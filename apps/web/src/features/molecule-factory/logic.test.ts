import assert from "node:assert/strict";
import test from "node:test";
import { ELEMENTS } from "../periodic-table/elements.generated";
import { ALL_COMPOUNDS } from "../reaction-furnace/compound-library";
import { INITIAL_SETTINGS } from "./conditions";
import { consumeAtomCounts } from "../reaction-furnace/logic";
import {
  addTreasureBasinAtom,
  buildTreasureBasinLibrary,
  canAddTreasureBasinElementBatch,
  canFormTreasureBasinCompound,
  discoverPolyatomicIons,
  findTreasureBasinMatch,
  findTreasureBasinMatches,
  indexTreasureBasinDiscoveries,
  planTreasureBasinCompoundAssembly,
  POLYATOMIC_IONS,
  TREASURE_BASIN_ELEMENT_LIMIT,
  TREASURE_BASIN_FREE_ATOM_LIMIT,
  treasureBasinAtomTotal,
  treasureBasinElementBatchSize,
} from "./logic";

const allowedSymbols = new Set(
  ELEMENTS.slice(0, TREASURE_BASIN_ELEMENT_LIMIT).map((element) => element.symbol),
);
const library = buildTreasureBasinLibrary(ALL_COMPOUNDS, allowedSymbols);
const settings = { ...INITIAL_SETTINGS, enabled: ["lab", "electric", "ignite", "cool", "crystal"] as const };

test("分子工厂按 ID 保留前九十号元素可组成的所有多原子物质", () => {
  assert.equal(library.length, ALL_COMPOUNDS.length);
  assert.equal(
    new Set(library.map((compound) => compound.id)).size,
    library.length,
  );
  assert.ok(library.every((compound) => (
    compound.totalAtoms >= 2
    && Object.keys(compound.atomCounts).every((symbol) => allowedSymbols.has(symbol))
  )));
  assert.ok(!library.some((compound) => compound.totalAtoms === 1));
});

test("不创造有机物会同时过滤自动匹配和手动提示", () => {
  const ethane = library.find((compound) => (
    compound.sourceFormula === "C2H6" && compound.family === "organic"
  ))!;
  assert.ok(ethane);
  assert.equal(findTreasureBasinMatch({ C: 2, H: 6 }, library, new Set(), { settings })?.id, ethane.id);
  const inorganicMatch = findTreasureBasinMatch(
    { C: 2, H: 6 },
    library,
    new Set(),
    { settings, excludeOrganic: true },
  );
  assert.equal(inorganicMatch?.family, "inorganic");
  const suggestions = findTreasureBasinMatches(
    { C: 2, H: 6 },
    library,
    new Set(),
    { settings, excludeOrganic: true, limit: 3, random: () => 0.5 },
  );
  assert.ok(suggestions.every((compound) => compound.family === "inorganic"));
  assert.ok(!suggestions.some((compound) => compound.id === ethane.id));
});

test("手动合成一次最多给出三个随机且当前可组成的候选", () => {
  const pool = { H: 8, C: 4, O: 6, N: 2 };
  const matches = findTreasureBasinMatches(pool, library, new Set(), {
    settings, limit: 3,
    random: () => 0.37,
  });
  assert.equal(matches.length, 3);
  assert.equal(new Set(matches.map((compound) => compound.id)).size, matches.length);
  assert.ok(matches.every((compound) => canFormTreasureBasinCompound(pool, compound)));
});

test("手动候选轮询在有足够物质时优先换成下一批三个", () => {
  const pool = { H: 30, C: 30, O: 30, N: 10, S: 10, Na: 10, Cl: 10 };
  const first = findTreasureBasinMatches(pool, library, new Set(), {
    settings, limit: 3,
    random: () => 0.37,
  });
  const firstIds = new Set(first.map((compound) => compound.id));
  const second = findTreasureBasinMatches(pool, library, new Set(), {
    settings, limit: 3,
    random: () => 0.37,
    avoidIds: firstIds,
  });

  assert.equal(first.length, 3);
  assert.equal(second.length, 3);
  assert.ok(second.every((compound) => !firstIds.has(compound.id)));
});

test("每类原子团只自动形成一个并明确记录电荷", () => {
  const pool = { N: 1, H: 4, S: 1, O: 4 };
  const first = discoverPolyatomicIons(pool, new Set());
  const ammonium = first.find((ion) => ion.id === "ammonium")!;
  const sulfate = first.find((ion) => ion.id === "sulfate")!;
  assert.equal(ammonium.formula, "NH₄⁺");
  assert.equal(ammonium.charge, 1);
  assert.equal(ammonium.chargeLabel, "+1");
  assert.equal(sulfate.formula, "SO₄²⁻");
  assert.equal(sulfate.charge, -2);
  const formedIds = new Set(first.map((ion) => ion.id));
  assert.deepEqual(discoverPolyatomicIons(pool, formedIds), []);
});

test("碳酸氢根会优先于较小的碳酸根构建", () => {
  const candidates = discoverPolyatomicIons({ H: 1, C: 1, O: 3 }, new Set());
  assert.equal(candidates[0]?.id, "bicarbonate");
});

test("一个游离碳酸氢根和一个钠原子可以直接组成碳酸氢钠", () => {
  const bicarbonate = POLYATOMIC_IONS.find((ion) => ion.id === "bicarbonate")!;
  const bakingSoda = library.find((compound) => compound.sourceFormula === "NaHCO3")!;
  const busyPool = { H: 4, C: 4, Na: 1 };
  const plan = planTreasureBasinCompoundAssembly(busyPool, [bicarbonate], bakingSoda);

  assert.ok(plan);
  assert.deepEqual(plan.ionIds, ["bicarbonate"]);
  assert.deepEqual(plan.freeAtomCounts, { Na: 1 });
  assert.equal(canFormTreasureBasinCompound(busyPool, bakingSoda, [bicarbonate]), true);
  assert.equal(
    findTreasureBasinMatch(
      busyPool,
      library,
      new Set(),
      { settings, formedIons: [bicarbonate] },
    )?.id,
    bakingSoda.id,
  );
});

test("化合物需要两个同类原子团时只使用界面上的一份，其余由散装原子补足", () => {
  const hydroxide = POLYATOMIC_IONS.find((ion) => ion.id === "hydroxide")!;
  const calciumHydroxide = library.find((compound) => compound.sourceFormula === "Ca(OH)2")!;
  const plan = planTreasureBasinCompoundAssembly(
    { Ca: 1, O: 1, H: 1 },
    [hydroxide],
    calciumHydroxide,
  );

  assert.ok(plan);
  assert.deepEqual(plan.ionIds, ["hydroxide"]);
  assert.deepEqual(plan.freeAtomCounts, { Ca: 1, O: 1, H: 1 });
});

test("氧气生成一次后，三个新氧原子可以生成臭氧", () => {
  const oxygen = library.find((compound) => compound.formula === "O₂")!;
  const ozone = library.find((compound) => compound.formula === "O₃")!;
  assert.ok(oxygen);
  assert.ok(ozone);

  const firstMatch = findTreasureBasinMatch({ O: 2 }, library, new Set(), { settings });
  assert.equal(firstMatch?.id, oxygen.id);
  const afterOxygen = consumeAtomCounts({ O: 2 }, oxygen.atomCounts);
  assert.deepEqual(afterOxygen, {});

  const secondMatch = findTreasureBasinMatch({ O: 3 }, library, new Set([oxygen.id]), { settings });
  assert.equal(secondMatch?.id, ozone.id);
  assert.equal(
    findTreasureBasinMatch({ O: 2 }, library, new Set([oxygen.id]), { settings }),
    undefined,
  );
});

test("恰好投入水的原子时优先组成水，而不是先消耗氢气", () => {
  const water = library.find((compound) => compound.formula === "H₂O")!;
  let pool = {};
  pool = addTreasureBasinAtom(pool, "H");
  pool = addTreasureBasinAtom(pool, "H");
  pool = addTreasureBasinAtom(pool, "O");
  assert.equal(findTreasureBasinMatch(pool, library, new Set(), { settings })?.id, water.id);
});

test("已合成物质按所含元素建立索引，移除后可以重新生成", () => {
  const oxygen = library.find((compound) => compound.formula === "O₂")!;
  const ozone = library.find((compound) => compound.formula === "O₃")!;
  const water = library.find((compound) => compound.formula === "H₂O")!;
  const discoveries = [ozone, oxygen, water];
  const discoveryIndex = indexTreasureBasinDiscoveries(discoveries);

  assert.deepEqual(discoveryIndex.O, discoveries);
  assert.deepEqual(discoveryIndex.H, [water]);
  assert.equal(discoveryIndex.C, undefined);

  const completedIds = new Set(discoveries.map((compound) => compound.id));
  completedIds.delete(oxygen.id);
  assert.equal(
    findTreasureBasinMatch({ O: 2 }, library, completedIds, { settings })?.id,
    oxygen.id,
  );
});

test("氢和碳每次投五个，氧每次投三个，其他元素仍投一个", () => {
  assert.equal(treasureBasinElementBatchSize("H"), 5);
  assert.equal(treasureBasinElementBatchSize("C"), 5);
  assert.equal(treasureBasinElementBatchSize("O"), 3);
  assert.equal(treasureBasinElementBatchSize("Na"), 1);

  let pool = addTreasureBasinAtom({}, "H", treasureBasinElementBatchSize("H"));
  pool = addTreasureBasinAtom(pool, "C", treasureBasinElementBatchSize("C"));
  pool = addTreasureBasinAtom(pool, "O", treasureBasinElementBatchSize("O"));
  pool = addTreasureBasinAtom(pool, "Na", treasureBasinElementBatchSize("Na"));
  assert.deepEqual(pool, { H: 5, C: 5, O: 3, Na: 1 });
  assert.equal(treasureBasinAtomTotal(pool), 14);
  assert.equal(TREASURE_BASIN_FREE_ATOM_LIMIT, 240);

  assert.equal(canAddTreasureBasinElementBatch({ He: 235 }, "H"), true);
  assert.equal(canAddTreasureBasinElementBatch({ He: 236 }, "H"), false);
  assert.equal(canAddTreasureBasinElementBatch({ He: 237 }, "O"), true);
  assert.equal(canAddTreasureBasinElementBatch({ He: 238 }, "O"), false);
  assert.equal(canAddTreasureBasinElementBatch({ He: 239 }, "Na"), true);
  assert.equal(canAddTreasureBasinElementBatch({ He: 240 }, "Na"), false);

  const ozone = library.find((compound) => compound.formula === "O₃")!;
  const oxygen = library.find((compound) => compound.formula === "O₂")!;
  let oxygenPool = addTreasureBasinAtom({}, "O", treasureBasinElementBatchSize("O"));
  assert.equal(findTreasureBasinMatch(oxygenPool, library, new Set(), { settings })?.id, ozone.id);
  oxygenPool = consumeAtomCounts(oxygenPool, ozone.atomCounts);
  oxygenPool = addTreasureBasinAtom(oxygenPool, "O", treasureBasinElementBatchSize("O"));
  assert.equal(
    findTreasureBasinMatch(oxygenPool, library, new Set([ozone.id]), { settings })?.id,
    oxygen.id,
  );
});
