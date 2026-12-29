import assert from "node:assert/strict";
import test from "node:test";
import { ELEMENTS } from "../periodic-table/elements.generated";
import { ALL_COMPOUNDS, REACTION_COMPOUNDS } from "../reaction-furnace/compound-library";
import { parseFormula } from "../reaction-furnace/logic";
import { adjustLevel, conditionsMet, INITIAL_SETTINGS, LEVELS, missingOperations, OPERATIONS, requiredOperations, toggleOperation } from "./conditions";
import { atomCountsKey, buildTreasureBasinLibrary, canAddTreasureBasinElementBatch, findTreasureBasinMatch, findTreasureBasinMatches, missingFactoryAtoms, POLYATOMIC_IONS, treasureBasinElementBatchSize, treasureBasinAtomTotal, TREASURE_BASIN_FREE_ATOM_LIMIT } from "./logic";

const symbols = new Set(ELEMENTS.slice(0, 90).map(element => element.symbol));
const library = buildTreasureBasinLibrary(ALL_COMPOUNDS, symbols);
const named = (name: string) => library.find(item => item.name === name)!;

test("新增生活物质均可达，旧收藏仍能读取，所有条件都能匹配", () => {
  const old = REACTION_COMPOUNDS;
  assert.equal(old.length, 518);
  assert.ok(old.every(item => library.some(current => current.id === item.id)));
  assert.equal(library.filter(item => item.id.startsWith("everyday-")).length, 247);
  assert.equal(new Set(library.map(item => atomCountsKey(item.atomCounts))).size, 707);
  const used = new Set<string>(["ion"]);
  for (const item of library) {
    const needs = requiredOperations(item);
    assert.ok(needs.length && needs.every(op => Object.hasOwn(OPERATIONS, op)), item.name);
    needs.forEach(key => used.add(key));
    const settings = { ...INITIAL_SETTINGS, goalId: item.id, enabled: needs,
      heat: item.factory?.heat ?? 100, pressure: item.factory?.pressure ?? 1 };
    assert.ok(LEVELS.heat.includes(settings.heat) && LEVELS.pressure.includes(settings.pressure));
    assert.ok(!conditionsMet(item, INITIAL_SETTINGS));
    assert.equal(findTreasureBasinMatch(item.atomCounts, library, new Set(), { settings })?.id, item.id);
    for (const key of needs) {
      assert.equal(conditionsMet(item, toggleOperation(settings, key)), false);
    }
    const batchPool = Object.fromEntries(Object.entries(item.atomCounts).map(([symbol, n]) => {
      const step = treasureBasinElementBatchSize(symbol);
      return [symbol, step * Math.ceil(n / step)];
    }));
    assert.ok(treasureBasinAtomTotal(batchPool) <= TREASURE_BASIN_FREE_ATOM_LIMIT, item.name);
    const lab = { ...INITIAL_SETTINGS, enabled: ["lab"] as const, goalId: item.id };
    assert.equal(findTreasureBasinMatch(batchPool, library, new Set(), { settings: lab }), item);
    assert.deepEqual(findTreasureBasinMatches(batchPool, library, new Set(), { settings: lab, random: () => 0.5 }), [item]);
    assert.deepEqual(missingFactoryAtoms(batchPool, [], item), {});
    assert.equal(findTreasureBasinMatch({}, library, new Set(), { settings: lab }), undefined);
    assert.deepEqual(item.structure.atoms.reduce<Record<string, number>>((counts, atom) => {
      counts[atom.symbol] = (counts[atom.symbol] ?? 0) + 1;
      return counts;
    }, {}), item.atomCounts, item.name);
    if (!item.id.startsWith("everyday-")) continue;
    assert.deepEqual(parseFormula(item.formula), item.atomCounts, item.name);
    assert.equal(item.structure.bonds.length, 0);
    assert.equal(item.structure.representation, "composition-schematic");
  }
  assert.deepEqual(used, new Set(Object.keys(OPERATIONS)));
});

test("同分子式的三种糖由条件区分，目标锁定、筛选、自动与手动都生效", () => {
  const pool = { C: 12, H: 22, O: 11 };
  assert.equal(findTreasureBasinMatch(pool, library, new Set()), undefined);
  const sugars = ["蔗糖", "乳糖", "麦芽糖"].map(named);
  assert.deepEqual(findTreasureBasinMatches(pool, library, new Set(), { settings: INITIAL_SETTINGS }), []);
  for (const sugar of sugars) {
    const settings = { ...INITIAL_SETTINGS, enabled: requiredOperations(sugar) };
    assert.equal(findTreasureBasinMatch(pool, sugars, new Set(), { settings }), sugar);
    assert.deepEqual(findTreasureBasinMatches(pool, sugars, new Set(), { settings, excludeOrganic: true }), []);
    const target = { ...settings, goalId: sugar.id };
    assert.equal(findTreasureBasinMatch({ ...pool, C: 11 }, library, new Set(), { settings: target }), undefined);
    assert.equal(findTreasureBasinMatch(pool, library, new Set([sugar.id]), { settings: target }), undefined);
  }
});

test("温度和压力须开启且达到各自档位，边界夹紧，加热和冷却互斥", () => {
  const item = named("氨");
  const settings = { ...INITIAL_SETTINGS, enabled: requiredOperations(item), heat: 350, pressure: 5 };
  assert.ok(conditionsMet(item, settings));
  assert.deepEqual(missingOperations(item, adjustLevel(settings, "heat", -1)), ["heat"]);
  assert.deepEqual(missingOperations(item, adjustLevel(settings, "pressure", -1)), ["pressure"]);
  assert.equal(toggleOperation(settings, "cool").enabled.includes("heat"), false);
  for (const key of ["heat", "pressure"] as const) {
    const max = { ...settings, [key]: LEVELS[key].at(-1)! };
    const min = { ...settings, [key]: LEVELS[key][0] };
    assert.equal(adjustLevel(max, key, 1), max);
    assert.equal(adjustLevel(min, key, -1), min);
  }
});

test("目标缺口只抵扣能整团使用的原子团，合成期间为中断恢复预留容量", () => {
  const hydroxide = POLYATOMIC_IONS.filter(ion => ion.id === "hydroxide");
  assert.deepEqual(missingFactoryAtoms({}, hydroxide, named("水")), { H: 1 });
  assert.deepEqual(missingFactoryAtoms({}, hydroxide, named("氧气")), { O: 2 });
  assert.equal(canAddTreasureBasinElementBatch({ H: 192 }, "O", 45), true);
  assert.equal(canAddTreasureBasinElementBatch({ H: 193 }, "O", 45), false);
});
