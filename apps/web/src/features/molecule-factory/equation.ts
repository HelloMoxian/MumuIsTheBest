import type { ReactionCompound } from "../reaction-furnace/logic";
import { requiredOperations, type FactorySettings, type Operation } from "./conditions";
import { POLYATOMIC_IONS, treasureBasinAtomTotal, type PolyatomicIon, type TreasureBasinAssemblyPlan } from "./logic";

export function equationInputs({ freeAtomCounts, ionIds }: TreasureBasinAssemblyPlan) {
  const groups = ionIds.map(id => POLYATOMIC_IONS.find(ion => ion.id === id)!.formula);
  const expand = treasureBasinAtomTotal(freeAtomCounts) + groups.length <= 6;
  const atoms = Object.entries(freeAtomCounts).flatMap(([symbol, n]) =>
    expand ? Array<string>(n).fill(symbol) : [n === 1 ? symbol : n + symbol]);
  return [...groups, ...atoms];
}

export function assemblyEquation(
  target: ReactionCompound | PolyatomicIon,
  plan: TreasureBasinAssemblyPlan,
  settings: FactorySettings,
) {
  const isIon = "charge" in target;
  const route: readonly Operation[] = isIon ? ["ion"]
    : settings.enabled.includes("lab") ? ["lab"] : requiredOperations(target);
  // A representative lattice fragment can contain many copies of the same symbol.
  const fragment = !isIon && target.kind === "allotrope" && target.atomCounts[target.formula];
  return {
    target,
    inputs: equationInputs(plan),
    product: fragment ? target.formula + " × " + fragment : target.formula,
    conditions: route.map(key => ({
      key,
      value: key === "heat" ? settings.heat + " °C" : key === "pressure" ? settings.pressure + " MPa" : "",
    })),
  };
}

export type AssemblyEquation = ReturnType<typeof assemblyEquation>;
