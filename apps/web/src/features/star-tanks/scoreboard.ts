import { remaining, type Battle, type Pilot } from "./engine";

export const seatColors = ["#fff297", "#ffad69"];
type Text = [string, string, number, number];
const ink = "#f4f8ff",
  muted = "#aac2db";
function player(p: Pilot): Text[] {
  const color = seatColors[p.seat];
  return [
    [p.seat + 1 + "P", color, 44, 0],
    ["Lv." + p.tier, color, 36, 32],
    ["♥", "#ff667f", 39, 36],
    [String(p.hp), ink, 38, 10],
    ["击破", muted, 30, 38],
    [String(p.kills), ink, 38, 12],
    ["得分", muted, 30, 38],
    [String(p.score), ink, 38, 12],
  ];
}

// Keep the entire strip outside the playable rows, even when a large
// explosion reaches the top edge. Only rasterize text on value changes.
export class Scoreboard {
  private layer = document.createElement("canvas");
  private last = "";
  draw(canvas: HTMLCanvasElement, c: CanvasRenderingContext2D, g: Battle, height: number) {
    const left = remaining(g);
    const status =
      g.players
        .map((p) => `${p.seat + 1}号，${p.tier}级，生命${p.hp}，击破${p.kills}，得分${p.score}`)
        .join("。") + `。第${g.stage}关，剩余敌军${left}，备用坦克${g.stock}`;
    if (this.last !== status) {
      this.last = status;
      canvas.setAttribute("aria-description", status);
      const w = (this.layer.width = canvas.width);
      this.layer.height = height;
      const ctx = this.layer.getContext("2d")!;
      ctx.fillStyle = "#080e21";
      ctx.fillRect(0, 0, w, height);
      ctx.fillStyle = "#263856";
      ctx.fillRect(0, height - 2, w, 2);
      const round: Text[] = [
        ["第 " + g.stage + " 关", "#79ecff", 36, 0],
        ["余敌", muted, 31, 48],
        [String(left), "#ff9090", 39, 12],
        ["备用", muted, 31, 48],
        [String(g.stock), ink, 39, 12],
      ];
      const segments =
        g.players.length === 2
          ? [player(g.players[0]), round, player(g.players[1])]
          : [player(g.players[0]), round];
      const font = (size: number) => `800 ${size}px "Arial", "PingFang SC", sans-serif`;
      ctx.textBaseline = "middle";
      for (const [i, row] of segments.entries()) {
        let width = 0;
        for (const [label, , size, gap] of row) {
          ctx.font = font(size);
          width += gap + ctx.measureText(label).width;
        }
        const middle = segments.length === 2 ? (i ? 0.72 : 0.28) : [0.172, 0.5, 0.828][i];
        ctx.save();
        ctx.translate(middle * w, height / 2 + 1);
        ctx.scale(Math.min(1, (w / segments.length - 42) / width), 1);
        let x = -width / 2;
        for (const [label, color, size, gap] of row) {
          ctx.fillStyle = color;
          ctx.font = font(size);
          x += gap;
          ctx.fillText(label, x, 0);
          x += ctx.measureText(label).width;
        }
        ctx.restore();
      }
    }
    c.drawImage(this.layer, 0, 0);
  }
}
