// Qualitative links for the virtual factory. Values are game levels, not process data.
// Names here select existing canonical records at build time only.
const lessons = [
  ["空气与水", "点燃", "水 二氧化碳 氧化镁"],
  ["空气与水", "通电", "氢气 氧气 臭氧"],
  ["空气与水", "冷却 分离", "氮气"],
  ["空气与水", "高压 搅拌", "碳酸", 0, 1],
  ["空气与水", "加热 高压 催化", "氨", 350, 5],
  ["空气与水", "催化 氧化", "过氧化氢"],
  ["厨房与调味", "蒸发 结晶", "氯化钠 氯化钾"],
  ["厨房与调味", "冷却 结晶", "碳酸氢钠（小苏打）"],
  ["厨房与调味", "加热", "碳酸钠（苏打）", 150],
  ["厨房与调味", "发酵", "乳酸 乙醇 檸檬酸"],
  ["厨房与调味", "发酵 氧化", "乙酸"],
  ["厨房与调味", "萃取", "咖啡因"],
  ["甜味与果蔬", "光照", "D-葡萄糖"],
  ["甜味与果蔬", "酶促", "D-果糖"],
  ["甜味与果蔬", "萃取", "苹果酸 酒石酸"],
  ["花果香气", "萃取", "薄荷醇 芳樟醇 柠烯 丁香酚 肉桂醛 苯甲醛 柠檬醛 茉莉酮 百里酚"],
  ["营养与身体", "水解", "甘氨酸 丙氨酸 谷氨酸 色氨酸 精氨酸 亮氨酸 酪氨酸 脯氨酸"],
  ["营养与身体", "酶促", "肌酸 牛磺酸 泛酸 生物素 烟酸 腺苷 尿苷 尿嘧啶 胞嘧啶"],
  ["油脂与洗护", "水解 搅拌", "甘油"],
  ["油脂与洗护", "加热 高压", "尿素", 150, 3],
  ["石头与房屋", "沉淀", "碳酸钙 碳酸镁 氢氧化镁 硫酸钡"],
  ["石头与房屋", "结晶", "二氧化硅 二水硫酸钙"],
  ["石头与房屋", "加热", "氧化钙 硅酸钙", 800],
  ["石头与房屋", "加热 高压", "金刚石", 1000, 10],
  ["色彩与电子", "氧化", "三氧化二铁 四氧化三铁 氧化铜 氧化锌 氧化铝 二氧化钛"],
  ["色彩与电子", "冷却 结晶", "五水硫酸铜 七水硫酸亚铁"],
  ["牙齿与日用", "蒸发 结晶", "七水硫酸镁 硫酸镁 氯化镁 氯化钙 十水碳酸钠 十二水硫酸铝钾"],
  ["牙齿与日用", "沉淀", "磷酸钙"],
  ["牙齿与日用", "中和 结晶", "硫酸钠 硫酸钾"],
];

const keys = {
  点燃: "ignite", 通电: "electric", 冷却: "cool", 分离: "separate", 高压: "pressure", 搅拌: "stir",
  加热: "heat", 催化: "catalyst", 氧化: "oxidize", 蒸发: "evaporate", 结晶: "crystal", 发酵: "ferment",
  萃取: "extract", 光照: "light", 酶促: "enzyme", 水解: "hydrolysis", 沉淀: "precipitate", 中和: "neutral",
};

export function attachFactoryLessons(records) {
  const byName = new Map(records.map(r => [r.name, r]));
  for (const [scene, operations, names, heat, pressure] of lessons) {
    const needs = operations.split(" ").map(key => keys[key]);
    for (const name of names.split(" ")) {
      const record = byName.get(name);
      if (!record || record.factory) throw new Error("Missing or duplicate lesson: " + name);
      if (dailyCaptions[name]) record.feature = record.profile.summary = dailyCaptions[name];
      if (name === "檸檬酸") record.name = "柠檬酸";
      record.factory = { scene, needs, ...(heat && { heat }), ...(pressure && { pressure }) };
    }
  }
}

// A compact composition chart. The spacing is purely illustrative, with no inferred bonds.
export function everydaySource(row) {
  const { formulaCid, name, nameEnglish, composition, formula = composition, family, kind, feature } = row;
  const tokens = [...composition.matchAll(/([A-Z][a-z]?)([1-9][0-9]*)?/g)];
  if (tokens.map(m => m[0]).join("") !== composition) throw new Error("Invalid formula for " + name);
  const symbols = tokens.flatMap(([, symbol, count]) => Array(Number(count ?? 1)).fill(symbol));
  const columns = Math.ceil(Math.sqrt(symbols.length * 1.2));
  return {
    id: "everyday-" + formulaCid, name, nameEnglish, formula, family, kind, feature,
    category: family === "organic" ? "other" : /氧化|硼酸酐/.test(name) ? "oxide"
      : /氮化|碳化|磷化|尖晶石|铬铁矿|钴蓝/.test(name) ? "other" : "salt",
    curriculumPriority: 1, representation: "composition-schematic",
    atoms: symbols.map((symbol, i) => ({ symbol, x: i % columns, y: Math.floor(i / columns) })),
    bonds: [],
    source: { name: "PubChem 分子式 CID " + formulaCid, url: "https://pubchem.ncbi.nlm.nih.gov/compound/" + formulaCid },
  };
}

// More concrete captions for legacy entries that previously had only a generic description.
const dailyCaptions = {
  甘油: "许多保湿霜里的甘油能吸引水分。",
  乙醇: "面团发酵时会产生少量乙醇。",
  泛酸: "也叫维生素B5，鸡蛋里就有。",
  肌酸: "肌肉储存和利用能量时会用到它。",
  尿苷: "它由尿嘧啶和核糖连接而成。",
  柠烯: "橙子皮里有香味的油中含有它。",
  乳酸: "酸奶的酸味主要来自乳酸。",
  腺苷: "它由腺嘌呤和核糖连接而成。",
  烟酸: "一种维生素B3，在花生里可以找到。",
  百里酚: "百里香气味的来源之一。",
  胞嘧啶: "DNA 中的字母 C 代表它。",
  薄荷醇: "让薄荷闻起来清凉的成分之一。",
  苯甲醛: "有杏仁气味的芳香成分。",
  丙氨酸: "鸡蛋里的蛋白质含有这种氨基酸单元。",
  丁香酚: "丁香气味的主要来源。",
  芳樟醇: "薰衣草和一些柑橘的香气成分。",
  甘氨酸: "结构最简单的蛋白质氨基酸。",
  谷氨酸: "番茄里的鲜味和它有关。",
  精氨酸: "花生蛋白里有这种含氮的氨基酸单元。",
  酒石酸: "葡萄里带酸味的成分之一。",
  酪氨酸: "奶酪蛋白质中可以找到这种氨基酸单元。",
  亮氨酸: "大豆蛋白中含有这种氨基酸单元。",
  茉莉酮: "茉莉花香的成分之一。",
  尿嘧啶: "RNA 中的字母 U 代表它。",
  柠檬醛: "柠檬草中有柠檬气味的成分。",
  檸檬酸: "柠檬和橙子里都有柠檬酸。",
  牛磺酸: "鱼和贝类里有这种含硫的物质。",
  苹果酸: "苹果带酸味的重要原因。",
  脯氨酸: "胶原蛋白里常见的氨基酸单元。",
  肉桂醛: "肉桂香味的主要来源。",
  色氨酸: "牛奶和大豆的蛋白质中都能找到它。",
  生物素: "也叫维生素B7，在鸡蛋和坚果里可以找到。",
};
