// Offline only. Each palette is a 5 × 4 WebP sheet. Rerun after changing
// the preset list. PLAYWRIGHT_MODULE may name a local Playwright installation.
import { createRequire } from "node:module";
import { writeFile, mkdir } from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const out = new URL("../apps/web/public/images/star-tanks/blasts/", import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  const page = await browser.newPage();
  const styles = {
    ember: ["#fff8c4", "#ffd039", "#fa5c13", "#8d2414"],
    plasma: ["#e2ffff", "#7efdff", "#118cff", "#344d9c"],
    nova: ["#fff2ef", "#ffaaff", "#b042ef", "#622c9b"],
    solar: ["#fffdeb", "#fff495", "#ffab26", "#a44110"],
  };
  for (const [style, palette] of Object.entries(styles)) {
    const result = await page.evaluate((colors) => {
      const size = 192,
        canvas = document.createElement("canvas");
      canvas.width = 5 * size;
      canvas.height = 4 * size;
      const c = canvas.getContext("2d");
      const tau = 2 * Math.PI;
      let seed = 7899;
      const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      const puffs = Array.from({ length: 20 }, (_, i) => ({
        a: i * 2.4,
        r: 16 + 29 * rand(),
        size: 12 + 11 * rand(),
        delay: rand() * 0.19,
      }));
      const sparks = Array.from({ length: 38 }, (_, i) => ({
        a: i * 2.4,
        d: 43 + 42 * rand(),
        w: 1 + rand() * 2,
        t: rand() * 0.18,
      }));
      function orb(x, y, r, stops, alpha = 1) {
        const g = c.createRadialGradient(x - r * 0.16, y - r * 0.2, 0, x, y, r);
        for (const [n, col] of stops) g.addColorStop(n, col);
        c.globalAlpha = Math.max(0, Math.min(1, alpha));
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, tau);
        c.fill();
      }
      for (let frame = 0; frame < 20; frame++) {
        c.save();
        c.translate((frame % 5) * size + 96, Math.floor(frame / 5) * size + 96);
        const t = (frame + 0.3) / 20;
        const push = 1 - Math.pow(1 - t, 4);
        orb(
          0,
          0,
          90 * push + 4,
          [
            [0, colors[0]],
            [0.45, colors[2]],
            [1, colors[2] + "00"],
          ],
          0.62 * (1 - t) ** 2,
        );
        c.lineWidth = 3 * (1 - t);
        c.strokeStyle = colors[1];
        c.globalAlpha = Math.max(0, 0.9 - t * 2);
        c.beginPath();
        c.arc(0, 0, 84 * push, 0, tau);
        c.stroke();
        for (const p of puffs) {
          const v = (t - p.delay) / (1 - p.delay);
          if (v <= 0) continue;
          const d = p.r * (1 - (1 - v) ** 5),
            x = d * Math.cos(p.a),
            y = d * Math.sin(p.a) - v * v * 15;
          const r = p.size * Math.min(1, v * 6) * (1.3 - 0.58 * v);
          orb(
            x,
            y,
            r * 1.14,
            [
              [0, "#715a63"],
              [0.72, "#514056"],
              [1, "#241f3600"],
            ],
            1 - v,
          );
          orb(
            x,
            y,
            r,
            [
              [0, colors[0]],
              [0.42, colors[1]],
              [0.76, colors[2]],
              [0.91, colors[3]],
              [1, colors[3] + "00"],
            ],
            1.25 - v * 1.85,
          );
        }
        const energy = Math.max(0, 1 - t * 1.85);
        if (energy) {
          orb(
            0,
            0,
            Math.min(45, 10 + t * 240) * energy ** 0.5,
            [
              [0, "#ffffff"],
              [0.4, colors[0]],
              [0.7, colors[1]],
              [1, colors[2] + "00"],
            ],
            energy * 1.7,
          );
          c.globalAlpha = energy ** 2;
          c.fillStyle = colors[0];
          c.beginPath();
          for (let i = 0; i < 32; i++) {
            const r = i % 2 ? 12 : (i % 4 ? 51 : 79) * energy;
            c.lineTo(Math.cos((i * tau) / 32) * r, Math.sin((i * tau) / 32) * r);
          }
          c.fill();
        }
        for (const s of sparks) {
          const v = t - s.t;
          if (v < 0) continue;
          const d = s.d * (1 - (1 - v) ** 4);
          c.save();
          c.translate(Math.cos(s.a) * d, Math.sin(s.a) * d + v * v * 9);
          c.rotate(s.a);
          c.globalAlpha = Math.max(0, 1 - v * 1.2);
          c.fillStyle = colors[1];
          c.fillRect(-Math.max(2, 21 * (1 - v) ** 4), -s.w / 2, Math.max(2, 21 * (1 - v) ** 4), s.w);
          c.restore();
        }
        c.restore();
      }
      return canvas.toDataURL("image/webp", 0.92).split(",")[1];
    }, palette);
    await writeFile(new URL(style + ".webp", out), Buffer.from(result, "base64"));
  }
} finally {
  await browser.close();
}
