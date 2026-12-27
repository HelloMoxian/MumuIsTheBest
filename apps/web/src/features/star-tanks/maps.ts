export const WIDTH = 28,
  HEIGHT = 15;
export const BASE = { x: (WIDTH - 1) / 2, y: HEIGHT - 1.5 };
export const BASE_HP = 1000;
export const GATES = [1, 7, 13, 20, 26];
export const startPoint = (seat: number) => ({ x: WIDTH / 2 + (seat ? 3 : -4), y: HEIGHT - 1 });
// Equal lightness and low saturation keep the silhouettes legible.
export const groundTone = (stage: number) => `hsl(${(220 + ((stage - 1) % 720) * 137.5) % 360} 21% 21%)`;
export const walls: Point[] = [];
const core: Point[] = [];
for (let y = HEIGHT - 3; y < HEIGHT; y++)
  for (let x = WIDTH / 2 - 2; x <= WIDTH / 2 + 1; x++) {
    const outer = y === HEIGHT - 3 || Math.abs(x - BASE.x) > 1;
    (outer ? walls : core).push({ x, y });
  }
export type Point = { x: number; y: number };
export type Tile = "." | "b" | "r" | "R" | "s" | "w" | "g" | "i" | "h" | "f";
export const index = (x: number, y: number) => Math.round(y) * WIDTH + Math.round(x);

// Each sector paints a 9 × 5 array of cover formations. Keep a connected
// corridor between them so the starter tank can reach every sector.
const sectors = [
  ["晨星港", ".bb..gg..", ".b..s..bb", "...bb.g..", "g.s..b..g", ".bb..gg.."],
  ["潮汐湾", "gg..b..s.", ".ww..bb..", "..g.ww..i", "b..w..gg.", ".s..b..w."],
  ["双子塔", ".ss.bb.g.", "g.b..i..b", ".bb.s..g.", ".gs..bb..", "b..i..s.b"],
  ["极光冰原", "ii..bb...", "b.iii.s..", ".g..i..bb", "..sb..iii", ".ii..g.b."],
  ["翡翠林", ".gg.b..gg", "g..s.gg..", ".gb..s..g", "...gg.bb.", ".gg.b..s."],
  ["金沙洲", "b.w..gg.b", ".ww.b..s.", "..g.s..ww", "g.b..ww..", ".b..w..gg"],
  ["云中桥", "..s..i..b", ".ww..w..w", "gg.bb..s.", ".w..w..ww", "b...ig.b."],
  ["熔岩谷", "b.b..ss..", ".g.bb..g.", "s...b.b.s", ".bb...sg.", "...ss..bb"],
  ["风车岭", "..b.ii.g.", "g..b..ss.", ".ii..b..w", ".s.ig.b..", "b..w...b."],
  ["深蓝礁", "..ww..s..", ".w..g..bb", "g..w..www", "..ww.g.b.", ".ss.w..g."],
  ["月影城", ".bsb..g..", "b...b.ii.", ".gg..s..b", ".b..sb.g.", "s...gg.b."],
  ["雪松站", "g..ii..gg", ".s..gg.b.", ".ii..s..i", "gg.b..i..", ".b..ig..s"],
  ["琥珀峡", "..bb.w.g.", ".ss..b..w", ".g.b.g.b.", "w...bb.s.", ".b.g..ww."],
  ["环形湖", "b..gg..b.", ".g..www..", "..ww..gb.", ".w..www..", ".bb..s.g."],
  ["紫晶矿", "s..b.s..g", ".sb..gi..", "..s..b.ss", ".gi.b..s.", "g..ss..b."],
  ["飞星渡", "..i.bb.g.", ".g..w..ii", "ss..ig..b", "i.ww..s..", ".b.i..gg."],
  ["雷雨林", ".gg.w.g..", "g.ss..gg.", ".w.g.bb.g", ".gb..ww..", "s..gg..b."],
  ["白夜堡", "b..ss..bi", ".ii.b..s.", ".s..ii..g", "i..bs..bb", "..s..ii.."],
  ["陨石带", ".bs..w.s.", "g..bi..bb", "..gb.s..w", ".ss..g.b.", "b..w..sg."],
  ["星冠城", "..s.b.g.b", ".bb..s.w.", "g..s..bbs", ".ws..b.g.", ".b.gs..b."],
] as const;

export function sector(stage: number) {
  if (!Number.isSafeInteger(stage) || stage < 1) throw new RangeError("关卡必须从 1 开始");
  return sectors[(stage - 1) % sectors.length];
}
export function battlefield(stage: number) {
  const [name, ...lines] = sector(stage);
  const tiles: Tile[] = Array(WIDTH * HEIGHT).fill(".");
  const patterns = [
    ["##", ".#"],
    ["#.", "##"],
    ["#.", ".#"],
    ["##", ".."],
    ["##", "#."],
    [".#", ".#"],
    [".#", "##"],
    ["##", "##"],
    [".#", "#."],
  ];
  lines.forEach((line, row) => {
    for (let col = 0; col < 9; col++) {
      const accent = line[(col * 5 + 1) % 9];
      const material = (
        line[col] === "." && (row + col + ((stage - 1) % 20) + 1) % 3 !== 0 ? accent : line[col]
      ) as Tile;
      if (material === ".") continue;
      const seed = (((stage - 1) % 20) + 1) * 37 + row * 19 + col * 13;
      const shape = patterns[seed % patterns.length];
      // Each 2×2 formation has an open lane on either side. The
      // last row stops short of the pilots and their escape routes.
      const x0 = 1 + col * 3,
        y0 = 1 + row * 3;
      if (y0 === HEIGHT - 2 && Math.abs(x0 + 0.5 - BASE.x) <= 5) continue;
      const rows = Math.min(2, HEIGHT - 1 - y0);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < 2; x++) {
          if (
            shape[y][seed % 2 ? x : 1 - x] === "#" ||
            (material === "w" && y === 1) ||
            (material === "g" && x === 1)
          )
            tiles[index(x0 + x, y0 + y)] = material;
        }
        if ((col === 0 || col === 8) && material !== "s")
          tiles[index(col === 0 ? 0 : WIDTH - 1, y0 + y)] = material;
      }
    }
  });
  // Leave an open lane above the widened fortifications.
  for (let x = WIDTH / 2 - 3; x <= WIDTH / 2 + 2; x++) tiles[index(x, HEIGHT - 4)] = ".";
  for (const p of walls) tiles[index(p.x, p.y)] = "b";
  for (const p of core) tiles[index(p.x, p.y)] = "h";
  return { name, tiles };
}
