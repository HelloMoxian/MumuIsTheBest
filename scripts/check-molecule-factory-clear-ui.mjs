// Run against the local web server. All API calls are intercepted in this browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const stableId = "chemistry-molecule-factory";
  const now = "2026-01-01T00:00:00.000Z";
  const initial = {
    pool: { H: 4, O: 2 }, formedIonIds: ["hydroxide"], discoveryIds: ["compound-pubchem-24823"],
    selectedSymbol: "O", assemblingId: null, excludeOrganic: false, autoAssemble: false,
  };
  let payload = initial;
  await page.route("**/api/**", route => {
    const request = route.request();
    if (new URL(request.url()).pathname !== "/api/persistent-data/" + stableId) {
      return route.fulfill({ status: 503, json: {} });
    }
    if (request.method() === "PUT") payload = request.postDataJSON().payload;
    return route.fulfill({ json: { state: { stableId, createdAt: now, updatedAt: now, payload } } });
  });

  // Capture the actual labels rendered in the latest frame of the reaction canvas.
  await page.addInitScript(() => {
    sessionStorage.setItem("mumu:startup-greeting-heard:v1", "true");
    const proto = CanvasRenderingContext2D.prototype;
    const { fillRect, fillText } = proto;
    proto.fillRect = function (...args) {
      this.labels = [];
      return fillRect.apply(this, args);
    };
    proto.fillText = function (text, ...args) {
      this.labels?.push(text);
      return fillText.call(this, text, ...args);
    };
  });
  const url = process.env.FACTORY_TEST_URL || "http://localhost:5173/chemistry/molecule-factory";
  const atoms = page.getByRole("button", { name: "清空原子", exact: true });
  const ions = page.getByRole("button", { name: "清空原子团", exact: true });
  const stats = page.locator(".treasure-top-stats strong");
  const check = async (count, groups) => {
    await page.waitForFunction(([n, m]) => {
      const labels = document.querySelector(".treasure-canvas-shell canvas")?.getContext("2d").labels;
      // Each floating OH⁻ also draws one H and one O inside its shell.
      return labels?.filter(t => t === "H" || t === "O").length === n + 2 * m
        && labels.filter(t => t === "OH⁻").length === m;
    }, [count, groups]);
    assert.deepEqual(await stats.allTextContents(), [String(count), String(groups), "1"]);
    assert.equal(await atoms.isDisabled(), count === 0);
    assert.equal(await ions.isDisabled(), groups === 0);
    assert.equal(await page.locator(".treasure-card").count(), 1);
    assert.deepEqual(payload, { ...initial, pool: count ? initial.pool : {}, formedIonIds: groups ? initial.formedIonIds : [] });
  };
  const clear = async button => {
    const saved = page.waitForResponse(r => r.url().endsWith(stableId) && r.request().method() === "PUT");
    await button.click();
    await saved;
  };
  await page.goto(url);
  await page.getByRole("button", { name: "点燃", exact: true }).click();
  await page.locator(".factory-suggestions").waitFor();
  await check(6, 1);
  await clear(atoms);
  await check(0, 1);
  assert.equal(await page.locator(".factory-suggestions").count(), 0);
  await page.reload();
  await check(0, 1);
  await clear(ions);
  await check(0, 0);

  payload = initial;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: "点燃", exact: true }).click();
  await page.locator(".factory-suggestions").waitFor();
  await clear(ions);
  await check(6, 0);
  await page.waitForTimeout(5600); // One full hint rotation must not rebuild the cleared group.
  await check(6, 0);
  await clear(atoms);
  await check(0, 0);
  const action = name => page.getByRole("button", { name, exact: true });
  const pick = async name => {
    await action("选目标").click();
    await page.getByRole("searchbox").fill(name);
    const card = page.locator(".factory-goals button").filter({ hasText: name }).first();
    await card.click();
    await page.locator(".factory-hint", { hasText: name }).waitFor();
  };
  await pick("蔗糖");
  await page.keyboard.press("Tab");
  await action("自由探索").click();
  await page.setViewportSize({ width: 1440, height: 900 });
  payload = { ...initial, discoveryIds: [], autoAssemble: true, formedIonIds: [], pool: {} };
  await page.reload();
  const elements = page.locator(".treasure-periodic-grid button");
  await elements.first().waitFor();
  assert.equal(await elements.count(), 90);
  const cells = await elements.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()));
  assert.equal(cells.filter(c => c.top === cells[0].top).length, 10);
  assert.ok(cells.every(cell => cell.width >= 48 && cell.height >= 48));
  const add = async (number, times) => {
    for (let i = 0; i < times; i++) await elements.nth(number - 1).click();
  };
  await add(1, 1);
  await add(8, 1);
  await page.waitForTimeout(1000);
  assert.deepEqual(payload.pool, { H: 5, O: 3 });
  assert.deepEqual(payload.formedIonIds, []);
  assert.equal(payload.assemblingId, null);
  await action("点燃").click();
  await action("点燃").click();
  await page.waitForTimeout(750);
  assert.deepEqual(payload.pool, { H: 5, O: 3 });
  await action("点燃").click();
  await page.locator(".treasure-card h3", { hasText: /^水$/ }).waitFor();
  await page.reload();
  await action("点燃").waitFor();
  assert.equal(await action("点燃").getAttribute("aria-pressed"), "false");
  await pick("蔗糖");
  await add(6, 3);
  await add(1, 4);
  await add(8, 3);
  await action("萃取").click();
  await page.waitForTimeout(850);
  assert.equal(payload.discoveryIds.length, 1);
  assert.equal(payload.assemblingId, null);
  await action("结晶").click();
  await page.locator(".treasure-card h3", { hasText: "蔗糖" }).waitFor();
  assert.deepEqual(payload.pool, { H: 1, C: 3 });
  await action("重新开始").click();
  await pick("金刚石");
  await add(6, 2);
  await action("高压").click();
  await action("加热").click();
  for (const key of ["升高温度", "升高压力"]) {
    for (let i = 0; i < 15 && await action(key).isEnabled(); i++) await action(key).click();
    assert.equal(await action(key).isDisabled(), true);
    if (key === "升高温度") {
      await page.waitForTimeout(800);
      assert.deepEqual(payload.pool, { C: 10 });
      assert.equal(payload.assemblingId, null);
    }
  }
  const overlay = page.locator(".factory-equation");
  await overlay.waitFor();
  const route = overlay.locator(".factory-equation-route");
  assert.match(await route.innerText(), /1000 °C/);
  assert.match(await route.innerText(), /10 MPa/);
  await page.locator(".treasure-card h3", { hasText: "金刚石" }).waitFor();

  await action("重新开始").click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pick("二氧化碳");
  await add(6, 1);
  await add(8, 1);
  await action("点燃").click();
  const inputs = overlay.locator(".factory-equation-inputs strong");
  const result = overlay.locator(".factory-equation-result strong");
  await overlay.waitFor();
  assert.equal(await inputs.innerText(), "O + O + C");
  assert.match(await route.innerText(), /点燃/);
  // Sample each phase deterministically even if CI drops rendering frames.
  const stages = await overlay.evaluate(el => [350, 900, 1500].map(time => {
    for (const animation of el.getAnimations({ subtree: true })) animation.currentTime = time;
    return Array.from(el.children, node => Number(getComputedStyle(node).opacity));
  }));
  assert.deepEqual(stages, [[1, 0, 0], [1, 1, 0], [1, 1, 1]]);
  assert.equal(await result.innerText(), "CO₂");
  await page.locator(".treasure-card h3", { hasText: "二氧化碳" }).waitFor();

  await action("重新开始").click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await pick("棱晶烷");
  await action("超级化学实验室").click();
  await add(6, 2);
  await add(1, 2);
  await overlay.waitFor();
  assert.match(await route.innerText(), /超级化学实验室/);
  assert.equal(await result.innerText(), "C₆H₆");
  assert.ok(await overlay.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth
      && getComputedStyle(el.lastElementChild).opacity === "1";
  }));
  await page.locator(".treasure-card h3", { hasText: "棱晶烷" }).waitFor();
  await overlay.waitFor({ state: "detached" });
  assert.deepEqual(payload.pool, { C: 4, H: 4 });
  assert.deepEqual(errors, []);
  console.log("Molecule factory clear, goal, gating and dial tests passed.");
} finally {
  await browser.close();
}
