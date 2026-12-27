import { BASE_HP } from "./maps";

// Map the sprite's shading to brushed silver at full health, amber at
// half health, and deep red with hot gold highlights near destruction.
export function fortressPalette(hp: number) {
  const damage = Math.max(0, Math.min(1, 1 - hp / BASE_HP));
  const silver = [
    [8, 14, 34],
    [57, 80, 111],
    [165, 192, 216],
    [227, 241, 255],
    [255, 255, 255],
  ];
  const gold = [
    [30, 14, 23],
    [126, 63, 22],
    [250, 163, 35],
    [255, 215, 95],
    [255, 251, 211],
  ];
  const red = [
    [34, 5, 19],
    [154, 14, 9],
    [251, 53, 9],
    [255, 133, 20],
    [255, 231, 101],
  ];
  const from = damage < 0.5 ? silver : gold,
    to = damage < 0.5 ? gold : red;
  const t = damage < 0.5 ? damage * 2 : damage * 2 - 1;
  return from.map((rgb, i) => rgb.map((v, j) => Math.round(v + (to[i][j] - v) * t)));
}

export class Fortress {
  private layer = document.createElement("canvas");
  private tones?: Uint8Array;
  private rgba?: ImageData;
  private lastHp = -1;
  private glow = "";
  draw(c: CanvasRenderingContext2D, image: HTMLImageElement, health: number, x: number, y: number) {
    const size = 160;
    if (!this.tones) {
      this.layer.width = this.layer.height = size;
      const ctx = this.layer.getContext("2d")!;
      ctx.drawImage(image, 0, 0, size, size);
      this.rgba = ctx.getImageData(0, 0, size, size);
      const data = this.rgba.data;
      this.tones = Uint8Array.from(
        { length: size * size },
        (_, i) => 0.25 * data[4 * i] + 0.6 * data[4 * i + 1] + 0.15 * data[4 * i + 2],
      );
    }
    if (this.lastHp !== health) {
      const palette = fortressPalette(health);
      this.glow = "rgb(" + palette[2].join(",") + ")";
      const lookup = new Uint8ClampedArray(256 * 3);
      for (let i = 0; i < 256; i++) {
        const v = (i * 4) / 255,
          k = Math.min(3, Math.floor(v));
        for (let j = 0; j < 3; j++)
          lookup[i * 3 + j] = palette[k][j] + (palette[k + 1][j] - palette[k][j]) * (v - k);
      }
      const imageData = this.rgba!;
      for (let i = 0; i < this.tones.length; i++) {
        const offset = this.tones[i] * 3;
        for (let j = 0; j < 3; j++) imageData.data[4 * i + j] = lookup[offset + j];
      }
      this.layer.getContext("2d")!.putImageData(imageData, 0, 0);
      this.lastHp = health;
    }
    c.save();
    c.shadowColor = this.glow;
    c.shadowBlur = 12 + 20 * (1 - health / BASE_HP);
    c.drawImage(this.layer, x - size / 2, y - size / 2);
    c.restore();
  }
}
