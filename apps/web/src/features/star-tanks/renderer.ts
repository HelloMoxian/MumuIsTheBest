import { arc, palettes, SPAN } from "./airstrike";
import { Scoreboard, seatColors } from "./scoreboard";
import { Fortress } from "./fortress";
import { masonry } from "./engineer";
import { directions, gifts, type Battle, type Shell } from "./engine";
import { BASE, WIDTH, HEIGHT, GATES, groundTone } from "./maps";
export const unit = 96;
export const pixels = WIDTH * unit;
export const artPath = (name: string) =>
  "/images/star-tanks/" + (name.includes("-") ? "fleet/" : "items/") + name + ".png";
const barHeight = 66;
const fieldHeight = (pixels * 9) / 16 - barHeight;
// Preserve the original cell aspect at 1.5×. The extra third of
// a row is split between the upper and lower edges of the terrain.
const scaleY = fieldHeight / ((HEIGHT + 1 / 3) * 80);
const insetY = (fieldHeight - HEIGHT * 80 * scaleY) / 2;
type Ctx = CanvasRenderingContext2D;
function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = color;
  c.fill();
}
function circle(c: Ctx, x: number, y: number, r: number, color: string | CanvasGradient, stroke = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (stroke) {
    c.strokeStyle = color;
    c.lineWidth = stroke;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}
function projectile(c: Ctx, s: Shell) {
  c.save();
  c.translate(s.x * 80, s.y * 80);
  if (s.owner < 0) {
    c.shadowBlur = 13;
    c.shadowColor = "#ff342f";
    circle(c, 0, 0, 14, "#fc273d");
    c.shadowBlur = 0;
    circle(c, 0, 0, 13, "#ffc8af", 2.6);
    circle(c, -1, -1, 8, "#fffdf4");
  } else {
    c.rotate(Math.atan2(s.vy, s.vx));
    const color = s.ammo
      ? { bolt: "#64eeff", fire: "#ff722e", laser: "#ff6eda", seek: "#76ffc7" }[s.ammo]
      : "#ffcd3f";
    const length = s.ammo === "laser" ? 95 : 38;
    const trail = c.createLinearGradient(-length, 0, 0, 0);
    trail.addColorStop(0, color + "00");
    trail.addColorStop(0.6, color + "77");
    trail.addColorStop(1, color);
    c.shadowBlur = 10;
    c.shadowColor = color;
    c.fillStyle = trail;
    c.beginPath();
    c.moveTo(-length, 0);
    c.lineTo(0, -6);
    c.lineTo(0, 6);
    c.closePath();
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(0, 0, 12, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fffef0";
    c.beginPath();
    c.ellipse(1, 0, 9, 5, 0, 0, Math.PI * 2);
    c.fill();
    if (s.ammo === "bolt") {
      c.strokeStyle = "#e0fcff";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-39, 0);
      c.lineTo(-25, -7);
      c.lineTo(-17, 7);
      c.lineTo(-4, 0);
      c.stroke();
    }
  }
  c.restore();
}
export class ArenaArt {
  private board = new Scoreboard();
  private base = new Fortress();
  images = new Map<string, HTMLImageElement>();
  missing = false;
  async load() {
    const ids = [
      ...Array.from({ length: 10 }, (_, i) => ["hero-" + (i + 1), "enemy-" + (i + 1)]).flat(),
      ...Object.keys(gifts),
      "tree",
      "home",
      "steel",
      "dust",
      "river",
      "ice",
      "brick",
      "bomber",
      "engineer",
      ...palettes,
    ];
    await Promise.all(
      ids.map(async (id) => {
        const img = new Image();
        img.src = palettes.some((key) => key === id)
          ? "/images/star-tanks/blasts/" + id + ".webp"
          : artPath(id);
        try {
          await img.decode();
          this.images.set(id, img);
        } catch {
          this.missing = true;
        }
      }),
    );
  }
  sprite(c: Ctx, id: string, size: number, x = 0, y = 0) {
    const img = this.images.get(id);
    if (img) {
      const cut = id === "hero-9" ? 4 : 0;
      c.drawImage(
        img,
        cut,
        cut,
        img.width - 2 * cut,
        img.height - 2 * cut,
        x - size / 2,
        y - size / 2,
        size,
        size,
      );
    } else {
      box(
        c,
        x - size * 0.34,
        y - size * 0.34,
        size * 0.68,
        size * 0.68,
        9,
        id.startsWith("enemy") ? "#ff797c" : id === "tree" ? "#149777" : "#66daff",
      );
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#10122f";
      c.font = "bold 24px sans-serif";
      c.fillText(
        id === "home" ? "家" : id.includes("-") ? "▲" : (gifts[id as keyof typeof gifts]?.[0] ?? "◆"),
        x,
        y,
      );
    }
  }
  private terrain = document.createElement("canvas");
  private painted = "";
  private ground(g: Battle) {
    const tone = groundTone(g.stage);
    const key = tone + g.tiles.join("");
    if (key === this.painted) return;
    this.painted = key;
    const layer = this.terrain;
    layer.width = pixels;
    layer.height = fieldHeight;
    const c = layer.getContext("2d")!;
    c.scale(unit / 80, scaleY);
    c.fillStyle = tone;
    c.fillRect(0, 0, WIDTH * 80, fieldHeight / scaleY);
    const dust = this.images.get("dust");
    if (dust) {
      c.save();
      c.globalAlpha = 0.55;
      c.globalCompositeOperation = "luminosity";
      for (let y = 0; y * 720 < fieldHeight / scaleY; y++)
        for (let x = 0; x * 720 < WIDTH * 80; x++) {
          c.save();
          c.translate((x + (x % 2)) * 720, (y + (y % 2)) * 720);
          c.scale(x % 2 ? -1 : 1, y % 2 ? -1 : 1);
          c.drawImage(dust, 0, 0, 720, 720);
          c.restore();
        }
      c.restore();
    }
    c.translate(0, insetY / scaleY);
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++) {
        const t = g.tiles[y * WIDTH + x];
        if (t === ".") continue;
        c.save();
        c.translate(x * 80, y * 80);
        if (t === "w" || t === "i" || masonry(t)) {
          const stone = masonry(t);
          const img = this.images.get(stone ? "brick" : t === "w" ? "river" : "ice");
          const size = stone ? 248 : 152;
          if (stone) {
            c.shadowBlur = 6;
            c.shadowOffsetY = 5;
            c.shadowColor = "#030619cd";
            box(c, 0, 0, 80, 80, 4, "#422127");
            c.shadowBlur = 0;
            c.shadowOffsetY = 0;
          }
          if (img)
            c.drawImage(
              img,
              (x % (stone ? 2 : 4)) * size,
              (y % (stone ? 2 : 4)) * size,
              size,
              size,
              0,
              0,
              80,
              80,
            );
          else box(c, 0, 0, 80, 80, 2, stone ? "#9f543c" : t === "w" ? "#125777" : "#6591a5");
          if (stone) {
            box(c, 0, 0, 80, 4, 1, "#ffb59144");
            box(c, 0, 75, 80, 5, 1, "#220e19aa");
            if (t === "r" || t === "R") {
              for (const x of t === "r" ? [35] : [13, 56]) {
                box(c, x, 0, 11, 80, 2, "#394356");
                box(c, x + 1, 0, 8, 80, 1, "#a4a1a3");
                for (const y of [9, 70]) circle(c, x + 5, y, 3, "#ffe197");
              }
            }
          } else {
            if (t === "w") box(c, 0, 0, 80, 80, 1, "#0699df30");
            for (let d = 0; d < 4; d++) {
              const nx = x + [0, 1, 0, -1][d],
                ny = y + [-1, 0, 1, 0][d];
              if (nx < 0 || nx >= WIDTH || g.tiles[ny * WIDTH + nx] !== t) {
                box(c, 0, 0, 80, 6, 2, "#09172d88");
                box(c, 0, 6, 80, 2, 1, "#6dcad285");
              }
              c.translate(80, 0);
              c.rotate(Math.PI / 2);
            }
          }
        }
        if (t === "s" || t === "f") {
          c.globalAlpha = 0.68;
          this.sprite(c, "steel", 99, 40, 40);
          if (t === "f") circle(c, 40, 40, 36, "#62faff", 4);
        }
        if (t === "g") {
          c.globalAlpha = 0.72;
          this.sprite(c, "tree", 98, 40, 40);
        }
        c.restore();
      }
    // A subdued substrate keeps the interactive silhouettes bright.
    box(c, 0, -insetY / scaleY, WIDTH * 80, fieldHeight / scaleY, 0, "#090e2838");
    for (const x of GATES) {
      box(c, x * 80 + 9, 0, 62, 4, 2, "#995363");
    }
  }
  private flight(c: Ctx, g: Battle, reduced: boolean) {
    for (const block of g.blocks) {
      const p = reduced ? block : arc(block);
      c.save();
      c.translate(p.x * 80, p.y * 80);
      c.rotate(reduced ? 0 : block.age * 8);
      box(c, -26, -14, 52, 28, 4, "#582b25");
      box(c, -25, -14, 50, 22, 4, "#db7140");
      box(c, -23, -12, 46, 4, 2, "#ffbc76");
      c.restore();
    }
    const plane = g.plane;
    if (!plane) return;
    for (const b of plane.bombs) {
      const p = reduced ? b : arc(b);
      const k = b.age / b.duration;
      c.save();
      c.translate(p.x * 80, p.y * 80);
      const angle = Math.atan2(b.y - b.origin.y - 4 * b.lift * (1 - 2 * k), b.x - b.origin.x);
      c.rotate(angle);
      c.scale(1.25 - 0.55 * k, 1.25 - 0.55 * k);
      const tint = ["#ff8247", "#ffd266", "#a7c3ff"][b.variant];
      const tail = c.createLinearGradient(-70, 0, -10, 0);
      tail.addColorStop(0, tint + "00");
      tail.addColorStop(1, tint + "dd");
      box(c, -70, -3, 60, 6, 3, tail);
      box(c, -23, -14, 9, 28, 3, tint);
      box(c, -18, -10, 40, 20, 9, "#0e1934");
      box(c, -11, -7, 26, 5, 2, "#7588ac");
      box(c, 6, -10, 6, 20, 2, tint);
      c.restore();
    }
    c.save();
    c.translate(plane.x * 80, plane.y * 80);
    // See the pilot and incoming rounds even as the wing crosses their path.
    c.globalAlpha = g.players.some((p) => p.hp && Math.abs(p.x - plane.x) < 4 && Math.abs(p.y - plane.y) < 4)
      ? 0.42
      : 0.93;
    for (const y of [-159, -90, 90, 159]) {
      const exhaust = c.createLinearGradient(-310, 0, -80, 0);
      exhaust.addColorStop(0, "#5eeaff00");
      exhaust.addColorStop(1, "#59efffbf");
      box(c, -310, y - 8, 230, 16, 8, exhaust);
    }
    this.sprite(c, "bomber", SPAN * 80);
    c.restore();
  }
  draw(canvas: HTMLCanvasElement, g: Battle, reduced: boolean) {
    const c = canvas.getContext("2d");
    if (!c) return;
    const time = reduced ? 0 : g.clock;
    this.ground(g);
    c.drawImage(this.terrain, 0, barHeight);
    c.save();
    c.translate(0, barHeight + insetY);
    c.scale(unit / 80, scaleY);
    c.translate(40, 40);
    const home = this.images.get("home");
    if (home) this.base.draw(c, home, g.health, BASE.x * 80, BASE.y * 80);
    else this.sprite(c, "home", 160, BASE.x * 80, BASE.y * 80);
    for (const e of g.blasts) {
      const sheet = this.images.get(e.palette);
      const progress = e.age / e.duration;
      const frame = reduced ? 6 : Math.min(19, Math.floor(progress * 20));
      const d = e.diameter * 80;
      c.save();
      c.translate(e.x * 80, e.y * 80);
      c.rotate(e.angle);
      if (reduced) c.globalAlpha = 0.45 * (1 - progress);
      if (sheet)
        c.drawImage(sheet, (frame % 5) * 192, Math.floor(frame / 5) * 192, 192, 192, -d / 2, -d / 2, d, d);
      else circle(c, 0, 0, d * 0.32, "#ffa643", 4);
      c.restore();
    }
    // The glow belongs to the ground plane. Its radius is exactly one tile.
    for (const p of g.players) {
      if (!p.hp) continue;
      const x = p.x * 80,
        y = p.y * 80,
        color = seatColors[p.seat];
      const halo = c.createRadialGradient(x, y, 0, x, y, 80);
      halo.addColorStop(0, color + "f0");
      halo.addColorStop(0.38, color + "d8");
      halo.addColorStop(0.57, color + "8c");
      halo.addColorStop(0.82, color + "28");
      halo.addColorStop(1, color + "00");
      circle(c, x, y, 80, halo);
    }
    for (const tank of [...g.enemies, ...g.players]) {
      if (tank.hp <= 0) continue;
      c.save();
      c.translate(tank.x * 80, tank.y * 80);
      const hero = "seat" in tank;
      const color = hero ? seatColors[tank.seat] : "#ffb8a0";
      circle(c, 0, 6, 33, "#050a2280");
      if (hero) {
        circle(c, 0, 0, 40, color, 2);
        if (tank.shield > 0) circle(c, 0, 0, 47, "#dbffff", 2);
        if (tank.boat) this.sprite(c, "boat", 96);
      } else if (tank.prize) {
        for (let j = 0; j < 6; j++) {
          const a = time * 2 + (j * Math.PI) / 3;
          c.strokeStyle = ["#ff79a4", "#ffc441", "#fbf384", "#66ffdc", "#64dbff", "#af87ff"][j];
          c.lineWidth = 5;
          c.beginPath();
          c.arc(0, 0, 37 + Math.sin(time * 3) * 1.5, a, a + 1.05);
          c.stroke();
        }
      }
      const [dx, dy] = directions[tank.dir];
      c.save();
      const digger = !hero && tank.excavator;
      if (digger) {
        if (digger.dash && !reduced) {
          for (let k = 0; k < 6; k++) {
            const d = (time * 180 + 17 * k) % 90;
            const side = k % 2 ? 19 : -19;
            circle(c, -dx * (d + 24) + dy * side, -dy * (d + 24) + dx * side, 13 - d * 0.11, "#ffdda37d");
          }
        }
        if (dx > 0) c.scale(-1, 1);
      } else c.rotate(Math.atan2(dy, dx) + Math.PI / 2);
      c.shadowColor = hero ? color : "#fff0ce";
      c.shadowBlur = hero ? 14 : 5;
      this.sprite(
        c,
        hero ? "hero-" + tank.tier : digger ? "engineer" : "enemy-" + tank.kind,
        hero ? (tank.tier >= 8 ? 93 : 103) : digger ? 108 : 96,
      );
      c.restore();
      if (!hero && tank.prize) this.sprite(c, "star", 40, digger && dx <= 0 ? 34 : -28, -25);
      if (hero) {
        c.fillStyle = color;
        for (let j = 0; j <= tank.seat; j++) {
          const x = (j - tank.seat / 2) * 16;
          c.beginPath();
          c.moveTo(x - 7, 40);
          c.lineTo(x, 31);
          c.lineTo(x + 7, 40);
          c.fill();
        }
      }
      c.restore();
    }
    this.flight(c, g, reduced);
    for (const item of g.loot) {
      if (item.age < item.duration) {
        if (!reduced) {
          const t = item.age / item.duration;
          const pos = arc(item);
          c.save();
          c.lineCap = "round";
          for (let k = 1; k <= 12; k++) {
            const a = arc(item, t - (k - 1) * 0.023),
              b = arc(item, t - k * 0.023);
            c.strokeStyle = "#ffda57";
            c.lineWidth = 11 - k * 0.8;
            c.globalAlpha = 1 - k / 13;
            c.beginPath();
            c.moveTo(a.x * 80, a.y * 80);
            c.lineTo(b.x * 80, b.y * 80);
            c.stroke();
          }
          c.globalAlpha = 1;
          circle(c, pos.x * 80, pos.y * 80, 10, "#fffad2");
          c.restore();
        }
        continue;
      }
      c.save();
      c.translate(item.x * 80, item.y * 80 + Math.sin(time * 3) * 3);
      c.shadowBlur = 16;
      c.shadowColor = "#fff072";
      circle(c, 0, 0, 32, "#352f5d");
      c.shadowBlur = 0;
      circle(c, 0, 0, 32, "#ffeb84", 3);
      this.sprite(c, item.gift, 60);
      c.restore();
    }
    for (const s of g.shots) projectile(c, s);
    for (const e of g.effects) {
      c.save();
      c.translate(e.x * 80, e.y * 80);
      const progress = e.age / 0.26;
      c.globalAlpha = 1 - progress;
      if (e.end) {
        c.beginPath();
        c.moveTo(0, 0);
        for (let i = 1; i <= 8; i++)
          c.lineTo((e.end.x - e.x) * 10 * i + (i % 2 ? 8 : 0), (e.end.y - e.y) * 10 * i + (i % 2 ? -8 : 0));
        c.strokeStyle = e.color;
        c.lineWidth = 6;
        c.stroke();
      } else {
        const r = e.size * 80 * (reduced ? 0.6 : 0.15 + progress);
        circle(c, 0, 0, r, e.color, 4);
        if (!reduced)
          for (let k = 0; k < 8; k++) {
            circle(c, 0, r * 1.2, 4 * (1 - progress), "#fff2c9");
            c.rotate(Math.PI / 4);
          }
      }
      c.restore();
    }
    c.restore();
    this.board.draw(canvas, c, g, barHeight);
  }
}
