import type { ReactionCompound } from "../reaction-furnace/logic";

export const OPERATIONS = {
  heat: "加热", pressure: "高压", ignite: "点燃", light: "光照", electric: "通电",
  catalyst: "催化", stir: "搅拌", cool: "冷却", evaporate: "蒸发", crystal: "结晶",
  neutral: "中和", precipitate: "沉淀", oxidize: "氧化", hydrolysis: "水解",
  ester: "酯化", ferment: "发酵", enzyme: "酶促", extract: "萃取", separate: "分离",
  ion: "组原子团", lab: "超级化学实验室",
} as const;

export type Operation = keyof typeof OPERATIONS;
export type FactorySettings = {
  enabled: readonly Operation[];
  heat: number;
  pressure: number;
  goalId: string | null;
};

export const INITIAL_SETTINGS: FactorySettings = { enabled: [], heat: 100, pressure: 1, goalId: null };
export const LEVELS = {
  heat: [50, 100, 150, 200, 250, 300, 350, 400, 500, 600, 800, 1000],
  pressure: [0.5, 1, 2, 3, 4, 5, 6, 8, 10],
};

export function adjustLevel(settings: FactorySettings, key: keyof typeof LEVELS, delta: -1 | 1): FactorySettings {
  const levels = LEVELS[key];
  const next = levels[levels.indexOf(settings[key]) + delta];
  return next === undefined ? settings : { ...settings, [key]: next };
}

export function toggleOperation(settings: FactorySettings, key: Operation): FactorySettings {
  const enabled = settings.enabled.includes(key)
    ? settings.enabled.filter(item => item !== key)
    : [...settings.enabled.filter(item => !(item === "heat" && key === "cool" || item === "cool" && key === "heat")), key];
  return { ...settings, enabled };
}

// Unspecified routes use the virtual lab instead of inventing preparation steps.
export function requiredOperations(compound: ReactionCompound): readonly Operation[] {
  return (compound.factory?.needs ?? ["lab"]) as readonly Operation[];
}

export function missingOperations(compound: ReactionCompound, settings: FactorySettings) {
  if (settings.enabled.includes("lab")) return [];
  return requiredOperations(compound).filter(key => !settings.enabled.includes(key)
    || (key === "heat" && settings.heat < (compound.factory?.heat ?? 0))
    || (key === "pressure" && settings.pressure < (compound.factory?.pressure ?? 0)));
}

export function conditionsMet(compound: ReactionCompound, settings: FactorySettings) {
  return (!settings.goalId || settings.goalId === compound.id)
    && missingOperations(compound, settings).length === 0;
}

export function operationLabel(compound: ReactionCompound, key: Operation) {
  if (key === "heat") return "加热 ≥ " + compound.factory?.heat + " °C";
  if (key === "pressure") return "高压 ≥ " + compound.factory?.pressure + " MPa";
  return OPERATIONS[key];
}

export const OPERATION_NOTES: Record<Operation, string> = {
  heat: "加热给粒子更多能量。这里的温度是游戏档位。",
  pressure: "高压让气体粒子靠得更近。这里的压力是游戏档位。",
  ignite: "点燃给燃烧一个开始的信号。",
  light: "光能给叶子制造糖提供能量。",
  electric: "电能可以让一些物质发生变化。",
  catalyst: "催化剂能让一些反应更快。",
  stir: "搅拌让不同的成分混合得更均匀。",
  cool: "冷却会带走热量，有时能让晶体出现。",
  evaporate: "水蒸发后，原来溶在水里的盐会留下来。",
  crystal: "结晶时，粒子会排成有规律的队伍。",
  neutral: "中和时，酸和碱会发生反应。",
  precipitate: "沉淀是从溶液里出现的难溶固体。",
  oxidize: "铁生锈就是一种氧化现象。",
  hydrolysis: "水解时，水参与把大分子拆成小部分。",
  ester: "酯化能形成酯，有些酯有水果香味。",
  ferment: "酸奶的酸味和发酵有关。",
  enzyme: "酶像小帮手，能加快特定的反应。",
  extract: "萃取把已有的成分取出来，例如茶里的咖啡因。",
  separate: "分离把混在一起的成分分开。",
  ion: "游离原子可以在模型中组成带电的原子团。",
  lab: "实验室能提供任意条件。选好目标，备齐原料就能合成。",
};
