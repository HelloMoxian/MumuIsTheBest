import assert from "node:assert/strict";
import test from "node:test";
import { ALL_COMPOUNDS } from "../reaction-furnace/compound-library";
import { INITIAL_SETTINGS, requiredOperations } from "./conditions";
import { assemblyEquation } from "./equation";
import { planTreasureBasinCompoundAssembly, POLYATOMIC_IONS } from "./logic";

const named = (name: string) => ALL_COMPOUNDS.find(item => item.name === name)!;

test("组成式按实际投入展开小分子，大分子使用系数，条件只列本次所需项", () => {
  const carbon = named("二氧化碳");
  const equation = assemblyEquation(carbon, { freeAtomCounts: carbon.atomCounts, ionIds: [] },
    { ...INITIAL_SETTINGS, enabled: ["ignite", "crystal"] });
  assert.equal(equation.inputs.join(" + ") + " → " + equation.product, "O + O + C → CO₂");
  assert.deepEqual(equation.conditions, [{ key: "ignite", value: "" }]);
  const sugar = named("蔗糖");
  const lab = assemblyEquation(sugar, { freeAtomCounts: sugar.atomCounts, ionIds: [] },
    { ...INITIAL_SETTINGS, enabled: ["heat", "lab"] });
  assert.deepEqual(lab.inputs, ["12C", "22H", "11O"]);
  assert.deepEqual(lab.conditions, [{ key: "lab", value: "" }]);
});

test("反应箭头展示实际温压，晶格片段标明代表的原子数", () => {
  const ammonia = named("氨");
  const settings = { ...INITIAL_SETTINGS, heat: 500, pressure: 8, enabled: requiredOperations(ammonia) };
  const { conditions } = assemblyEquation(ammonia, { freeAtomCounts: ammonia.atomCounts, ionIds: [] }, settings);
  assert.equal(conditions.find(c => c.key === "heat")?.value, "500 °C");
  assert.equal(conditions.find(c => c.key === "pressure")?.value, "8 MPa");
  const diamond = named("金刚石");
  assert.equal(assemblyEquation(diamond, { freeAtomCounts: diamond.atomCounts, ionIds: [] },
    { ...INITIAL_SETTINGS, enabled: ["lab"] }).product, "C × 10");
});

test("原子团的形成与参与合成都按当次消耗展示，不重复计算团内原子", () => {
  const ion = POLYATOMIC_IONS.find(item => item.id === "hydroxide")!;
  const forming = assemblyEquation(ion, { freeAtomCounts: ion.atomCounts, ionIds: [] },
    { ...INITIAL_SETTINGS, enabled: ["ion"] });
  assert.equal(forming.product, "OH⁻");
  assert.deepEqual(forming.conditions, [{ key: "ion", value: "" }]);
  const water = named("水");
  const plan = planTreasureBasinCompoundAssembly({ H: 5, O: 3 }, [ion], water)!;
  const result = assemblyEquation(water, plan, { ...INITIAL_SETTINGS, enabled: ["ignite"] });
  assert.deepEqual(result.inputs, ["OH⁻", "H"]);
  assert.equal(result.product, "H₂O");
});
